import { expect, test, type Page } from '@playwright/test';
import { COPY as LIVE_COPY } from '../src/staff/liveClassesStaff';
import { COPY } from '../src/staff/liveProposalsStaff';
import { installOwner, makeLive, openOwnerLive, pid, proposal, writes } from './support/liveClassesFake';

// LC2 part 2 Owner section (board LC2-Tao-lop 3 and 5) under the LC0 tab "Lớp trực tuyến", against the fictional owner-control-plane
// behind the REAL Edge reader. UI evidence only: no role, RLS or staging proof.

const region = (page: Page) => page.getByRole('region', { name: 'Đề xuất lớp của giảng viên' });
const seeded = () => makeLive({ proposals: [
  proposal(1, { title: 'Thở chậm buổi sáng', has_note: true, note: 'Muốn mở trước Tết.' }),
  proposal(2, { title: 'PT phục hồi lưng', kind: 'pt_1_1', desired_capacity: null, desired_sessions: 10 }),
  proposal(3, { title: 'Lớp đã rút', status: 'withdrawn', closed_at: new Date().toISOString() }),
] });

test('Owner lists proposals, reads the detail table, and opens a group class: the new cohort appears in the LC0 list', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await expect(panel.getByRole('button', { name: 'Đề xuất chờ mở (2)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByText(COPY.ownerListNote)).toBeVisible();
  const detail = panel.getByRole('table', { name: 'Đề xuất và phần Owner đặt khi mở' });
  await expect(panel.getByRole('heading', { name: 'Thở chậm buổi sáng' })).toBeVisible();
  await expect(detail).toContainText('Cô Lan Thử (người đề xuất)');
  await expect(detail).toContainText('Mong muốn 12');
  await expect(detail).toContainText('“Muốn mở trước Tết.”');
  await expect(panel).not.toContainText('Lớp đã rút');
  await expect(panel).not.toContainText('33333333');
  await page.screenshot({ path: 'test-results/lc2-owner-list.png', fullPage: true });

  await panel.getByRole('button', { name: 'Mở lớp…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mở lớp “Thở chậm buổi sáng”' });
  await expect(dialog.getByLabel('Sĩ số tối đa')).toHaveValue('12');
  await expect(dialog.getByLabel('Hạn dùng tối đa (ngày)')).toHaveValue('120');
  await expect(dialog.getByText(COPY.openAudit)).toBeVisible();
  await page.screenshot({ path: 'test-results/lc2-owner-open-dialog.png' });
  await dialog.getByRole('button', { name: 'Mở lớp' }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText(/^Đã mở lớp\./)).toBeVisible();
  expect(writes(f).slice(-1)[0]).toEqual({ action: 'live_proposal_decide', proposalId: pid(1), decision: 'open', maxLearners: 12, paidSessions: null,
    autoMaxDays: 120, expectedRevision: 1 });
  await expect(page.getByRole('region', { name: 'Lớp trực tuyến' }).getByRole('heading', { name: 'Thở chậm buổi sáng' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đã xử lý (2)' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/lc2-owner-opened.png', fullPage: true });
});

test('a PT proposal needs paid sessions within the day limit before anything is sent', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await panel.getByRole('button', { name: /PT phục hồi lưng/ }).click();
  await panel.getByRole('button', { name: 'Mở lớp…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mở lớp “PT phục hồi lưng”' });
  await expect(dialog.getByLabel('Số buổi trả phí')).toHaveValue('10');
  await dialog.getByLabel('Số buổi trả phí').fill('20');
  const before = writes(f).length;
  await dialog.getByRole('button', { name: 'Mở lớp' }).click();
  await expect(dialog.getByText(LIVE_COPY.autoTooShort)).toBeVisible();
  expect(writes(f).length).toBe(before);
  await dialog.getByLabel('Số buổi trả phí').fill('12');
  await dialog.getByRole('button', { name: 'Mở lớp' }).click();
  await expect(dialog).toBeHidden();
  expect(writes(f).slice(-1)[0]).toMatchObject({ decision: 'open', maxLearners: null, paidSessions: 12, autoMaxDays: 120 });
});

test('Owner declines with a fixed reason (no free text); the reason is required', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await panel.getByRole('button', { name: 'Chưa mở…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chưa mở đề xuất này' });
  await expect(dialog.getByRole('radio')).toHaveCount(5);
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Chưa mở' }).click();
  await expect(dialog.getByText(COPY.errReason)).toBeVisible();
  await dialog.getByRole('radio', { name: 'Trùng lịch' }).check();
  await page.screenshot({ path: 'test-results/lc2-owner-decline-dialog.png' });
  await dialog.getByRole('button', { name: 'Chưa mở' }).click();
  await expect(dialog).toBeHidden();
  expect(writes(f).slice(-1)[0]).toEqual({ action: 'live_proposal_decide', proposalId: pid(1), decision: 'decline', reasonCode: 'schedule_conflict',
    expectedRevision: 1 });
  await expect(panel.getByRole('heading', { name: 'Thở chậm buổi sáng' })).toBeVisible();
  await expect(panel).toContainText('Lý do: trùng lịch');
});

test('a proposal the teacher withdrew meanwhile reloads with a calm text', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await panel.getByRole('button', { name: 'Mở lớp…' }).click();
  Object.assign(f.proposals[0], { status: 'withdrawn', closed_at: new Date().toISOString(), revision: 2 });
  await page.getByRole('dialog', { name: 'Mở lớp “Thở chậm buổi sáng”' }).getByRole('button', { name: 'Mở lớp' }).click();
  await expect(panel.getByText(COPY.ownerClosed)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đề xuất chờ mở (1)' })).toBeVisible();
});

test('the proposal switch asks first, then sends the settings revision', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await expect(panel.getByText('Giảng viên đề xuất lớp: đang bật')).toBeVisible();
  await panel.getByRole('button', { name: 'Tắt đề xuất lớp của giảng viên' }).click();
  const confirm = page.getByRole('dialog', { name: 'Tắt đề xuất lớp của giảng viên?' });
  await expect(confirm.getByText(COPY.switchConfirmOff)).toBeVisible();
  await page.screenshot({ path: 'test-results/lc2-owner-switch-confirm.png' });
  await confirm.getByRole('button', { name: 'Hủy' }).click();
  expect(writes(f).filter(b => b.action === 'live_proposals_settings_set')).toHaveLength(0);
  await panel.getByRole('button', { name: 'Tắt đề xuất lớp của giảng viên' }).click();
  await page.getByRole('dialog', { name: 'Tắt đề xuất lớp của giảng viên?' }).getByRole('button', { name: 'Tắt', exact: true }).click();
  await expect(panel.getByText('Đã tắt đề xuất lớp cho giảng viên.')).toBeVisible();
  await expect(panel.getByText('Giảng viên đề xuất lớp: đang tắt')).toBeVisible();
  expect(writes(f).slice(-1)[0]).toEqual({ action: 'live_proposals_settings_set', enabled: false, expectedRevision: 3 });
  expect(f.proposalsOn).toBe(false);
  await page.screenshot({ path: 'test-results/lc2-owner-switch-off.png', fullPage: true });
});

