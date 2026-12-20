import { expect, test, type Page } from '@playwright/test';
import { installFake, makeState, ownerId, type FakeState, type Json } from './support/aiOwnerFake';

// B10 staff MFA (board 2026-12-19-staff-mfa-design.html, Owner 19/12) against a fictional control plane and a fictional Auth
// answering in the auth-js 2.117 shape (/user factors, /factors/{id}/challenge, /factors/{id}/verify). UI evidence only: it proves
// nothing about real Supabase MFA, the aal claim of a real token, the Edge gate (tests/staff-mfa-guard.test.mjs covers that offline)
// or real devices. No real secret, code or key appears here.

const auth = 'https://mcy-playwright.invalid/auth/v1';
const factorId = '33333333-3333-4333-8333-333333333333';
const GOOD = '246810';

type Mfa = { status: Json | null; refuse?: Set<string>; verified?: boolean };
function withMfa(mfa: Mfa): FakeState {
  return makeState({ override: (body) => {
    if (body.action === 'staff_mfa_status') return mfa.status ? { status: 200, body: { mfa: mfa.status } } : { status: 400, body: { error: 'invalid_request' } };
    if (!mfa.verified && mfa.refuse?.has(body.action)) return { status: 403, body: { error: 'mfa_required' } };
    return undefined;
  } });
}

const secondFactorId = '44444444-4444-4444-8444-444444444444';
const factorRow = (id: string, name: string, created: string) =>
  ({ id, factor_type: 'totp', status: 'verified', friendly_name: name, created_at: created, updated_at: created });

const thirdFactorId = '55555555-5555-4555-8555-555555555555';
type AuthControl = { failUser?: boolean; factors?: ReturnType<typeof factorRow>[]; holder?: string };

/**
 * `devices: 2` adds a second verified authenticator (B11 finding 3); `onFactor` records which factor each verify went to. `control`
 * can be changed while the page runs: `failUser` makes the factor list read (GET /user) fail, `factors` replaces the list, `holder` is
 * the factor whose code is GOOD.
 */
