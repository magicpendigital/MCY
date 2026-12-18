import { expect, test } from '@playwright/test';
import { COPY } from '../src/staff/liveClassesStaff';
import { at, cohort, DAY, entitlement, HOUR, installOwner, learner2Id, learnerId, makeLive, openOwnerLive, session, teacherId, writes } from './support/liveClassesFake';

// LC0 Owner tab "Lớp trực tuyến" against a fictional owner-control-plane (tests/support/liveClassesFake.ts). The real Edge reader
// checks every body (unknown keys are refused). UI evidence only: no role, RLS or staging proof.

const seeded = () => makeLive({
  cohorts: [cohort(1, { title: 'Yoga buổi tối · đợt thử', max_learners: 12 })],
  sessions: [session(1, 1, 3 * DAY), session(2, 1, 10 * DAY)],
  entitlements: [entitlement(1, 1, learnerId)],
  audit: [{ occurred_at: at(-3 * DAY), actor_id: '22222222-2222-4222-8222-222222222222', action: 'entitlement.grant', object_table: null,
    object_id: 'e1e1e1e1-0000-4000-8000-000000000001', reason: 'bank_transfer', metadata: { by_role: 'owner', note: 'Không được hiện' } }],
});

test('Owner opens the tab, the teacher select lists active teachers only, and creating a cohort sends the Edge keys', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const tabs = await page.getByRole('navigation', { name: 'Các phần quản trị' }).getByRole('button').allTextContents();
  expect(tabs.slice(-4)).toEqual(['Góp ý', 'Nhật ký email', 'Lớp trực tuyến', 'Đo lường']);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });
  await expect(panel.getByRole('heading', { name: 'Đợt học và ghi danh' })).toBeVisible();
  await expect(panel.getByText('Lớp trực tuyến: đang bật')).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Yoga buổi tối · đợt thử' })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc0-owner-tab.png', fullPage: true });

  await panel.getByRole('button', { name: 'Tạo đợt học' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạo đợt học' });
  const teacher = dialog.getByLabel('Giảng viên giảng dạy (bắt buộc)');
  await expect(teacher.locator('option')).toHaveText(['Chọn giảng viên', 'Cô Lan Thử', 'Thầy Minh Thử']);
  await expect(dialog).not.toContainText('@example.test');
  await expect(dialog).not.toContainText('Ngừng Dạy');

  // Required teacher: nothing is sent without one.
  await dialog.getByLabel('Tên đợt').fill('Yoga sáng · đợt 2');
  const before = writes(f).length;
  await dialog.getByRole('button', { name: 'Tạo đợt học' }).click();
  await expect(dialog).toBeVisible();
  expect(writes(f).length).toBe(before);

  await teacher.selectOption(teacherId);
  await dialog.getByLabel('Sĩ số tối đa (tùy chọn)').fill('10');
  await page.screenshot({ path: 'test-results/lc0-owner-cohort-dialog.png' });
  await dialog.getByRole('button', { name: 'Tạo đợt học' }).click();
  await expect(panel.getByText('Đã tạo đợt học. Thêm buổi ở thẻ “Buổi học”.')).toBeVisible();
  const sent = writes(f).filter(b => b.action === 'live_cohort_save');
  expect(sent).toHaveLength(1);
  expect(sent[0]).toEqual({ action: 'live_cohort_save', kind: 'group', title: 'Yoga sáng · đợt 2', teacherId, autoMaxDays: 120, status: 'open',
    expectedRevision: 0, maxLearners: 10 });
  await expect(panel.getByRole('heading', { name: 'Yoga sáng · đợt 2' })).toBeVisible();
});