test('empty, server-off and failed-read states', async ({ page }) => {
  const f = makeLive();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await expect(panel.getByText(COPY.emptyOwnerPending)).toBeVisible();
  await page.screenshot({ path: 'test-results/lc2-owner-empty.png', fullPage: true });

  f.proposalEnvOpen = false;
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByText(COPY.ownerUnavailable)).toBeVisible();
  await expect(panel.getByText(/Giảng viên đề xuất lớp:/)).toHaveCount(0);

  f.proposalEnvOpen = true;
  f.fail = { live_proposals_read: { code: 'XX000', message: 'boom' } };
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await expect(panel).not.toContainText('boom');
  f.fail = undefined;
  await panel.getByRole('button', { name: 'Thử lại' }).click();
  await expect(panel.getByText(COPY.emptyOwnerPending)).toBeVisible();
});

test('the two switches share one revision: turning proposals on, then LC0 off (and back) never meets stale_revision (R2 M1)', async ({ page }) => {
  const f = makeLive({ proposalsOn: false });
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  const lc0 = page.getByRole('region', { name: 'Lớp trực tuyến', exact: true });
  await panel.getByRole('button', { name: 'Bật đề xuất lớp của giảng viên' }).click();
  await page.getByRole('dialog', { name: 'Bật đề xuất lớp của giảng viên?' }).getByRole('button', { name: 'Bật', exact: true }).click();
  await expect(panel.getByText('Giảng viên đề xuất lớp: đang bật')).toBeVisible();
  expect(f.settings.revision).toBe(4);

  // LC0 read again after the proposal switch: its switch sends the new revision.
  await lc0.locator('.lco-switch').getByRole('button', { name: 'Tắt', exact: true }).click();
  await page.getByRole('dialog', { name: 'Tắt lớp trực tuyến?' }).getByRole('button', { name: 'Tắt', exact: true }).click();
  await expect(lc0.getByText('Đã tắt lớp trực tuyến.')).toBeVisible();
  await expect(page.getByText(LIVE_COPY.conflict)).toHaveCount(0);
  expect(writes(f).slice(-1)[0]).toEqual({ action: 'live_settings_set', enabled: false, expectedRevision: 4 });
  expect(f.settings.enabled).toBe(false);

  // The proposal section read again after the LC0 switch: it says live classes are off and its switch sends revision 5.
  await expect(panel.getByText(COPY.switchNeedsLive)).toBeVisible();
  await panel.getByRole('button', { name: 'Tắt đề xuất lớp của giảng viên' }).click();
  await page.getByRole('dialog', { name: 'Tắt đề xuất lớp của giảng viên?' }).getByRole('button', { name: 'Tắt', exact: true }).click();
  await expect(panel.getByText('Đã tắt đề xuất lớp cho giảng viên.')).toBeVisible();
  expect(writes(f).slice(-1)[0]).toEqual({ action: 'live_proposals_settings_set', enabled: false, expectedRevision: 5 });
  expect(writes(f).filter(b => b.action.endsWith('settings_set'))).toHaveLength(3);
});

test('the Owner still decides proposals while the proposal switch is off (R2 L10)', async ({ page }) => {
  const f = makeLive({ proposalsOn: false, proposals: [proposal(1, { title: 'Gửi trước khi tắt' })] });
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = region(page);
  await expect(panel.getByText('Giảng viên đề xuất lớp: đang tắt')).toBeVisible();
  await panel.getByRole('button', { name: 'Chưa mở…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chưa mở đề xuất này' });
  await dialog.getByRole('radio', { name: 'Chưa chốt gói, giá' }).check();
  await dialog.getByRole('button', { name: 'Chưa mở' }).click();
  await expect(dialog).toBeHidden();
  expect(f.proposals[0]).toMatchObject({ status: 'declined', decline_reason_code: 'pricing_pending' });
  await expect(panel).toContainText('Lý do: chưa chốt gói, giá');
});
