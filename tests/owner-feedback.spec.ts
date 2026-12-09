import { expect, test, type Page } from '@playwright/test';
import { clipboardLog, stubClipboard } from './support/clipboardStub';
import { feedbackItem, fid, installFake, makeState, openOwnerTab, type FakeState } from './support/earlyAccessOwnerFake';

// E3 wave 2b, Owner tab "Góp ý" (board E0d) against a fictional owner-control-plane. UI evidence only: it proves nothing
// about RLS, the real Edge function, roles per JWT, real devices or iOS 15.

const LONG = `Dòng một <b>không phải HTML</b>\n${'khôngcókhoảngtrắng'.repeat(30)}\nDòng ba.`;

function inbox(): FakeState {
  return makeState({ purgedFeedback: 2, feedback: [
    feedbackItem(1, { body: LONG, contact_email: 'hoa@example.test', screen_hint: 'today', app_version: '1.0.3', locale: 'vi' }),
    feedbackItem(2, { kind: 'idea', from_account: false, body: 'Thêm bài thở buổi tối.' }),
    feedbackItem(3, { kind: 'dislike', body: 'Nhạc nền hơi to.' }),
    feedbackItem(4, { status: 'done', body: 'Đã sửa rồi.' }),
  ] });
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/owner-feedback-${name}.png`, fullPage: true });

test('inbox opens on "Mới" with counts, filters by kind on the server and by sender on screen', async ({ page }) => {
  const state = inbox();
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  await expect(page.getByText('Góp ý được giữ tối đa 12 tháng rồi tự xóa.')).toBeVisible();
  await expect(page.getByText('Đã tự xóa 2 góp ý quá 12 tháng.')).toBeVisible();
  const status = page.getByRole('group', { name: 'Trạng thái' });
  await expect(status.getByRole('button', { name: 'Mới (3)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(status.getByRole('button', { name: 'Đã xử lý (1)' })).toBeVisible();
  await expect(status.getByRole('button', { name: 'Tất cả (4)' })).toBeVisible();
  const list = page.getByRole('list', { name: 'Góp ý' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  expect(state.requests.find(r => r.action === 'owner_feedback_list')).toEqual({ action: 'owner_feedback_list', page: 1, status: 'new' });

  await page.getByRole('group', { name: 'Loại góp ý' }).getByRole('button', { name: 'Ý tưởng' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  expect(state.requests.filter(r => r.action === 'owner_feedback_list').pop()).toEqual({ action: 'owner_feedback_list', page: 1, kind: 'idea', status: 'new' });
  await page.getByRole('group', { name: 'Loại góp ý' }).getByRole('button', { name: 'Tất cả' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(3);

  await page.getByRole('group', { name: 'Người gửi' }).getByRole('button', { name: 'Khách' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Khách · không có tài khoản');
  await expect(page.getByText('Lọc người gửi chỉ áp cho các góp ý đã tải trên màn này.')).toBeVisible();
  await page.getByRole('group', { name: 'Người gửi' }).getByRole('button', { name: 'Có tài khoản' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
});

test('detail shows learner text as plain wrapped text; status change saves the note', async ({ page }) => {
  const state = inbox();
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  await page.getByRole('list', { name: 'Góp ý' }).getByRole('button').first().click();
  const card = page.locator('.fbo-card');
  await expect(card.getByRole('heading', { name: /^Lỗi · / })).toBeVisible();
  await expect(card).toContainText(`Mã góp ý G-${fid(1).slice(0, 8)} · Trạng thái: Mới`);
  const quote = card.locator('blockquote');
  await expect(quote).toContainText('<b>không phải HTML</b>');
  await expect(quote.locator('b')).toHaveCount(0);
  const overflow = await quote.evaluate(el => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(card).toContainText('hoa@example.test');
  await expect(card).toContainText('Phiên bản app:');

  await card.getByLabel('Ghi chú của Owner (học viên không thấy)').fill('Đã chuyển cho kỹ thuật.');
  await card.getByRole('button', { name: 'Đánh dấu đã xem' }).click();
  await expect(page.getByText('Đã chuyển sang “Đã xem”.')).toBeVisible();
  expect(state.requests.find(r => r.action === 'owner_feedback_update')).toEqual({
    action: 'owner_feedback_update', feedbackId: fid(1), status: 'triaged', ownerNote: 'Đã chuyển cho kỹ thuật.', expectedRevision: 1 });
  await expect(page.getByRole('group', { name: 'Trạng thái' }).getByRole('button', { name: 'Đã xem (1)' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Mở lại' })).toBeVisible();
  await shot(page, 'detail');
});

test('Chép email: copies the stored contact with one logged call; guest and no-contact senders get a disabled button with the reason', async ({ page }) => {
  const state = inbox();
  await stubClipboard(page, 'item');
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  const items = page.getByRole('list', { name: 'Góp ý' }).getByRole('button');
  const card = page.locator('.fbo-card');
  const copy = card.getByRole('button', { name: 'Chép email' });

  await items.nth(0).click();
  await expect(copy).toBeEnabled();
  await expect(copy).toHaveAccessibleDescription('Mỗi lần bấm “Chép email” được ghi vào nhật ký (ai, lúc nào, của ai).');
  await copy.click();
  await expect(page.getByText('Đã chép email (đã ghi nhật ký).')).toBeVisible();
  expect(await clipboardLog(page)).toEqual({ copied: ['hoa@example.test'], paths: ['write'], early: [true] });
  expect(state.requests.filter(r => r.action === 'owner_feedback_copy_contact')).toEqual([{ action: 'owner_feedback_copy_contact', feedbackId: fid(1) }]);
  expect(state.copies.map(c => [c.source, c.id])).toEqual([['feedback', fid(1)]]);
  await shot(page, 'copy-email');

  await items.nth(1).click();
  await expect(copy).toBeDisabled();
  await expect(copy).toHaveAccessibleDescription('Khách gửi không có tài khoản, không có email để chép.');
  await items.nth(2).click();
  await expect(copy).toBeDisabled();
  await expect(copy).toHaveAccessibleDescription('Người gửi không để lại liên hệ, nên không chép được email.');

  // The contact is gone on the server after the item was read: refused, nothing logged, the item is read again.
  await items.nth(0).click();
  state.feedback[0].contact_email = null;
  await copy.click();
  await expect(page.getByText('Người này vừa tắt cho phép liên hệ hoặc không còn email.', { exact: false })).toBeVisible();
  await expect(copy).toBeDisabled();
  await expect(card).not.toContainText('hoa@example.test');
  expect(state.copies.length).toBe(1);
  expect((await clipboardLog(page)).copied).toEqual(['hoa@example.test']);
});

test('Chép email without ClipboardItem: writeText after the answer', async ({ page }) => {
  const state = inbox();
  await stubClipboard(page, 'text');
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  const items = page.getByRole('list', { name: 'Góp ý' }).getByRole('button');
  const copy = page.locator('.fbo-card').getByRole('button', { name: 'Chép email' });
  await items.nth(0).click();
  await copy.click();
  await expect(page.getByText('Đã chép email (đã ghi nhật ký).')).toBeVisible();
  expect(await clipboardLog(page)).toEqual({ copied: ['hoa@example.test'], paths: ['writeText'], early: [] });
});

test('Chép email with a refusing clipboard: the logged email is shown as selectable text and cleared on another item', async ({ page }) => {
  const state = inbox();
  await stubClipboard(page, 'refuse');
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  const items = page.getByRole('list', { name: 'Góp ý' }).getByRole('button');
  await items.nth(0).click();
  await page.locator('.fbo-card').getByRole('button', { name: 'Chép email' }).click();
  await expect(page.getByText('Trình duyệt không cho chép tự động.', { exact: false })).toBeVisible();
  await expect(page.locator('.fbo-copy-text')).toHaveText('hoa@example.test');
  expect(state.copies.length).toBe(1);
  expect((await clipboardLog(page)).copied).toEqual([]);
  await items.nth(1).click();
  await expect(page.locator('.fbo-copy-text')).toHaveCount(0);
});

test('delete needs the explicit confirmation; Hủy sends nothing', async ({ page }) => {
  const state = inbox();
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  const list = page.getByRole('list', { name: 'Góp ý' });
  await list.getByRole('button', { name: /Nhạc nền hơi to/ }).click();
  await page.getByRole('button', { name: 'Xóa góp ý…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xóa vĩnh viễn góp ý này?' });
  await expect(dialog).toContainText('bị xóa hẳn, không khôi phục được.');
  await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeFocused();
  await shot(page, 'delete-dialog');
  await dialog.getByRole('button', { name: 'Hủy' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.some(r => r.action === 'owner_feedback_delete')).toBe(false);

  await page.getByRole('button', { name: 'Xóa góp ý…' }).click();
  await dialog.getByRole('button', { name: 'Xóa vĩnh viễn' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'owner_feedback_delete')).toEqual({ action: 'owner_feedback_delete', feedbackId: fid(3), expectedRevision: 1 });
  await expect(page.getByText('Đã xóa góp ý.')).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('group', { name: 'Trạng thái' }).getByRole('button', { name: 'Mới (2)' })).toBeVisible();
});

test('a feedback_changed conflict shows the calm line and reloads the item with the server note', async ({ page }) => {
  const state = inbox();
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  await page.getByRole('list', { name: 'Góp ý' }).getByRole('button', { name: /Nhạc nền hơi to/ }).click();
  // Someone else saves first (revision 2, another note).
  Object.assign(state.feedback[2], { status: 'triaged', owner_note: 'Ghi chú từ nơi khác.', revision: 2 });
  await page.getByLabel('Ghi chú của Owner (học viên không thấy)').fill('Ghi chú của tôi.');
  await page.getByRole('button', { name: 'Lưu ghi chú' }).click();
  await expect(page.getByText('Góp ý này vừa được đổi ở nơi khác. Đã tải lại; hãy kiểm lại rồi lưu.')).toBeVisible();
  await expect.poll(() => state.requests.some(r => r.action === 'owner_feedback_get' && r.feedbackId === fid(3))).toBe(true);
  await expect(page.getByLabel('Ghi chú của Owner (học viên không thấy)')).toHaveValue('Ghi chú từ nơi khác.');
  await expect(page.locator('.fbo-card')).toContainText('Trạng thái: Đã xem');
  await shot(page, 'conflict');
});

test('"Xem thêm" skips no row after items leave the "Mới" filter or are deleted (offset paging)', async ({ page }) => {
  const feedback = [];
  for (let n = 1; n <= 40; n++) feedback.push(feedbackItem(n));
  const state = makeState({ feedback });
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  const list = page.getByRole('list', { name: 'Góp ý' });
  await expect(list.getByRole('listitem')).toHaveCount(25);
  const item = (n: number) => list.getByRole('button', { name: new RegExp(`Góp ý thử số ${n}:`) });

  for (const n of [1, 2, 3]) {
    await item(n).click();
    await page.locator('.fbo-card').getByRole('button', { name: 'Đánh dấu đã xem' }).click();
    await expect(page.getByText('Đã chuyển sang “Đã xem”.')).toBeVisible();
    await expect(item(n)).toHaveCount(0);
    // The item left the list but stays open in the detail.
    await expect(page.locator('.fbo-card')).toContainText('Trạng thái: Đã xem');
  }
  for (const n of [4, 5]) {
    await item(n).click();
    await page.getByRole('button', { name: 'Xóa góp ý…' }).click();
    await page.getByRole('dialog', { name: 'Xóa vĩnh viễn góp ý này?' }).getByRole('button', { name: 'Xóa vĩnh viễn' }).click();
    await expect(item(n)).toHaveCount(0);
  }
  await expect(page.getByRole('group', { name: 'Trạng thái' }).getByRole('button', { name: 'Mới (35)' })).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(25);
  await page.getByRole('button', { name: 'Xem thêm' }).click();
  // 35 new items remain; the old append of page 2 (offset 25) would have skipped numbers 26..30.
  await expect(list.getByRole('listitem')).toHaveCount(35);
  for (let n = 6; n <= 40; n++) await expect(item(n)).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0);
});

test('narrow screen: long learner text wraps and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = inbox();
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  await page.getByRole('list', { name: 'Góp ý' }).getByRole('button').first().click();
  await expect(page.locator('.fbo-card blockquote')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await shot(page, 'narrow-detail');
});

test('empty inbox, failed load with Thử lại, and the forbidden line', async ({ page }) => {
  const state = makeState();
  let mode: 'error' | 'ok' | 'forbidden' = 'error';
  state.override = body => {
    if (body.action !== 'owner_feedback_list' || mode === 'ok') return undefined;
    return mode === 'forbidden' ? { status: 403, body: { error: 'owner_access_required' } } : { status: 503, body: { error: 'feedback_unavailable' } };
  };
  await installFake(page, state);
  await openOwnerTab(page, 'Góp ý');
  await expect(page.getByText('Chưa tải được. Thử lại.')).toBeVisible();
  mode = 'ok';
  await page.getByRole('button', { name: 'Thử lại' }).click();
  // An empty inbox says so even under the default "Mới" filter (the status counts cover every status).
  await expect(page.getByText('Chưa có góp ý nào.')).toBeVisible();
  await expect(page.getByText('Không có góp ý nào khớp bộ lọc.')).toHaveCount(0);
  // With feedback that does not match the filter, the filter line and "Bỏ lọc" show instead.
  state.feedback.push(feedbackItem(9, { status: 'done' }));
  await page.getByRole('button', { name: 'Tải lại' }).click();
  await expect(page.getByText('Không có góp ý nào khớp bộ lọc.')).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ lọc' }).click();
  await expect(page.getByRole('list', { name: 'Góp ý' }).getByRole('listitem')).toHaveCount(1);
  mode = 'forbidden';
  await page.getByRole('button', { name: 'Tải lại' }).click();
  await expect(page.getByText('Chỉ Owner xem hộp góp ý. Tài khoản này không có quyền.')).toBeVisible();
});