test('Owner grants, sees the enrolled row, revokes with a reason code, and the audit never shows free text', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });

  await panel.getByRole('button', { name: 'Ghi danh', exact: true }).click();
  const grant = page.getByRole('dialog', { name: 'Ghi danh vào Yoga buổi tối · đợt thử' });
  await expect(grant.getByText(COPY.noteNoNames)).toBeVisible();
  await grant.getByLabel('Học viên: mã tài khoản').fill(learner2Id.toUpperCase());
  await grant.getByLabel('Thử miễn phí (đợt thử)').check();
  // The confirmation is required before anything is sent.
  await grant.getByRole('button', { name: 'Ghi danh', exact: true }).click();
  expect(writes(f)).toHaveLength(0);
  await grant.getByLabel(COPY.grantConfirm).check();
  await page.screenshot({ path: 'test-results/lc0-owner-grant-dialog.png' });
  await grant.getByRole('button', { name: 'Ghi danh', exact: true }).click();
  await expect(panel.getByRole('status').filter({ hasText: /^Đã ghi danh Tài khoản …/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đã ghi danh (2)' })).toBeVisible();
  const g = writes(f).find(b => b.action === 'live_entitlement_grant')!;
  expect(Object.keys(g).sort()).toEqual(['action', 'idempotencyKey', 'reasonCode', 'source', 'subjectKind', 'subjectRef', 'userId', 'validUntilMode']);
  expect(g).toMatchObject({ userId: learner2Id, subjectKind: 'cohort', source: 'owner_grant', reasonCode: 'pilot_free', validUntilMode: 'auto' });

  await panel.getByRole('button', { name: 'Đã ghi danh (2)' }).click();
  const table = panel.getByRole('table', { name: 'Đã ghi danh' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).toContainText('Học viên An');
  await expect(panel).not.toContainText('@example.test');
  await page.screenshot({ path: 'test-results/lc0-owner-enrolled.png', fullPage: true });

  await table.getByRole('row', { name: /Học viên An/ }).getByRole('button', { name: 'Thu hồi' }).click();
  const revoke = page.getByRole('dialog', { name: 'Thu hồi ghi danh của Học viên An' });
  await expect(revoke.getByText(COPY.revokeWarn)).toBeVisible();
  await revoke.getByRole('button', { name: 'Thu hồi' }).click();
  await expect(revoke.getByText('Hãy chọn lý do.')).toBeVisible();
  await revoke.getByLabel('Lý do (bắt buộc, chỉ Owner thấy)').selectOption('learner_request');
  await revoke.getByRole('button', { name: 'Thu hồi' }).click();
  await expect(panel.getByText('Đã thu hồi ghi danh của Học viên An.')).toBeVisible();
  expect(writes(f).find(b => b.action === 'live_entitlement_revoke')).toEqual({ action: 'live_entitlement_revoke',
    entitlementId: 'e1e1e1e1-0000-4000-8000-000000000001', reasonCode: 'learner_request', expectedRevision: 1 });

  await panel.getByRole('button', { name: 'Nhật ký', exact: true }).click();
  const log = panel.getByRole('list', { name: 'Nhật ký, mới nhất ở trên' });
  await expect(log.getByRole('listitem')).toHaveCount(3);
  await expect(log).not.toContainText('Không được hiện');
  expect(f.requests.find(b => b.action === 'live_audit_read')).toEqual({ action: 'live_audit_read', limit: 500 });
});

test('Owner turns the live switch off with the revision', async ({ page }) => {
  const f = seeded();
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });
  await panel.getByRole('button', { name: 'Tắt', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Tắt lớp trực tuyến?' });
  await dialog.getByRole('button', { name: 'Tắt', exact: true }).click();
  await expect(panel.getByText('Đã tắt lớp trực tuyến.')).toBeVisible();
  await expect(panel.getByText('Lớp trực tuyến: đang tắt')).toBeVisible();
  expect(writes(f)).toEqual([{ action: 'live_settings_set', enabled: false, expectedRevision: 3 }]);
});

test('Owner moves a session under 24 hours with a reason; the late note shows and the move is saved', async ({ page }) => {
  const f = makeLive({ cohorts: [cohort(1)], sessions: [session(1, 1, 10 * HOUR)] });
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });
  const row = panel.getByRole('table', { name: 'Buổi học của đợt' }).getByRole('row').nth(1);
  await expect(row).not.toContainText(COPY.notice24Row);
  await row.getByRole('button', { name: 'Dời giờ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Dời buổi 1' });
  await expect(dialog.getByText(COPY.ownerLate)).toBeVisible();
  await dialog.getByLabel('Thời lượng (phút)').fill('75');
  await dialog.getByLabel('Lý do cho học viên').selectOption('tech');
  await dialog.getByRole('button', { name: 'Dời buổi' }).click();
  await expect(panel.getByText('Đã dời buổi.')).toBeVisible();
  const moved = writes(f).find(b => b.action === 'live_session_save')!;
  expect(moved).toMatchObject({ sessionId: f.sessions[0].id, durationMinutes: 75, reason: 'Sự cố kỹ thuật', expectedRevision: 1 });
});

test('server refusals show calm Vietnamese copy and never the code', async ({ page }) => {
  const f = seeded();
  f.fail = { live_entitlement_grant: { code: 'PT409', message: 'entitlement_exists' } };
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });
  await panel.getByRole('button', { name: 'Ghi danh', exact: true }).click();
  const grant = page.getByRole('dialog', { name: 'Ghi danh vào Yoga buổi tối · đợt thử' });
  await grant.getByLabel('Học viên: mã tài khoản').fill(learnerId);
  await grant.getByLabel(COPY.grantConfirm).check();
  await grant.getByRole('button', { name: 'Ghi danh', exact: true }).click();
  await expect(grant.getByRole('alert')).toHaveText(COPY.entitlementExists);
  await expect(page.locator('body')).not.toContainText('entitlement_exists');
  // The data entered stays in the dialog.
  await expect(grant.getByLabel('Học viên: mã tài khoản')).toHaveValue(learnerId);
});

test('the env switch off shows the "not open on this server" note and no controls', async ({ page }) => {
  const f = seeded();
  f.envOpen = false;
  await installOwner(page, f);
  await openOwnerLive(page);
  const panel = page.getByRole('region', { name: 'Lớp trực tuyến' });
  await expect(panel.getByText(COPY.unavailable)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Tạo đợt học' })).toHaveCount(0);
  await expect(panel).not.toContainText('live_classes_unavailable');
});
