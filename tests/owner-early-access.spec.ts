import { expect, test, type Page } from '@playwright/test';
import { endpoint } from './support/aiOwnerFake';
import { clipboardLog, stubClipboard } from './support/clipboardStub';
import { handle, inDays, installFake, makeState, member, mid, openOwnerTab, program, type FakeState } from './support/earlyAccessOwnerFake';

// E3 wave 2b, Owner tab "Dùng thử sớm" (board E0a) against a fictional owner-control-plane. UI evidence only: it proves
// nothing about RLS, the real Edge function, roles per JWT, real devices or iOS 15.

/** A datetime-local value in Vietnam time, `days` from now at 09:00. */
function vnLocal(days: number, hm = '09:00') {
  const d = new Date(Date.now() + 7 * 3600 * 1000 + days * 24 * 3600 * 1000);
  return `${d.toISOString().slice(0, 10)}T${hm}`;
}

function fullProgram(): FakeState {
  const members = [];
  for (let i = 1; i <= 20; i++) members.push(member(1, i, i === 1 ? { allow_contact: true, display_name: 'Lan', email: 'lan@example.test' } : {}));
  for (let i = 21; i <= 24; i++) members.push(member(1, i, { status: 'waitlist', admitted_at: null, admit_source: null }));
  return makeState({ programs: [program(1)], members });
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/owner-early-access-${name}.png`, fullPage: true });

test('create: closing date is required, more than 90 days is refused, a valid wave opens', async ({ page }) => {
  const state = makeState();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await expect(page.getByText('Chưa có chương trình nào.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo chương trình' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạo chương trình dùng thử sớm' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeFocused();
  await dialog.getByLabel('Tên chương trình (học viên thấy)').fill('Trợ lý Chút · đợt 2');
  await dialog.getByLabel('Số chỗ').fill('20');
  await dialog.getByLabel('Mở đăng ký từ').fill(vnLocal(1));
  await dialog.getByRole('button', { name: 'Lưu và mở đăng ký' }).click();
  await expect(dialog.getByText('Ngày đóng là bắt buộc.')).toBeVisible();
  await dialog.getByLabel('Đóng lúc').fill(vnLocal(92));
  await dialog.getByRole('button', { name: 'Lưu và mở đăng ký' }).click();
  await expect(dialog.getByText('Ngày đóng không quá 90 ngày sau ngày mở.')).toBeVisible();
  expect(state.requests.some(r => r.action === 'early_access_create')).toBe(false);
  await shot(page, 'create-errors');

  await dialog.getByLabel('Đóng lúc').fill(vnLocal(30, '23:59'));
  await dialog.getByRole('button', { name: 'Lưu và mở đăng ký' }).click();
  await expect(dialog).toHaveCount(0);
  const sent = state.requests.find(r => r.action === 'early_access_create')!;
  expect(sent).toMatchObject({ title: 'Trợ lý Chút · đợt 2', featureKey: 'chut_assistant', capacity: 20, status: 'open', consentTextVersion: 'dts-1',
    opensAt: `${vnLocal(1)}:00+07:00`, closesAt: `${vnLocal(30, '23:59')}:00+07:00` });
  expect(sent.key).toMatch(/^tro-ly-chut-dot-2-[a-z0-9]{1,8}$/);
  expect(Object.keys(sent).sort()).toEqual(['action', 'capacity', 'closesAt', 'consentTextVersion', 'featureKey', 'key', 'opensAt', 'status', 'title']);
  await expect(page.getByText('Đã tạo và mở đăng ký.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trợ lý Chút · đợt 2' })).toBeVisible();
});

test('add seats: the preview says who is admitted and the waitlist heads get the seats', async ({ page }) => {
  const state = fullProgram();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await expect(page.getByText('Đã nhận đủ 20/20 chỗ.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm chỗ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thêm chỗ' });
  await dialog.getByLabel('Số chỗ thêm').fill('2');
  await expect(dialog.getByText('Thêm 2 chỗ: 2 người đầu hàng chờ sẽ được nhận ngay.')).toBeVisible();
  await dialog.getByLabel('Số chỗ thêm').fill('481');
  await expect(dialog.getByRole('button', { name: 'Thêm chỗ' })).toBeDisabled();
  await dialog.getByLabel('Số chỗ thêm').fill('2');
  await dialog.getByRole('button', { name: 'Thêm chỗ' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'early_access_add_capacity')).toEqual({ action: 'early_access_add_capacity', programId: state.programs[0].id, expectedRevision: 3, delta: 2 });
  await expect(page.getByText('Đã thêm 2 chỗ.')).toBeVisible();
  await expect(page.getByRole('img', { name: '22 trên 22 chỗ đã nhận' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hàng chờ (2)' })).toBeVisible();
});

test('remove without the block tick: reason required, member can join again', async ({ page }) => {
  const state = fullProgram();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  // Contact shown only for the member who allows it; nobody else's name or email.
  await expect(page.getByText('lan@example.test')).toBeVisible();
  await expect(page.getByText('Không cho liên hệ').first()).toBeVisible();
  await page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Rút khỏi chương trình…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rút TK · 7c1e…a1 khỏi chương trình?' });
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Rút khỏi chương trình' }).click();
  await expect(dialog.getByText('Hãy chọn lý do.')).toBeVisible();
  expect(state.requests.some(r => r.action === 'early_access_remove_member')).toBe(false);
  await dialog.getByRole('combobox').selectOption('learner_request');
  await dialog.getByRole('button', { name: 'Rút khỏi chương trình' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'early_access_remove_member')).toEqual({ action: 'early_access_remove_member', memberId: mid(1), reason: 'learner_request', blockReenroll: false });
  await expect(page.getByText('Đã rút TK · 7c1e…a1 khỏi chương trình.')).toBeVisible();
  await page.getByRole('button', { name: 'Đã rời (1)' }).click();
  const row = page.getByRole('row', { name: /TK · 7c1e…a1/ });
  await expect(row).toContainText('lý do: học viên yêu cầu');
  await expect(row).toContainText('Được đăng ký lại');
  await expect(row).not.toContainText('Đã bị chặn đăng ký lại');
});

test('remove with the block tick shows "Đã bị chặn đăng ký lại" and the account-id note', async ({ page }) => {
  const state = fullProgram();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await page.getByRole('row', { name: /TK · 7c1e…a3/ }).getByRole('button', { name: 'Rút khỏi chương trình…' }).click();
  const dialog = page.getByRole('dialog', { name: /Rút TK · 7c1e…a3/ });
  await expect(dialog.getByText('Chặn gắn với mã tài khoản nên tài khoản mới vẫn đăng ký được.', { exact: false })).toBeVisible();
  await dialog.getByRole('combobox').selectOption('conduct');
  await dialog.getByRole('checkbox', { name: /Không cho người này đăng ký lại/ }).check();
  await shot(page, 'remove-dialog');
  await dialog.getByRole('button', { name: 'Rút khỏi chương trình' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'early_access_remove_member')).toMatchObject({ reason: 'conduct', blockReenroll: true });
  await expect(page.getByText('Đã rút TK · 7c1e…a3 khỏi chương trình. Người này không đăng ký lại được.')).toBeVisible();
  // The freed seat went to the head of the waitlist.
  await expect(page.getByRole('button', { name: 'Hàng chờ (3)' })).toBeVisible();
  await page.getByRole('button', { name: 'Đã rời (1)' }).click();
  await expect(page.getByRole('row', { name: /TK · 7c1e…a3/ })).toContainText('Đã bị chặn đăng ký lại');
  await expect(page.getByText('Chặn gắn với mã tài khoản nên tài khoản mới vẫn đăng ký được.')).toBeVisible();
  await page.getByRole('button', { name: 'Nhật ký', exact: true }).click();
  await expect(page.getByText(/rút ra · lý do: dùng sai mục đích · không cho đăng ký lại/)).toBeVisible();
  await shot(page, 'left-blocked');
});

test('reopen only a hand-closed wave with its closing date ahead; otherwise only a new wave', async ({ page }) => {
  const state = makeState({ programs: [
    program(1, { title: 'Đóng tay, còn hạn', status: 'closed', closed_at: inDays(-1), closes_at: inDays(20) }),
    program(2, { title: 'Đóng tay, hết hạn', status: 'closed', closed_at: inDays(-5), closes_at: inDays(-1) }),
    program(3, { title: 'Hết hạn tự nhiên', status: 'open', opens_at: inDays(-40), closes_at: inDays(-2) }),
  ] });
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  const actions = page.locator('.eao-program-head .eao-actions');
  await expect(page.getByRole('heading', { name: 'Đóng tay, còn hạn' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Mở lại' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Tạo đợt mới từ chương trình này' })).toHaveCount(0);

  await page.getByRole('button', { name: /Đóng tay, hết hạn/ }).click();
  await expect(page.getByRole('heading', { name: 'Đóng tay, hết hạn' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Mở lại' })).toHaveCount(0);
  await expect(actions.getByRole('button', { name: 'Tạo đợt mới từ chương trình này' })).toBeVisible();

  await page.getByRole('button', { name: /Hết hạn tự nhiên/ }).click();
  await expect(page.getByRole('heading', { name: 'Hết hạn tự nhiên' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Mở lại' })).toHaveCount(0);
  await expect(actions.getByRole('button', { name: 'Sửa' })).toHaveCount(0);
  await expect(page.getByText(/Đã qua ngày đóng .*Muốn tiếp tục thì tạo đợt mới\./)).toBeVisible();
  await actions.getByRole('button', { name: 'Tạo đợt mới từ chương trình này' }).click();
  const wave = page.getByRole('dialog', { name: 'Tạo đợt mới từ chương trình này' });
  await expect(wave.getByLabel('Tên chương trình (học viên thấy)')).toHaveValue('Hết hạn tự nhiên');
  await expect(wave.getByLabel('Số chỗ')).toHaveValue('20');
  await expect(wave.getByLabel('Đóng lúc')).toHaveValue('');
  await wave.getByRole('button', { name: 'Hủy' }).click();

  await page.getByRole('button', { name: /Đóng tay, còn hạn/ }).click();
  await actions.getByRole('button', { name: 'Mở lại' }).click();
  await page.getByRole('dialog', { name: 'Mở lại “Đóng tay, còn hạn”?' }).getByRole('button', { name: 'Mở lại' }).click();
  await expect(page.getByText('Đã mở lại chương trình.')).toBeVisible();
  expect(state.requests.find(r => r.action === 'early_access_reopen')).toEqual({ action: 'early_access_reopen', programId: state.programs[0].id, expectedRevision: 3 });
  await expect(actions.getByRole('button', { name: 'Đóng chương trình' })).toBeVisible();
});

test('a PT409 conflict closes the dialog, shows the calm reload line and reads the programme again', async ({ page }) => {
  const state = fullProgram();
  state.override = body => (body.action === 'early_access_add_capacity' ? { status: 409, body: { error: 'stale_revision' } } : undefined);
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await expect(page.getByRole('heading', { name: 'Trợ lý Chút · đợt 1' })).toBeVisible();
  const gets = state.requests.filter(r => r.action === 'early_access_get').length;
  await page.getByRole('button', { name: 'Thêm chỗ' }).click();
  await page.getByRole('dialog', { name: 'Thêm chỗ' }).getByRole('button', { name: 'Thêm chỗ' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Chương trình vừa được sửa ở nơi khác. Đã tải lại bản mới; hãy kiểm lại rồi lưu.')).toBeVisible();
  await expect.poll(() => state.requests.filter(r => r.action === 'early_access_get').length).toBeGreaterThan(gets);
  await shot(page, 'conflict');
});

test('admit names the member the server admitted, even when the waitlist head changed after the dialog opened', async ({ page }) => {
  const state = fullProgram();
  // While the dialog is open the head (…b5) leaves the waitlist on their own; that does not move the revision, so the server
  // admits the next one (…b6).
  state.override = (body, s) => {
    if (body.action === 'early_access_admit_from_waitlist') Object.assign(s.members.find(m => m.member_id === mid(21))!, { status: 'withdrawn', ended_at: new Date().toISOString() });
    return undefined;
  };
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await page.getByRole('button', { name: 'Hàng chờ (4)' }).click();
  await expect(page.getByRole('row', { name: /TK · 7c1e…b5/ })).toBeVisible();
  await page.getByRole('button', { name: 'Nhận vào (thêm 1 chỗ)…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhận người đầu hàng chờ vào chương trình?' });
  await expect(dialog).toContainText('người được nhận có thể khác');
  await expect(dialog).not.toContainText('7c1e');
  await dialog.getByRole('button', { name: 'Nhận vào' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'early_access_admit_from_waitlist')).toEqual({ action: 'early_access_admit_from_waitlist', programId: state.programs[0].id, expectedRevision: 3 });
  await expect(page.getByText('Đã nhận TK · 7c1e…b6 vào chương trình.')).toBeVisible();
  await expect(page.getByText('Đã nhận TK · 7c1e…b5', { exact: false })).toHaveCount(0);
});

test('while the programme is read again its action buttons stay disabled', async ({ page }) => {
  const state = fullProgram();
  await installFake(page, state);
  let slow = false;
  await page.route(endpoint, async route => {
    if (slow && (route.request().postDataJSON() as { action?: string }).action === 'early_access_get') await new Promise(r => setTimeout(r, 1500));
    await route.fallback();
  });
  await openOwnerTab(page, 'Dùng thử sớm');
  const seats = page.locator('.eao-program-head').getByRole('button', { name: 'Thêm chỗ' });
  await expect(seats).toBeEnabled();
  await expect(page.getByText('Dòng thành viên được giữ tối đa 12 tháng sau ngày đóng chương trình rồi tự xóa', { exact: false })).toBeVisible();
  slow = true;
  await page.getByRole('button', { name: 'Tải lại' }).click();
  await expect(seats).toBeDisabled();
  await expect(page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Rút khỏi chương trình…' })).toBeDisabled();
  await expect(seats).toBeEnabled({ timeout: 5000 });
});

test('a title with a hidden control character gets a clear message and is not sent', async ({ page }) => {
  const state = makeState();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await page.getByRole('button', { name: 'Tạo chương trình' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạo chương trình dùng thử sớm' });
  await dialog.getByLabel('Tên chương trình (học viên thấy)').fill('Đợt\t2');
  await dialog.getByLabel('Số chỗ').fill('20');
  await dialog.getByLabel('Mở đăng ký từ').fill(vnLocal(1));
  await dialog.getByLabel('Đóng lúc').fill(vnLocal(30));
  await dialog.getByRole('button', { name: 'Lưu nháp' }).click();
  await expect(dialog.getByText('Tên chương trình không được có ký tự ẩn như xuống dòng hay tab.', { exact: false })).toBeVisible();
  expect(state.requests.some(r => r.action === 'early_access_create')).toBe(false);
});

const copied = (page: Page) => clipboardLog(page).then(log => log.copied);

for (const mode of ['item', 'text'] as const) {
  test(`Chép email (${mode === 'item' ? 'ClipboardItem, written inside the click' : 'writeText after the answer'}): one logged call per press copies the consenting member; without consent the button is disabled with the reason`, async ({ page }) => {
    const state = fullProgram();
    await stubClipboard(page, mode);
    await installFake(page, state);
    await openOwnerTab(page, 'Dùng thử sớm');
    await expect(page.getByText('Mỗi lần bấm “Chép email” được ghi vào nhật ký', { exact: false })).toBeVisible();
    const noConsent = page.getByRole('row', { name: /TK · 7c1e…a2/ }).getByRole('button', { name: 'Chép email' });
    await expect(noConsent).toBeDisabled();
    await expect(noConsent).toHaveAccessibleDescription('Không cho liên hệ, nên không chép được email.');

    const lan = page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' });
    await lan.click();
    await expect(page.getByText('Đã chép email (đã ghi nhật ký).')).toBeVisible();
    const log = await clipboardLog(page);
    expect(log.copied).toEqual(['lan@example.test']);
    expect(log.paths).toEqual([mode === 'item' ? 'write' : 'writeText']);
    expect(log.early).toEqual(mode === 'item' ? [true] : []);
    expect(state.requests.filter(r => r.action === 'early_access_copy_contact')).toEqual([{ action: 'early_access_copy_contact', memberId: mid(1) }]);
    await lan.click();
    await expect.poll(() => state.copies.length).toBe(2);
    expect(state.copies.map(c => [c.source, c.id])).toEqual([['program_member', mid(1)], ['program_member', mid(1)]]);
    if (mode === 'item') await shot(page, 'copy-email');
  });
}

test('Chép email: a refused clipboard shows the logged email as selectable text; a withdrawn consent copies nothing', async ({ page }) => {
  const state = fullProgram();
  state.programs.push(program(2));
  await stubClipboard(page, 'refuse');
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' }).click();
  await expect(page.getByText('Trình duyệt không cho chép tự động.', { exact: false })).toBeVisible();
  await expect(page.locator('.eao-copy-text')).toHaveText('lan@example.test');
  expect(await page.locator('.eao-copy-text').evaluate(el => getComputedStyle(el).userSelect)).toBe('all');
  expect(state.copies.length).toBe(1);
  await page.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(page.locator('.eao-copy-text')).toHaveCount(0);
  expect(await copied(page)).toEqual([]);

  // A fallback email does not stay when another programme is opened.
  await page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' }).click();
  await expect(page.locator('.eao-copy-text')).toHaveText('lan@example.test');
  await page.locator('.eao-card[aria-pressed="false"]').first().click();
  await expect(page.locator('.eao-copy-text')).toHaveCount(0);
  await page.locator('.eao-card[aria-pressed="false"]').first().click();
  await expect(page.getByRole('row', { name: /TK · 7c1e…a1/ })).toBeVisible();
  await expect(page.locator('.eao-copy-text')).toHaveCount(0);
  expect(state.copies.length).toBe(2);

  // The learner turned contact off after the list was read: the server refuses, nothing is logged, the screen reloads.
  state.members[0].allow_contact = false;
  await page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' }).click();
  await expect(page.getByText('Người này vừa tắt cho phép liên hệ hoặc không còn email.', { exact: false })).toBeVisible();
  expect(state.copies.length).toBe(2);
  await expect(page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' })).toBeDisabled();
  await expect(page.getByText('lan@example.test')).toHaveCount(0);
});

test('Chép email: the 200-a-day limit is shown and nothing is copied', async ({ page }) => {
  const state = fullProgram();
  for (let i = 0; i < 200; i++) state.copies.push({ source: 'program_member', id: mid(1), copied_at: new Date().toISOString() });
  // ClipboardItem path: the write starts in the click, then the refused answer rejects the Blob, so nothing reaches the clipboard.
  await stubClipboard(page, 'item');
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await page.getByRole('row', { name: /TK · 7c1e…a1/ }).getByRole('button', { name: 'Chép email' }).click();
  await expect(page.getByText('Đã chép 200 email trong 24 giờ qua, mức tối đa. Hãy thử lại sau.')).toBeVisible();
  expect(await copied(page)).toEqual([]);
  expect(state.copies.length).toBe(200);
});

test('the fake refuses what the real Edge refuses (contract drift guard)', async () => {
  // Bodies the screens never send: unknown key, missing key, a control character, a closed or already opened wave. The fake
  // must answer like supabase/functions/_shared/earlyAccessOwner.ts and mcy_program_update, or the other specs prove little.
  const state = makeState({ programs: [program(1, { status: 'closed', closed_at: inDays(-1) }), program(2), program(3, { status: 'draft' })],
    members: [member(2, 1)] });
  const call = async (body: Record<string, unknown>) => {
    const answer = handle(body, state);
    return { status: answer.status, error: answer.body.error as string | undefined };
  };
  const p = (n: number) => state.programs[n - 1];
  const update = (n: number, patch: Record<string, unknown>) => ({ action: 'early_access_update', programId: p(n).id, expectedRevision: p(n).revision,
    title: p(n).title, opensAt: p(n).opens_at, closesAt: p(n).closes_at, status: p(n).status === 'closed' ? 'open' : p(n).status,
    consentTextVersion: p(n).consent_text_version, ...patch });
  expect(await call({ action: 'early_access_list', extra: 1 })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'early_access_close', programId: p(2).id })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'owner_feedback_get' })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call(update(2, { title: 'Đợt\t2' }))).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call(update(1, {}))).toEqual({ status: 409, error: 'program_closed' });
  expect(await call(update(2, { opensAt: inDays(-6) }))).toEqual({ status: 409, error: 'program_already_opened' });
  expect(await call(update(2, { status: 'draft' }))).toEqual({ status: 409, error: 'program_has_members' });
  expect(await call(update(2, { consentTextVersion: 'dts-2' }))).toEqual({ status: 409, error: 'program_has_members' });
  expect(await call(update(3, { closesAt: inDays(-8) }))).toEqual({ status: 400, error: 'program_window_invalid' });
  expect(await call(update(3, { opensAt: inDays(-10), closesAt: inDays(-1) }))).toEqual({ status: 400, error: 'closes_at_past' });
  expect(await call(update(3, { title: 'Nháp mới' }))).toEqual({ status: 200, error: undefined });
  // "Chép email": strict keys and id, consent and live status checked, no audit row on a refusal.
  expect(await call({ action: 'early_access_copy_contact', memberId: state.members[0].member_id, email: 'x@y' })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'early_access_copy_contact', memberId: 'nope' })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'owner_feedback_copy_contact', feedbackId: 'nope' })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'owner_feedback_copy_contact', feedbackId: state.members[0].member_id, expectedRevision: 1 })).toEqual({ status: 400, error: 'invalid_request' });
  expect(await call({ action: 'early_access_copy_contact', memberId: state.members[0].member_id })).toEqual({ status: 409, error: 'contact_not_allowed' });
  expect(state.copies).toEqual([]);
});

test('a refused list shows the forbidden line; a failed list offers Thử lại', async ({ page }) => {
  const state = makeState({ programs: [program(1)] });
  let fail: 'forbidden' | 'error' | null = 'error';
  state.override = body => {
    if (body.action !== 'early_access_list' || !fail) return undefined;
    return fail === 'forbidden' ? { status: 403, body: { error: 'owner_access_required' } } : { status: 503, body: { error: 'early_access_unavailable' } };
  };
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await expect(page.getByText('Chưa tải được. Thử lại.')).toBeVisible();
  fail = null;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('heading', { name: 'Trợ lý Chút · đợt 1' })).toBeVisible();
  fail = 'forbidden';
  await page.getByRole('button', { name: 'Tải lại' }).click();
  await expect(page.getByText('Chỉ Owner quản lý chương trình dùng thử. Tài khoản này không có quyền.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo chương trình' })).toHaveCount(0);
});

test('narrow screen: member rows stack and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = fullProgram();
  await installFake(page, state);
  await openOwnerTab(page, 'Dùng thử sớm');
  await expect(page.getByRole('heading', { name: 'Trợ lý Chút · đợt 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Hàng chờ (4)' }).click();
  await expect(page.getByRole('button', { name: 'Nhận vào (thêm 1 chỗ)…' })).toBeVisible();
  const box = await page.getByRole('button', { name: 'Nhận vào (thêm 1 chỗ)…' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await shot(page, 'narrow-waitlist');
});

test('an account that is not the Owner gets neither tab', async ({ page }) => {
  const state = makeState({ owner: false });
  await installFake(page, state);
  await page.goto('/?workspace=owner');
  await expect.poll(() => state.requests.some(r => r.action === 'read_ai')).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.getByRole('button', { name: 'Dùng thử sớm', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Góp ý', exact: true })).toHaveCount(0);
  expect(state.requests.some(r => String(r.action).indexOf('early_access_') === 0 || String(r.action).indexOf('owner_feedback_') === 0)).toBe(false);
});
