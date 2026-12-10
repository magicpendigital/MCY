import { expect, test } from '@playwright/test';
import { COPY } from '../src/staff/liveClassesStaff';
import { cohort, DAY, entitlement, HOUR, installTeacher, learner2Id, learnerId, makeLive, openTeacherLive, otherTeacherId, session, writes } from './support/liveClassesFake';

// LC0 teacher section "Đợt học của tôi" against a fictional owner-control-plane (tests/support/liveClassesFake.ts) behind the
// real Edge reader. UI evidence only: the server-side 24-hour rule and roles are proven by the SQL tests, not here.

/** A Vietnam-time value for <input type="datetime-local">, `ms` from now. */
const vnInput = (ms: number) => new Date(Date.now() + ms + 7 * HOUR).toISOString().slice(0, 16);

const seeded = () => makeLive({
  cohorts: [cohort(1, { title: 'Yoga buổi tối · đợt thử', max_learners: 12 }), cohort(2, { title: 'Đợt của giảng viên khác', teacher_id: otherTeacherId })],
  sessions: [session(1, 1, 10 * HOUR), session(2, 1, 3 * DAY)],
  entitlements: [entitlement(1, 1, learnerId), entitlement(2, 1, learner2Id)],
});

test('teacher sees only own cohort; a session under 24 hours has no move or cancel, and adding one under 24 hours is refused here', async ({ page }) => {
  const f = seeded();
  await installTeacher(page, f);
  await openTeacherLive(page);
  const panel = page.getByRole('region', { name: 'Đợt học của tôi' });
  await expect(panel.getByRole('heading', { name: 'Yoga buổi tối · đợt thử' })).toBeVisible();
  await expect(panel).not.toContainText('Đợt của giảng viên khác');

  const rows = panel.getByRole('table', { name: 'Buổi học của đợt' }).getByRole('row');
  const soon = rows.nth(1), later = rows.nth(2);
  await expect(soon.getByRole('button', { name: 'Dời giờ' })).toHaveCount(0);
  await expect(soon.getByRole('button', { name: 'Hủy buổi' })).toHaveCount(0);
  await expect(soon).toContainText(COPY.notice24Row);
  await expect(later.getByRole('button', { name: 'Dời giờ' })).toBeVisible();
  await expect(later.getByRole('button', { name: 'Hủy buổi' })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc0-teacher-sessions.png', fullPage: true });

  await panel.getByRole('button', { name: 'Thêm buổi' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thêm buổi cho Yoga buổi tối · đợt thử' });
  await dialog.getByLabel('Bắt đầu').fill(vnInput(5 * HOUR));
  await dialog.getByRole('button', { name: 'Thêm buổi' }).click();
  await expect(dialog.getByText(COPY.notice24)).toBeVisible();

  // Meeting link mirror: http, credentials and localhost are refused before sending.
  await dialog.getByLabel('Bắt đầu').fill(vnInput(3 * DAY + 2 * HOUR));
  for (const bad of ['http://meet.example.test/abc', 'https://user:pw@meet.example.test/abc', 'https://localhost/room']) {
    await dialog.getByLabel('Link phòng học (không bắt buộc)').fill(bad);
    await dialog.getByRole('button', { name: 'Thêm buổi' }).click();
    await expect(dialog.getByText(COPY.meetingUrl)).toBeVisible();
  }
  expect(writes(f)).toHaveLength(0);
  await page.screenshot({ path: 'test-results/lc0-teacher-add-refused.png' });

  await dialog.getByLabel('Link phòng học (không bắt buộc)').fill('https://meet.google.com/abc-defg-hij');
  await dialog.getByRole('button', { name: 'Thêm buổi' }).click();
  await expect(panel.getByText('Đã thêm buổi.')).toBeVisible();
  const added = writes(f);
  expect(added).toHaveLength(1);
  expect(added[0]).toMatchObject({ action: 'live_session_save', cohortId: f.cohorts[0].id, durationMinutes: 60,
    meetingUrl: 'https://meet.google.com/abc-defg-hij', expectedRevision: 0 });
  await expect(panel.getByRole('table', { name: 'Buổi học của đợt' }).getByRole('row')).toHaveCount(4);
});

test('the server 24-hour refusal reaches the teacher as the notice, not the code', async ({ page }) => {
  const f = seeded();
  f.fail = { live_session_set_status: { code: 'PT409', message: 'teacher_notice_24h' } };
  await installTeacher(page, f);
  await openTeacherLive(page);
  const panel = page.getByRole('region', { name: 'Đợt học của tôi' });
  const later = panel.getByRole('table', { name: 'Buổi học của đợt' }).getByRole('row').nth(2);
  await later.getByRole('button', { name: 'Hủy buổi' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hủy buổi 2?' });
  await dialog.getByLabel('Lý do cho học viên').selectOption('busy');
  await dialog.getByRole('button', { name: 'Hủy buổi' }).click();
  await expect(page.getByText(COPY.notice24)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('teacher_notice_24h');
  expect(writes(f)).toEqual([{ action: 'live_session_set_status', sessionId: f.sessions[1].id, status: 'cancelled', reason: 'Giảng viên bận', expectedRevision: 1 }]);
});

test('roster shows the count, names only of learners who allow sharing, and no email or source', async ({ page }) => {
  const f = seeded();
  await installTeacher(page, f);
  await openTeacherLive(page);
  const panel = page.getByRole('region', { name: 'Đợt học của tôi' });
  await panel.getByRole('button', { name: 'Học viên (2)' }).click();
  await expect(panel.getByText('Học viên: 2 đã ghi danh')).toBeVisible();
  await expect(panel.getByText('Cho phép chia sẻ với giảng viên: Học viên An.')).toBeVisible();
  await expect(panel.getByText(/1 người chưa cho phép/)).toBeVisible();
  await expect(panel.getByText(COPY.rosterPrivacy, { exact: false })).toBeVisible();
  for (const hidden of ['@example.test', 'chuyển khoản', learner2Id.slice(0, 8), learnerId.slice(0, 8)]) await expect(panel).not.toContainText(hidden);
  // Teacher reads never ask for Owner-only data.
  expect(f.requests.filter(b => ['live_entitlements_read', 'live_audit_read', 'teacher_roster'].includes(b.action))).toHaveLength(0);
  await page.screenshot({ path: 'test-results/lc0-teacher-roster.png', fullPage: true });
});

test('with the DB switch off the teacher sees the calm off note', async ({ page }) => {
  const f = seeded();
  f.settings.enabled = false;
  await installTeacher(page, f);
  await openTeacherLive(page);
  await expect(page.getByRole('region', { name: 'Đợt học của tôi' }).getByText(COPY.teacherOff)).toBeVisible();
});
