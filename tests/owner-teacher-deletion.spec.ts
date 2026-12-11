import { expect, test, type Page } from '@playwright/test';
import { OWNER_COPY as O, TEACHER_COPY } from '../src/staff/teacherDeletionStaff';
import { COHORT, installOwnerDeletion, makeDeletion, REQ, REQ2, request, teacherId } from './support/teacherDeletionFake';

// LC3 Owner queue inside "Giảng viên" (board LC3b-Owner-hang-doi-xoa) against the real Edge handler and a fictional rpc
// (tests/support/teacherDeletionFake.ts). UI evidence only: SQL rules, RLS, JWTs and devices are not proven here.

const DAY = 24 * 3600 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

async function openQueue(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: /^Giảng viên/ }).click();
  const panel = page.getByRole('region', { name: O.title });
  await panel.waitFor({ timeout: 30_000 });
  return panel;
}
const noBlockers = { cohorts: [], pendingProposals: 0 };

test('queue: open first and oldest first, "Quá 7 ngày" as text, tab badge, closed filter; no email or account id', async ({ page }) => {
  const f = makeDeletion({ requests: [
    request({ id: REQ2, request_code: 'XOA-7B21E0', submitted_at: ago(2), teacher_name: 'Thầy Minh Thử' }),
    request({ submitted_at: ago(9) }),
    request({ id: '3c000000-0000-4000-8000-0000000000a3', request_code: 'XOA-11AA22', status: 'refused', decided_at: ago(20), submitted_at: ago(25), refuse_reason_code: 'other', revision: 2 }),
  ] });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  const rows = panel.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText('XOA-3F9A2C');
  await expect(rows.nth(1)).toContainText(O.overdue);
  await expect(rows.nth(2)).toContainText('XOA-7B21E0');
  await expect(rows.nth(2)).not.toContainText(O.overdue);
  await expect(page.getByRole('button', { name: `Giảng viên, ${O.badge(2)}` })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(teacherId);
  await expect(page.locator('body')).not.toContainText(REQ);
  await page.screenshot({ path: 'test-results/lc3-owner-1-queue.png', fullPage: true });

  await panel.getByRole('button', { name: O.closed }).click();
  await expect(panel.getByRole('table')).toContainText('XOA-11AA22');
  await expect(panel.getByRole('table')).toContainText(O.statusRefused);
});

test('blockers keep "Duyệt và xóa" off with the reason in words; the counts reload on demand', async ({ page }) => {
  const f = makeDeletion({ requests: [request()] });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await expect(panel).toContainText(O.step1(3));
  await expect(panel).toContainText(O.openCohorts(1, 7));
  await expect(panel).toContainText(O.step2(12, 8));
  await expect(panel).toContainText(O.contentNoList);
  const approve = panel.getByRole('button', { name: O.approve });
  await expect(approve).toHaveAttribute('aria-disabled', 'true');
  await expect(panel).toContainText(O.whyOffBlocked(3));
  await approve.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3-owner-2-blocked.png', fullPage: true });

  f.cohorts = f.cohorts.map(c => ({ ...c, status: 'finished' }));
  f.pendingProposals = 0;
  await panel.getByRole('button', { name: O.reloadCounts }).click();
  await expect(panel).toContainText(O.noBlockers(2));
  await expect(panel).toContainText(O.whyOffCode);
  await panel.getByRole('button', { name: /Mở Lớp trực tuyến/ }).count().then(n => expect(n).toBe(0));
  expect(f.cohorts.find(c => c.id === COHORT)?.status).toBe('finished');
});

test('approve: typed code + learners-notified box + confirm, then the deletion runs at once', async ({ page }) => {
  const f = makeDeletion({ requests: [request()], ...noBlockers, cancelledLearners: 3 });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await expect(panel).toContainText(O.cancelled(3));
  await panel.getByLabel(O.typeCode).fill('xoa-3f9a2c');
  await expect(panel).toContainText(O.whyOffNotified);
  await panel.getByLabel(O.notified(3)).check();
  const approve = panel.getByRole('button', { name: O.approve });
  await expect(approve).toHaveAttribute('aria-disabled', 'false');
  await page.screenshot({ path: 'test-results/lc3-owner-3-ready.png', fullPage: true });
  await approve.click();
  const dialog = page.getByRole('dialog', { name: O.approveConfirmTitle });
  await expect(dialog).toContainText(O.approveConfirm('Cô Lan Thử'));
  await expect(dialog.getByRole('button', { name: O.cancel })).toBeFocused();
  await dialog.getByRole('button', { name: O.approve }).click();
  await expect(panel.getByText(O.doneNow)).toBeVisible();
  expect(f.calls.map(c => c.name).filter(n => n.includes('approve') || n.includes('execute')))
    .toEqual(['mcy_owner_teacher_deletion_approve', 'mcy_owner_teacher_deletion_execute']);
  const args = f.calls.find(c => c.name === 'mcy_owner_teacher_deletion_approve')!.args;
  expect(args.p_learners_notified).toBe(true);
  await expect(panel).toContainText(O.empty);
  await expect(page.getByRole('button', { name: 'Giảng viên', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-owner-4-done.png', fullPage: true });
});

test('busy execute stays approved with "Thử xóa lại" (confirm) and a refuse path; the retry finishes it', async ({ page }) => {
  const f = makeDeletion({ requests: [request()], ...noBlockers, executeHeld: 'teacher_busy' });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await panel.getByLabel(O.typeCode).fill('XOA-3F9A2C');
  await panel.getByRole('button', { name: O.approve }).click();
  await page.getByRole('dialog').getByRole('button', { name: O.approve }).click();
  await expect(panel.getByText(O.busy)).toBeVisible();
  await expect(panel).toContainText(O.statusExecuting);
  await expect(panel).not.toContainText('teacher_busy');
  await expect(panel.getByRole('button', { name: O.refuseOpen })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-owner-5-busy.png', fullPage: true });

  await panel.getByRole('button', { name: O.retryDelete }).click();
  const dialog = page.getByRole('dialog', { name: O.executeConfirmTitle });
  await dialog.getByRole('button', { name: O.retryDelete }).click();
  await expect(panel.getByText(O.doneNow)).toBeVisible();
});

test('refuse: five reasons, a private note with a counter, a preview of what the teacher sees, confirm', async ({ page }) => {
  const f = makeDeletion({ requests: [request()] });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await panel.getByRole('button', { name: O.refuseOpen }).click();
  const dialog = page.getByRole('dialog', { name: O.refuseTitle('XOA-3F9A2C') });
  await expect(dialog.getByRole('radio')).toHaveCount(5);
  await dialog.getByRole('radio').nth(1).check();
  await dialog.getByLabel(O.refuseNote).fill('Chờ xác nhận qua email đăng ký');
  await expect(dialog).toContainText('30/300');
  await expect(dialog).toContainText('Giảng viên sẽ thấy');
  await dialog.getByLabel(O.refuseNote).fill('<b>');
  await expect(dialog.getByRole('button', { name: O.refuse })).toHaveAttribute('aria-disabled', 'true');
  await dialog.getByLabel(O.refuseNote).fill('Chờ xác nhận qua email đăng ký');
  await page.screenshot({ path: 'test-results/lc3-owner-6-refuse.png', fullPage: true });
  await dialog.getByRole('button', { name: O.refuse }).click();
  await expect(panel.getByText(O.refusedNow)).toBeVisible();
  const args = f.calls.find(c => c.name === 'mcy_owner_teacher_deletion_refuse')!.args;
  expect(args.p_note).toBe('Chờ xác nhận qua email đăng ký');
  expect(TEACHER_COPY.refused('x')).toContain('Bạn có thể gửi lại');
});

test('stale approve reloads the queue; empty queue and switch off', async ({ page }) => {
  const f = makeDeletion({ requests: [request()], ...noBlockers });
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await panel.getByLabel(O.typeCode).fill('XOA-3F9A2C');
  f.requests[0].revision = 5;
  await panel.getByRole('button', { name: O.approve }).click();
  await page.getByRole('dialog').getByRole('button', { name: O.approve }).click();
  await expect(panel.getByText(O.stale)).toBeVisible();

  f.requests = [];
  await panel.getByRole('button', { name: O.reload, exact: true }).click();
  await expect(panel).toContainText(O.empty);
  await expect(panel.getByRole('button', { name: O.seeClosed })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-owner-7-empty.png', fullPage: true });

  f.envOpen = false;
  await page.reload();
  const off = await openQueue(page);
  await expect(off).toContainText(O.off);
  await page.screenshot({ path: 'test-results/lc3-owner-8-off.png', fullPage: true });
});
