import { expect, test, type Page } from '@playwright/test';
import { feedbackItem, fid, installFake, makeState, openOwnerTab, pid, program, type FakeState, type Json } from './support/earlyAccessOwnerFake';

// Board E0f (Owner 10/12), Owner tab "Nhật ký email" against a fictional owner-control-plane. Fictional sessions and rows only.
// UI evidence only: it proves nothing about RLS, the real Edge function, roles per JWT, real devices or iOS 15.

const minutesAgo = (m: number) => new Date(Date.now() - m * 60 * 1000).toISOString();
const lid = (n: number) => `c0de0000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
function logRow(n: number, patch: Json = {}): Json {
  return { id: lid(n), created_at: minutesAgo(10 + n), source: 'program_member', program_id: pid(1), program_title: 'Trợ lý Chút · đợt 1',
    feedback_id: null, feedback_kind: null, target_gone: false, subject_code: '03b9a1f4', subject_name: 'Học viên Hoa',
    subject_contact_off: false, by_me: true, owner_code: null, owner_deleted: false, ...patch };
}
const fbLog = (n: number, patch: Json = {}) => logRow(n, { source: 'feedback', program_id: null, program_title: null, feedback_id: fid(1),
  feedback_kind: 'bug', subject_name: null, subject_code: '5e6f7a8b', ...patch });

function journal(patch: Partial<FakeState> = {}): FakeState {
  return makeState({
    programs: [program(1), program(2)],
    feedback: [feedbackItem(1, { status: 'done', body: 'Góp ý thử: nút lưu không phản hồi.' })],
    logMine24h: 14,
    log: [
      logRow(1),
      fbLog(2),
      logRow(3, { subject_name: null, subject_contact_off: true }),
      logRow(4, { program_id: pid(9), program_title: null, target_gone: true, subject_name: null }),
      logRow(5, { subject_code: null, subject_name: null }),
      fbLog(6, { feedback_id: fid(9), feedback_kind: null, target_gone: true }),
    ],
    ...patch,
  });
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/owner-contact-log-${name}.png`, fullPage: true });
const logRequests = (state: FakeState) => state.requests.filter(r => r.action === 'owner_contact_copy_log');

test('tab comes after "Góp ý"; rows show codes, names only where allowed, and never an email or feedback text', async ({ page }) => {
  const state = journal();
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const tabs = await page.getByRole('navigation', { name: 'Các phần quản trị' }).getByRole('button').allTextContents();
  // Board E0f: "Nhật ký email" right after "Góp ý" (LC0 "Lớp trực tuyến" comes after both; tests/owner-live-classes.spec.ts).
  const feedbackAt = tabs.indexOf('Góp ý');
  expect(feedbackAt).toBeGreaterThan(-1);
  expect(tabs.slice(feedbackAt, feedbackAt + 2)).toEqual(['Góp ý', 'Nhật ký email']);
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  await expect(panel.getByRole('heading', { name: 'Nhật ký chép email' })).toBeVisible();
  await expect(panel.getByText('Hôm nay bạn đã chép 14 / 200')).toBeVisible();
  await expect(panel.getByRole('progressbar', { name: 'Đã chép 14 trên 200 lần trong 24 giờ qua' })).toBeVisible();
  await expect(panel.locator('.ccl-totals')).toHaveText('Trong 30 ngày 6 · Dùng thử sớm 4 · Góp ý 2');
  await expect(panel.getByRole('group', { name: 'Người chép' })).toHaveCount(0);
  // The first load may run twice while the session settles (the older answer is dropped); every body must be the default one.
  expect(logRequests(state).length).toBeGreaterThanOrEqual(1);
  expect(logRequests(state).length, 'no request loop').toBeLessThanOrEqual(2);
  for (const r of logRequests(state)) expect(r).toEqual({ action: 'owner_contact_copy_log', range: '30d' });

  const rows = panel.locator('tbody tr');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText('Bạn');
  await expect(rows.nth(0)).toContainText('Học viên Hoa');
  await expect(rows.nth(0)).toContainText('HV · 03b9…f4');
  await expect(rows.nth(0).getByRole('button', { name: 'Mở chương trình' })).toBeVisible();
  await expect(rows.nth(1)).toContainText(`G-${fid(1).slice(0, 8)} · Lỗi`);
  await expect(rows.nth(1)).toContainText('mã rút gọn, không tên');
  await expect(rows.nth(1).getByRole('button', { name: 'Mở góp ý' })).toBeVisible();
  await expect(rows.nth(2)).toContainText('đã tắt “Cho phép liên hệ” sau lần chép');
  await expect(rows.nth(2)).not.toContainText('Học viên Hoa');
  await expect(rows.nth(3)).toContainText('Chương trình đã xóa');
  await expect(rows.nth(3)).toContainText('Không còn để mở');
  await expect(rows.nth(4)).toContainText('Tài khoản đã xóa');
  await expect(rows.nth(5)).toContainText('Góp ý đã xóa');
  const text = await panel.innerText();
  expect(text).not.toMatch(/@/);
  expect(text).not.toContain('nút lưu không phản hồi');
  await expect(panel.getByText('Giảng viên không thấy tab này.', { exact: false })).toBeVisible();
  await shot(page, 'wide');
});