async function installAuth(page: Page, mfa: Mfa, devices: 1 | 2 = 1, onFactor: string[] = [], control: AuthControl = {}) {
  const verifies: string[] = [];
  if (!control.factors) {
    control.factors = [factorRow(factorId, 'Ứng dụng xác thực 1', '2026-12-19T01:00:00Z')];
    if (devices === 2) control.factors.push(factorRow(secondFactorId, 'Ứng dụng xác thực 2', '2026-12-20T01:00:00Z'));
  }
  await page.route(`${auth}/user`, route => (control.failUser
    ? route.fulfill({ status: 500, json: { code: 'unexpected_failure', msg: 'Fictional outage' } })
    : route.fulfill({ json: { id: ownerId, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', factors: control.factors } })));
  const idOf = (url: string) => new URL(url).pathname.split('/')[4];
  await page.route(`${auth}/factors/*/challenge`, route => route.fulfill({ json: { id: `challenge-${idOf(route.request().url())}`, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 } }));
  await page.route(`${auth}/factors/*/verify`, route => {
    const id = idOf(route.request().url());
    const code = String((route.request().postDataJSON() as Json).code);
    verifies.push(code);
    onFactor.push(id);
    // In the two-device case only the second authenticator holds GOOD, as when the person's code comes from their newer phone.
    const holder = control.holder ?? (devices === 2 ? secondFactorId : factorId);
    if (code !== GOOD || id !== holder) return route.fulfill({ status: 422, json: { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' } });
    mfa.verified = true;
    return route.fulfill({ json: { access_token: `fictional-aal2-${ownerId}`, refresh_token: 'fictional-refresh-2', token_type: 'bearer', expires_in: 3600,
      user: { id: ownerId, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test' } } });
  });
  return verifies;
}

const required = { enrolled: 1, aal: 'aal1', role: 'owner', required: true, verified: false, reset: false };

test('Owner switch on, device set up: the code screen comes first, a wrong code says so, the right one opens the workspace', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const mfa: Mfa = { status: required, refuse: new Set(['read_ai']) };
  const state = withMfa(mfa);
  await installFake(page, state);
  const verifies = await installAuth(page, mfa);
  await page.goto('/?workspace=owner');

  await expect(page.getByRole('heading', { name: 'Xác minh bước 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toHaveCount(0);
  expect(state.requests.some(r => r.action === 'read_ai'), 'no workspace read before the code').toBe(false);
  const card = await page.locator('.smfa-card').boundingBox();
  expect(card && card.x >= 0 && card.x + card.width <= 375).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const field = page.getByLabel('Mã 6 số');
  await field.fill('12 34 56');
  await expect(field).toHaveValue('123456');
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('alert')).toContainText('Mã chưa đúng');
  await expect(field).toHaveValue('');

  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Xác minh bước 2' })).toHaveCount(0);
  expect(verifies).toEqual(['123456', GOOD]);
  expect(state.requests.some(r => r.action === 'read_ai')).toBe(true);
  const stored = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
  expect(stored).not.toContain(GOOD);
});

test('two devices: the code screen lets the person choose the authenticator (44 px rows) and verifies against the one chosen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const mfa: Mfa = { status: { ...required, enrolled: 2 }, refuse: new Set(['read_ai']) };
  await installFake(page, withMfa(mfa));
  const factorsUsed: string[] = [];
  await installAuth(page, mfa, 2, factorsUsed);
  await page.goto('/?workspace=owner');

  const group = page.getByRole('group', { name: 'Bạn lấy mã từ thiết bị nào?' });
  await expect(group).toBeVisible();
  const first = group.getByRole('radio', { name: 'Ứng dụng xác thực 1 · Thêm ngày 19/12/2026' });
  const second = group.getByRole('radio', { name: 'Ứng dụng xác thực 2 · Thêm ngày 20/12/2026' });
  await expect(first).toBeChecked();
  for (const row of await group.locator('label').all()) expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const field = page.getByLabel('Mã 6 số');
  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('alert')).toContainText('Mã chưa đúng');
  // Round-2 finding 5: the wrong-device hint is read out with the error, inside the same alert region.
  await expect(page.getByRole('alert')).toContainText('Bạn có nhiều thiết bị: hãy kiểm tra đã chọn đúng thiết bị đang hiện mã.');

  await second.check();
  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeVisible();
  expect(factorsUsed).toEqual([factorId, secondFactorId]);
});

test('two devices, list unreadable on open: the code is not sent to a guessed device; the list can be read again', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const mfa: Mfa = { status: { ...required, enrolled: 2 }, refuse: new Set(['read_ai']) };
  await installFake(page, withMfa(mfa));
  const used: string[] = [];
  const control: AuthControl = { failUser: true };
  await installAuth(page, mfa, 2, used, control);
  await page.goto('/?workspace=owner');

  await expect(page.getByRole('heading', { name: 'Xác minh bước 2' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Chưa đọc được danh sách thiết bị');
  const field = page.getByLabel('Mã 6 số');
  await field.fill(GOOD);
  await expect(page.getByRole('button', { name: 'Xác minh' })).toBeDisabled();
  await field.press('Enter');
  expect(used).toEqual([]);

  control.failUser = false;
  await page.getByRole('button', { name: 'Đọc lại danh sách thiết bị' }).click();
  const group = page.getByRole('group', { name: 'Bạn lấy mã từ thiết bị nào?' });
  await expect(group).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await group.getByRole('radio', { name: /^Ứng dụng xác thực 2/ }).check();
  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeVisible();
  expect(used).toEqual([secondFactorId]);
});

test('two devices, list changed before submit (same count, other devices): the person chooses again, the oldest is never assumed', async ({ page }) => {
  const mfa: Mfa = { status: { ...required, enrolled: 2 }, refuse: new Set(['read_ai']) };
  await installFake(page, withMfa(mfa));
  const used: string[] = [];
  const control: AuthControl = { holder: thirdFactorId };
  await installAuth(page, mfa, 2, used, control);
  await page.goto('/?workspace=owner');

  const group = page.getByRole('group', { name: 'Bạn lấy mã từ thiết bị nào?' });
  await group.getByRole('radio', { name: /^Ứng dụng xác thực 2/ }).check();
  // The second authenticator is removed and a third added elsewhere while this screen is open.
  control.factors = [factorRow(factorId, 'Ứng dụng xác thực 1', '2026-12-19T01:00:00Z'), factorRow(thirdFactorId, 'Máy tính bảng', '2026-12-20T05:00:00Z')];
  const field = page.getByLabel('Mã 6 số');
  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('alert')).toContainText('Danh sách thiết bị vừa thay đổi');
  expect(used).toEqual([]);
  await expect(group.getByRole('radio', { name: /^Ứng dụng xác thực 2/ })).toHaveCount(0);
  await group.getByRole('radio', { name: /^Máy tính bảng/ }).check();
  await field.fill(GOOD);
  await page.getByRole('button', { name: 'Xác minh' }).click();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeVisible();
  expect(used).toEqual([thirdFactorId]);
});

test('one device: no device list is shown', async ({ page }) => {
  const mfa: Mfa = { status: required };
  await installFake(page, withMfa(mfa));
  await installAuth(page, mfa);
  await page.goto('/?workspace=owner');
  await expect(page.getByRole('heading', { name: 'Xác minh bước 2' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('lost device: the Owner is sent to the backup Owner with a message that holds no code or key', async ({ page }) => {
  const mfa: Mfa = { status: required };
  await installFake(page, withMfa(mfa));
  await installAuth(page, mfa);
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Mất thiết bị hoặc không có mã?' }).click();
  await expect(page.getByRole('heading', { name: 'Mất thiết bị xác thực?' })).toBeVisible();
  await expect(page.getByText(/Owner dự phòng/).first()).toBeVisible();
});

test('a refusal in the middle of work opens the code screen over the workspace, which stays mounted', async ({ page }) => {
  const mfa: Mfa = { status: { ...required, required: false, enrolled: 0 }, refuse: new Set(['owner_measure_config_get']) };
  const state = withMfa(mfa);
  await installFake(page, state);
  await installAuth(page, mfa);
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Đo lường', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác minh 2 bước' });
  await expect(dialog.getByRole('heading', { name: 'Phiên này chưa xác minh bước 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeAttached();
  await dialog.getByRole('button', { name: 'Nhập mã' }).click();
  await expect(dialog.getByRole('heading', { name: 'Xác minh bước 2' })).toBeVisible();
  await dialog.getByLabel('Mã 6 số').fill(GOOD);
  await dialog.getByRole('button', { name: 'Xác minh' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.some(r => r.action === 'read_ai')).toBe(true);
});

test('status unreadable (server without B10): the workspace opens as before and the server stays the judge', async ({ page }) => {
  const mfa: Mfa = { status: null };
  const state = withMfa(mfa);
  await installFake(page, state);
  await page.goto('/?workspace=owner');
  await expect(page.getByRole('button', { name: 'Cấu hình AI', exact: true })).toBeVisible();
  expect(state.requests[0]?.action).toBe('staff_mfa_status');
});

test('Owner reset log: a note about late-registered devices shows only when some were removed', async ({ page }) => {
  const mfa: Mfa = { status: { ...required, required: false, enrolled: 0 } };
  const item = (id: string, late: number) => ({ id, actor_id: ownerId, target_id: null, reason: 'lost_device', status: 'completed', created_at: '2026-12-19T07:05:00Z', finished_at: '2026-12-19T07:05:02Z', late_factors_removed: late });
  const state = makeState({ override: (body) => {
    if (body.action === 'staff_mfa_status') return { status: 200, body: { mfa: mfa.status as Json } };
    if (body.action === 'staff_mfa_reset_log') return { status: 200, body: { items: [item('r-late', 2), item('r-none', 0)] } };
    return undefined;
  } });
  await installFake(page, state);
  await installAuth(page, mfa);
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Xác minh 2 bước', exact: true }).click();
  const lines = page.locator('.smfa-log li');
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText('đã gỡ thêm 2 thiết bị đăng ký muộn');
  await expect(lines.nth(1)).not.toContainText('đăng ký muộn');
});
