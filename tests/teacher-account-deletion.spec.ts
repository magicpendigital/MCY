import { expect, test, type Page } from '@playwright/test';
import { TEACHER_COPY as T } from '../src/staff/teacherDeletionStaff';
import { finishDeletion, installTeacherDeletion, makeDeletion, request, teacherId } from './support/teacherDeletionFake';

// LC3 teacher page "Tài khoản" (board LC3b-Giang-vien-xoa-tai-khoan) against the real Edge handler and a fictional rpc
// (tests/support/teacherDeletionFake.ts). UI evidence only: SQL rules, RLS, JWTs and devices are not proven here.

async function openAccount(page: Page) {
  await page.goto('/?workspace=teacher');
  const nav = page.getByRole('navigation').filter({ has: page.getByRole('button', { name: 'Tài khoản', exact: true }) });
  await nav.getByRole('button', { name: 'Tài khoản', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Tài khoản', exact: true });
  await panel.waitFor({ timeout: 30_000 });
  return panel;
}

test('"Tài khoản" is the last sidebar entry; the page reads nothing until opened', async ({ page }) => {
  const f = makeDeletion();
  await installTeacherDeletion(page, f);
  await page.goto('/?workspace=teacher');
  const last = page.locator('nav button').last();
  await expect(last).toHaveText('Tài khoản');
  expect(f.calls).toHaveLength(0);
  await last.click();
  await expect(page.getByRole('heading', { name: T.title })).toBeVisible();
  // The heading is static, so wait for the read itself (React dev mode may read twice; only reads are allowed).
  await expect.poll(() => [...new Set(f.calls.map(c => c.name))]).toEqual(['mcy_teacher_deletion_request_read']);
});

test('no request: what is deleted and kept, legal flags, the XÓA dialog, then the submitted view with blockers', async ({ page }) => {
  const f = makeDeletion();
  await installTeacherDeletion(page, f);
  const panel = await openAccount(page);
  await expect(panel).toContainText(T.description);
  for (const line of T.deletedList) await expect(panel).toContainText(line);
  await expect(panel.getByRole('img', { name: 'điểm pháp lý chờ luật sư xem' }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-teacher-1-none.png', fullPage: true });

  await panel.getByRole('button', { name: T.submit }).click();
  const dialog = page.getByRole('dialog', { name: T.title });
  await expect(dialog).toContainText(T.confirm);
  const send = dialog.getByRole('button', { name: T.send });
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await send.click({ force: true });
  expect(f.calls.filter(c => c.name === 'mcy_teacher_deletion_request_submit')).toHaveLength(0);
  await dialog.getByLabel(T.field).fill('xóa');
  await expect(send).toHaveAttribute('aria-disabled', 'false');
  await page.screenshot({ path: 'test-results/lc3-teacher-2-confirm.png' });
  await send.click();
  await expect(dialog).toHaveCount(0);

  await expect(panel).toContainText(T.sentBefore.trim());
  await expect(panel.getByLabel('X O A gạch 3 F 9 A 2 C')).toHaveText('XOA-3F9A2C');
  await expect(panel).toContainText(T.blockersLeft(3));
  await expect(panel).toContainText(T.openCohorts);
  await expect(panel).toContainText(T.pendingProposals);
  await expect(panel).toContainText(T.intakeStopped);
  await expect(panel).toContainText(T.visible(8));
  await page.screenshot({ path: 'test-results/lc3-teacher-3-submitted.png', fullPage: true });

  // Stop intake for the open-intake class, then hide the teacher's own visible lessons.
  await panel.getByRole('button', { name: T.stopIntake }).click();
  await expect(panel.getByText(T.stopped)).toBeVisible();
  await expect(panel.getByRole('button', { name: T.stopIntake })).toHaveCount(0);
  await panel.getByRole('button', { name: T.hide }).click();
  await expect(panel.getByText(T.hidden(8))).toBeVisible();
  await expect(panel).toContainText(T.noneVisible);
  const hide = f.calls.find(c => c.name === 'mcy_teacher_content_hide');
  expect(hide?.args.p_item_ids).toHaveLength(12);

  // Proposals open the classes section.
  await panel.getByRole('button', { name: T.openProposals }).click();
  await expect(page.getByRole('button', { name: 'Đợt học của tôi' })).toHaveAttribute('aria-current', 'page');
});

test('withdraw, refused with a plain reason, and the limit message keeps the page', async ({ page }) => {
  const f = makeDeletion({ requests: [request()], cohorts: [], pendingProposals: 0 });
  await installTeacherDeletion(page, f);
  const panel = await openAccount(page);
  await expect(panel).toContainText(T.waiting(''));
  await panel.getByRole('button', { name: T.withdraw }).click();
  await expect(panel.getByText(T.withdrawn).first()).toBeVisible();
  await expect(panel.getByRole('button', { name: T.submit })).toBeVisible();

  f.requests[0] = request({ status: 'refused', decided_at: new Date().toISOString(), revision: 3, refuse_reason_code: 'identity_unclear', refuse_note: 'ghi chú nội bộ' });
  await page.reload();
  const again = await openAccount(page);
  await expect(again).toContainText('Yêu cầu chưa được duyệt. Lý do:');
  await expect(again).not.toContainText('ghi chú nội bộ');
  await expect(again.getByRole('button', { name: T.resubmit })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-teacher-4-refused.png', fullPage: true });

  f.fail = { mcy_teacher_deletion_request_submit: { code: 'PT429', message: 'deletion_limit_reached' } };
  await again.getByRole('button', { name: T.resubmit }).click();
  const dialog = page.getByRole('dialog', { name: T.title });
  await dialog.getByLabel(T.field).fill('XOA');
  await dialog.getByRole('button', { name: T.send }).click();
  await expect(page.getByRole('alert').filter({ hasText: T.limit })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3-teacher-5-limit.png', fullPage: true });
});

test('approved (being deleted), then the account is gone: state E replaces the workspace sign-in and names nobody', async ({ page }) => {
  const f = makeDeletion({ requests: [request({ status: 'executing', decided_at: new Date().toISOString(), revision: 2 })], cohorts: [], pendingProposals: 0 });
  await installTeacherDeletion(page, f);
  const panel = await openAccount(page);
  await expect(panel).toContainText(T.approvedAfter.slice(2));
  await expect(panel.getByRole('button', { name: T.withdraw })).toBeVisible();
  await expect(panel).not.toContainText('teacher_busy');
  await page.screenshot({ path: 'test-results/lc3-teacher-6-executing.png', fullPage: true });

  finishDeletion(f);
  await page.getByRole('button', { name: 'Đợt học của tôi' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Tài khoản', exact: true }).click();
  await expect(page.getByRole('heading', { name: T.done })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: T.backHome })).toHaveAttribute('href', '/');
  await expect(page.locator('body')).not.toContainText('Cô Lan Thử');
  await expect(page.locator('body')).not.toContainText(teacherId);
  await expect(page.locator('body')).not.toContainText('@');
  await page.screenshot({ path: 'test-results/lc3-teacher-7-deleted.png', fullPage: true });
});

test('switch off or server error: a link to the public deletion page; no connection: Thử lại and no actions', async ({ page }) => {
  const f = makeDeletion({ envOpen: false });
  await installTeacherDeletion(page, f);
  const panel = await openAccount(page);
  await expect(panel).toContainText(T.off);
  await expect(panel.getByRole('link', { name: T.offLink })).toHaveAttribute('href', '/delete-account.html');
  await expect(panel.getByRole('button', { name: T.submit })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3-teacher-8-off.png', fullPage: true });

  // A server error (503) is the same board state J.
  f.envOpen = true;
  f.fail = { mcy_teacher_deletion_request_read: { code: '22P02', message: 'boom' } };
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Tài khoản', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tài khoản', exact: true })).toContainText(T.off);

  f.fail = undefined;
  // No connection: board state G, "Thử lại" reads once more; no submit or withdraw meanwhile.
  await page.route('**/functions/v1/teacher-collaboration', route => route.abort('internetdisconnected'));
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Tài khoản', exact: true }).click();
  const p3 = page.getByRole('region', { name: 'Tài khoản', exact: true });
  await expect(p3.getByRole('alert')).toContainText(T.loadFailed);
  await expect(p3.getByRole('button', { name: T.submit })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3-teacher-10-error.png', fullPage: true });
  await page.unroute('**/functions/v1/teacher-collaboration', undefined);
  await installTeacherDeletion(page, f);
  await p3.getByRole('button', { name: T.retry }).click();
  await expect(p3.getByRole('button', { name: T.submit })).toBeVisible();
});

test('narrow screen: buttons are at least 44px and the class table stays readable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = makeDeletion({ requests: [request()] });
  await installTeacherDeletion(page, f);
  await page.goto('/?workspace=teacher');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Tài khoản', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Tài khoản', exact: true });
  await expect(panel.getByRole('button', { name: T.stopIntake })).toBeVisible();
  for (const name of [T.withdraw, T.stopIntake, T.hide, T.openProposals]) {
    const box = await panel.getByRole('button', { name }).boundingBox();
    expect(box && box.height >= 44, name).toBeTruthy();
  }
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(392);
  await page.screenshot({ path: 'test-results/lc3-teacher-9-mobile.png', fullPage: true });
});