test('"Xem thêm" loads the next 50 with the cursor; an error there keeps the loaded rows', async ({ page }) => {
  const log = Array.from({ length: 60 }, (_, i) => logRow(i + 1));
  const state = journal({ log });
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  await expect(panel.locator('tbody tr')).toHaveCount(50);
  await expect(panel.getByText('Mới nhất ở trên · 50 dòng mỗi lần tải')).toBeVisible();

  state.override = body => (body.action === 'owner_contact_copy_log' && body.before ? { status: 503, body: { error: 'contact_log_unavailable' } } : undefined);
  await panel.getByRole('button', { name: 'Xem thêm' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Chưa tải được. Thử lại.');
  await expect(panel.locator('tbody tr')).toHaveCount(50);

  state.override = undefined;
  // A double click while the page is on its way sends the cursor once.
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  state.hold = body => (body.action === 'owner_contact_copy_log' && body.before ? gate : undefined);
  await panel.getByRole('button', { name: 'Xem thêm' }).dblclick();
  await expect.poll(() => logRequests(state).filter(r => r.before).length).toBe(2);
  await page.waitForTimeout(300);
  release();
  await expect(panel.locator('tbody tr')).toHaveCount(60);
  expect(logRequests(state).filter(r => r.before).length, 'one failed try and one double click').toBe(2);
  await expect(panel.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);
  const last = logRequests(state).pop()!;
  expect(last).toEqual({ action: 'owner_contact_copy_log', range: '30d', before: { before_at: log[49].created_at, before_id: log[49].id } });
});

test('filters reload at once; "Người chép" shows only with another Owner; empty filter offers "Bỏ lọc"', async ({ page }) => {
  const state = journal();
  state.log.push(logRow(7, { by_me: false, owner_code: '2c40aa9d' }), logRow(8, { by_me: false, owner_deleted: true }));
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  await expect(panel.locator('tbody tr')).toHaveCount(8);
  await expect(panel.getByText('OW · 2c40…9d')).toBeVisible();
  await expect(panel.getByText('Owner (tài khoản đã xóa)')).toBeVisible();

  await panel.getByRole('group', { name: 'Nguồn' }).getByRole('button', { name: 'Góp ý' }).click();
  await expect(panel.locator('tbody tr')).toHaveCount(2);
  await panel.getByRole('group', { name: 'Thời gian' }).getByRole('button', { name: '12 tháng' }).click();
  await panel.getByRole('group', { name: 'Người chép' }).getByRole('button', { name: 'Chỉ bạn' }).click();
  await expect(panel.locator('.ccl-totals')).toHaveText('Trong 12 tháng 6 · Dùng thử sớm 4 · Góp ý 2');
  await expect.poll(() => logRequests(state).pop()).toEqual({ action: 'owner_contact_copy_log', range: '12m', source: 'feedback', mine: true });

  state.log = state.log.filter(r => r.source !== 'feedback');
  await panel.getByRole('group', { name: 'Thời gian' }).getByRole('button', { name: '7 ngày' }).click();
  await expect(panel.getByText('Không có lần chép nào khớp bộ lọc.')).toBeVisible();
  await panel.getByRole('button', { name: 'Bỏ lọc' }).last().click();
  await expect.poll(() => logRequests(state).pop()).toEqual({ action: 'owner_contact_copy_log', range: '30d' });
  await expect(panel.locator('tbody tr')).toHaveCount(6);
});

test('states: empty log, load error with retry, offline-free 403, and the 200 / 200 notice', async ({ page }) => {
  const state = journal({ log: [] });
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  await expect(panel.getByText('Chưa có lần chép email nào.')).toBeVisible();
  await expect(panel.getByText('Khi bạn bấm “Chép email” ở tab Dùng thử sớm hoặc Góp ý, lần chép sẽ hiện ở đây.')).toBeVisible();

  state.override = body => (body.action === 'owner_contact_copy_log' ? { status: 503, body: { error: 'contact_log_unavailable' } } : undefined);
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByRole('alert')).toContainText('Chưa tải được. Thử lại.');
  state.override = undefined;
  state.log = [logRow(1)];
  state.logMine24h = 200;
  await panel.getByRole('button', { name: 'Thử lại' }).click();
  await expect(panel.locator('tbody tr')).toHaveCount(1);
  await expect(panel.getByText('Bạn đã chép 200 / 200 trong 24 giờ qua. Nút “Chép email” mở lại khi lần chép cũ nhất quá 24 giờ.')).toBeVisible();

  state.override = body => (body.action === 'owner_contact_copy_log' ? { status: 403, body: { error: 'owner_access_required' } } : undefined);
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Chỉ Owner xem nhật ký chép email. Tài khoản này không có quyền.');
  await expect(panel.locator('tbody tr')).toHaveCount(0);
});

test('"Mở chương trình" and "Mở góp ý" open the item in its own tab', async ({ page }) => {
  const state = journal();
  state.log[0] = logRow(1, { program_id: pid(2), program_title: 'Trợ lý Chút · đợt 2' });
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  await panel.locator('tbody tr').nth(0).getByRole('button', { name: 'Mở chương trình' }).click();
  await expect(page.getByRole('region', { name: 'Dùng thử sớm' })).toBeVisible();
  await expect(page.locator('.eao-card[aria-pressed="true"]')).toContainText('Trợ lý Chút · đợt 2');
  await expect.poll(() => state.requests.filter(r => r.action === 'early_access_get').pop()).toEqual({ action: 'early_access_get', programId: pid(2), auditLimit: 50 });

  await page.getByRole('button', { name: 'Nhật ký email', exact: true }).click();
  await page.getByRole('region', { name: 'Nhật ký email' }).locator('tbody tr').nth(1).getByRole('button', { name: 'Mở góp ý' }).click();
  await expect(page.getByRole('region', { name: 'Góp ý' })).toBeVisible();
  // The feedback is "Đã xử lý", so it is not on the default "Mới" list; it still opens.
  await expect(page.locator('.fbo-card')).toContainText(`Mã góp ý G-${fid(1).slice(0, 8)} · Trạng thái: Đã xử lý`);
});

test('"Mở góp ý": a late answer never replaces the item the Owner picked meanwhile', async ({ page }) => {
  const state = journal();
  state.feedback.push(feedbackItem(2));
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  state.hold = body => (body.action === 'owner_feedback_get' ? gate : undefined);
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  await page.getByRole('region', { name: 'Nhật ký email' }).locator('tbody tr').nth(1).getByRole('button', { name: 'Mở góp ý' }).click();
  const inbox = page.getByRole('region', { name: 'Góp ý' });
  await expect(inbox).toBeVisible();
  await expect.poll(() => state.requests.filter(r => r.action === 'owner_feedback_get').length).toBeGreaterThanOrEqual(1);
  await inbox.locator('.fbo-item').first().click();
  const picked = `Mã góp ý G-${fid(2).slice(0, 8)}`;
  await expect(page.locator('.fbo-card')).toContainText(picked);
  release();
  await page.waitForTimeout(500);
  await expect(page.locator('.fbo-card')).toContainText(picked);
});

test('"Mở góp ý" and "Mở chương trình" for an item deleted since the log loaded show the not-found line', async ({ page }) => {
  const state = journal();
  state.log = [logRow(1, { program_id: pid(9), program_title: 'Trợ lý Chút · đợt cũ' }), fbLog(2, { feedback_id: fid(9) })];
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const rows = () => page.getByRole('region', { name: 'Nhật ký email' }).locator('tbody tr');
  await rows().nth(1).getByRole('button', { name: 'Mở góp ý' }).click();
  await expect(page.getByRole('region', { name: 'Góp ý' }).getByRole('alert')).toHaveText('Góp ý này không còn (có thể đã bị xóa). Đã tải lại danh sách.');
  await page.getByRole('button', { name: 'Nhật ký email', exact: true }).click();
  await rows().nth(0).getByRole('button', { name: 'Mở chương trình' }).click();
  await expect(page.getByRole('region', { name: 'Dùng thử sớm' }).getByText('Không còn thấy mục này. Đã tải lại danh sách.')).toBeVisible();
});

test('narrow screen: filters fold into "Lọc (n)"; choosing one reloads at once; rows become blocks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = journal();
  await installFake(page, state);
  await openOwnerTab(page, 'Nhật ký email');
  const panel = page.getByRole('region', { name: 'Nhật ký email' });
  const toggle = panel.getByRole('button', { name: 'Lọc (0)' });
  await expect(toggle).toBeVisible();
  await expect(panel.getByRole('group', { name: 'Nguồn' })).toBeHidden();
  await toggle.click();
  await expect(panel.getByRole('group', { name: 'Thời gian' })).toBeVisible();
  await panel.getByRole('group', { name: 'Thời gian' }).getByRole('button', { name: '7 ngày' }).click();
  await expect(panel.getByRole('button', { name: 'Lọc (1)' })).toBeVisible();
  await expect.poll(() => logRequests(state).pop()).toEqual({ action: 'owner_contact_copy_log', range: '7d' });
  await panel.getByRole('button', { name: 'Đóng' }).click();
  await expect(panel.getByRole('group', { name: 'Nguồn' })).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, 'narrow');
});
