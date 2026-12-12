import { expect, test, type Page } from '@playwright/test';
import { CONSENT_POLICY_VERSIONS } from '../src/backend/learnerData';
import {
  at, HOUR, installLearner, installOwnerNotify, installTeacherNotify, item, makeNotify, notifyCalls, openProfile, type FakeNotify,
} from './support/notificationsFake';

// LC1a in-app notifications UI against the isolated .invalid backend with fictional data (plans/active/2026-12-12-lc1a-ui.md).
// The real Edge readers run inside the fake; the SQL behind them is mirrored, not run. UI evidence only: nothing here proves RLS,
// the SQL consent check, the deployed Edge, real roles, Android/iOS or a real iPhone on iOS 15.
// Dev runs under React.StrictMode, so each mount effect (and its read) may run twice; the checks below look at which actions were
// sent (first-seen order) and count the writes, never the doubled reads.
const sent = (f: FakeNotify) => notifyCalls(f).filter((a, i, all) => all.indexOf(a) === i);
const count = (f: FakeNotify, action: string) => notifyCalls(f).filter(a => a === action).length;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/lc1a-${name}.png`, fullPage: true });
const learnerItems = () => [
  item(1, 'class.session_moved', { seq: 4, starts_at_before: at(20 * HOUR), starts_at_after: at(44 * HOUR), duration_minutes: 60 }),
  item(2, 'class.reminder_day', { seq: 3, starts_at: at(22 * HOUR), duration_minutes: 60 }),
  item(30, 'class.enrolled', {}, { read: true }),
];

test('learner: bell with count, list grouped MỚI / TRƯỚC ĐÓ, marked read once, a tap opens Lớp của tôi', async ({ page }) => {
  const f = makeNotify({ items: { learner: learnerItems(), staff: [] }, folded: { learner: [{ day: '2027-01-19', count: 4, unread: 4 }], staff: [] } });
  const fixture = await installLearner(page, f);
  await openProfile(page);
  const bell = page.getByTestId('notification-bell');
  await expect(bell).toHaveAttribute('aria-label', 'Thông báo, 6 mới');
  const box = await bell.boundingBox();
  expect(box && box.width >= 44 && box.height >= 44).toBe(true);
  expect(sent(f)).toEqual(['notify_unread']);
  expect(count(f, 'notify_unread')).toBeLessThanOrEqual(2);
  await shot(page, 'learner-profile-bell');
  await bell.click();
  const screen = page.getByTestId('notification-center');
  await expect(screen.getByText('Buổi 4 đổi sang', { exact: false })).toBeVisible();
  await expect(screen.getByText('MỚI', { exact: true }).first()).toBeVisible();
  await expect(screen.getByText('TRƯỚC ĐÓ', { exact: true })).toBeVisible();
  await expect(screen.getByText('Bạn đã được ghi danh Đợt 1')).toBeVisible();
  await expect(screen.getByTestId('notification-folded')).toContainText('Và 4 thay đổi khác');
  await expect(screen.getByText('Đã dời', { exact: true })).toBeVisible();
  await expect(screen).not.toContainText('undefined');
  await expect.poll(() => sent(f)).toEqual(['notify_unread', 'notify_list', 'notify_prefs_get', 'notify_mark_read']);
  expect(count(f, 'notify_mark_read')).toBe(1);
  // Folded rows carry no ids; they are on screen and no older page is left, so this one call may use `all` (review L4 rule).
  expect(f.requests.find(r => r.action === 'notify_mark_read')?.payload).toEqual({ scope: 'learner', all: true });
  expect(f.items.learner.every(i => i.read)).toBe(true);
  // Still shown as new until the screen closes.
  await expect(screen.locator('[data-fresh="true"]')).toHaveCount(3);
  await shot(page, 'learner-list');
  await screen.getByRole('button', { name: /Buổi 4 đổi sang/ }).click();
  await expect(page.getByRole('banner').getByText('Lớp của tôi', { exact: true })).toBeVisible();
  await expect(page.getByText('LỚP CỦA TÔI', { exact: true })).toBeVisible();
  expect(fixture.unexpected).toEqual([]);
});

test('learner (review M1 + L4): only the shown unread ids are marked; back on Cá nhân the bell has no count', async ({ page }) => {
  // 31 items: the first page (30) holds one unread item, the 31st (older, unseen) is unread too and must stay unread.
  const older = Array.from({ length: 29 }, (_, i) => item(10 + i, 'class.enrolled', {}, { read: true }));
  const f = makeNotify({ items: { learner: [item(1, 'class.session_moved', { seq: 4, starts_at_before: at(20 * HOUR), starts_at_after: at(44 * HOUR), duration_minutes: 60 }),
    ...older, item(90, 'class.enrolled', {})], staff: [] } });
  await installLearner(page, f);
  await openProfile(page);
  const bell = page.getByTestId('notification-bell');
  await expect(bell).toHaveAttribute('aria-label', 'Thông báo, 2 mới');
  await bell.click();
  await expect(page.getByTestId('notification-center').getByText('Buổi 4 đổi sang', { exact: false })).toBeVisible();
  await expect.poll(() => count(f, 'notify_mark_read')).toBe(1);
  expect(f.requests.find(r => r.action === 'notify_mark_read')?.payload).toEqual({ scope: 'learner', ids: [f.items.learner[0].id] });
  expect(f.items.learner.find(i => i.id === item(90, 'class.enrolled', {}).id)?.read).toBe(false);
  await page.getByRole('button', { name: 'Quay lại' }).last().click();
  // The page-2 item is still unread, so the bell shows 1, not 2 (it asked again after the mark).
  await expect(bell).toHaveAttribute('aria-label', 'Thông báo, 1 mới');
  // Load the older page: its unread item is marked by id, and the bell clears.
  await bell.click();
  await page.getByRole('button', { name: 'Xem thông báo cũ hơn' }).click();
  await expect.poll(() => count(f, 'notify_mark_read')).toBe(2);
  expect(f.requests.filter(r => r.action === 'notify_mark_read').map(r => r.payload)[1]).toEqual({ scope: 'learner', ids: [item(90, 'class.enrolled', {}).id] });
  await page.getByRole('button', { name: 'Quay lại' }).last().click();
  await expect(bell).toHaveAttribute('aria-label', 'Thông báo');
});

test('learner (review M2 + L6): with the class group unreadable the switch still shows the 0.2 text it records, and no error shows', async ({ page }) => {
  const f = makeNotify({ consent: { granted: false, version: CONSENT_POLICY_VERSIONS.notifications }, consentCurrent: false });
  f.fail.mcy_notify_my_prefs = { code: 'XX000', message: 'boom', sticky: true };
  await installLearner(page, f);
  await openProfile(page);
  await page.getByTestId('notification-bell').click();
  await page.getByTestId('open-reminder-settings').click();
  const row = page.locator('.mcy-toggle-row', { hasText: 'Nhắc lịch lớp' });
  await expect(row).toContainText('Đồng ý thông báo bản mới. Tắt lúc nào cũng được.');
  await expect(page.getByText('Nhắc tập trong ứng dụng')).toHaveCount(0);
  // Review round 2 C: signed in on the web, class reminders exist here, so no "web only" line.
  await expect(page.getByTestId('class-reminders-web-only')).toHaveCount(0);
  await expect(page.getByTestId('class-reminder-prefs')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Chưa tải được nhắc lịch lớp', { exact: false })).toHaveCount(0);
  await row.getByRole('button').click();
  await expect.poll(() => f.consentWrites.length).toBe(1);
  expect(f.consentWrites[0]).toMatchObject({ p_purpose: 'notifications', p_action: 'granted', p_policy_version: 'notifications-review-0.2' });
  await shot(page, 'learner-consent-no-group');
});

test('learner: empty list, and nothing is marked when nothing is new', async ({ page }) => {
  const f = makeNotify();
  await installLearner(page, f);
  await openProfile(page);
  await expect(page.getByTestId('notification-bell')).toHaveAttribute('aria-label', 'Thông báo');
  await page.getByTestId('notification-bell').click();
  await expect(page.getByText('Chưa có thông báo. Đổi giờ, hủy buổi và lịch lớp của bạn sẽ hiện ở đây.')).toBeVisible();
  await shot(page, 'learner-empty');
  expect(notifyCalls(f)).not.toContain('notify_mark_read');
});

test('learner: switch off -> no bell, no list call, no mark; Cá nhân stays the same', async ({ page }) => {
  const f = makeNotify({ inAppEnabled: false, items: { learner: learnerItems(), staff: [] } });
  const fixture = await installLearner(page, f);
  await openProfile(page);
  await expect(page.getByRole('button', { name: /Bảo mật tài khoản/ })).toBeVisible();
  await expect.poll(() => sent(f)).toEqual(['notify_unread']);
  await expect(page.getByTestId('notification-bell')).toHaveCount(0);
  await shot(page, 'learner-off');
  expect(fixture.unexpected).toEqual([]);
});

test('learner: list error shows retry, and the retry loads the list', async ({ page }) => {
  const f = makeNotify({ items: { learner: learnerItems(), staff: [] } });
  await installLearner(page, f);
  await openProfile(page);
  f.fail.mcy_notify_my_list = { code: 'XX000', message: 'boom', sticky: true };
  await page.getByTestId('notification-bell').click();
  await expect(page.getByRole('alert')).toContainText('Chưa tải được thông báo. Kiểm tra kết nối rồi thử lại.');
  expect(notifyCalls(f)).not.toContain('notify_mark_read');
  await shot(page, 'learner-error');
  delete f.fail.mcy_notify_my_list;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText('Buổi 4 đổi sang', { exact: false })).toBeVisible();
});

test('learner: stale 0.1 consent -> reminders-off note, Nhắc tập shows the class group read-only and no prefs write; turning on records 0.2', async ({ page }) => {
  const f = makeNotify({ consent: { granted: true, version: 'notifications-review-0.1' }, consentCurrent: false, items: { learner: learnerItems(), staff: [] } });
  await installLearner(page, f);
  await openProfile(page);
  await page.getByTestId('notification-bell').click();
  const note = page.getByTestId('reminders-off-note');
  await expect(note).toContainText('Nhắc lịch lớp đang tắt. Bạn vẫn nhận tin đổi giờ, hủy buổi và ghi danh.');
  await shot(page, 'learner-reminders-off');
  await note.getByRole('button', { name: 'Đổi trong Nhắc tập' }).click();
  const group = page.getByTestId('class-reminder-prefs');
  await expect(group).toBeVisible();
  // The consent switch shows the class wording and is OFF: a 0.1 grant is not current.
  const consentRow = page.locator('.mcy-toggle-row', { hasText: 'Nhắc lịch lớp' });
  await expect(consentRow.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
  for (const title of ['Nhắc 1 ngày trước', 'Sắp hết hạn quyền học', 'Số buổi PT còn lại']) {
    await expect(group.locator('.mcy-toggle-row', { hasText: title }).getByRole('button')).toBeDisabled();
  }
  await expect(group).toContainText('Đổi giờ, hủy buổi và xác nhận ghi danh luôn hiện trong app, kể cả khi tắt nhắc.');
  await shot(page, 'learner-prefs-stale');
  expect(notifyCalls(f)).not.toContain('notify_prefs_set');
  // Turning the consent on records the 0.2 version, then the switches become writable and save with the revision.
  await consentRow.getByRole('button').click();
  await expect.poll(() => f.consentWrites.length).toBe(1);
  expect(f.consentWrites[0]).toMatchObject({ p_purpose: 'notifications', p_action: 'granted', p_policy_version: CONSENT_POLICY_VERSIONS.notifications });
  expect(CONSENT_POLICY_VERSIONS.notifications).toBe('notifications-review-0.2');
  const reminder = group.locator('.mcy-toggle-row', { hasText: 'Nhắc 1 ngày trước' }).getByRole('button');
  await expect(reminder).toBeEnabled();
  await reminder.click();
  await expect.poll(() => f.prefs.revision).toBe(1);
  expect(f.requests.find(r => r.action === 'notify_prefs_set')?.payload).toEqual({ reminder_day: false, access_ending: true, pt_left: true, expected_revision: 0 });
  await expect(reminder).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'learner-prefs-current');
});

test('learner: revoked consent keeps the class switches read-only; a stale prefs revision reloads instead of overwriting', async ({ page }) => {
  const f = makeNotify({ consent: { granted: false, version: CONSENT_POLICY_VERSIONS.notifications }, consentCurrent: false });
  await installLearner(page, f);
  await openProfile(page);
  await page.getByTestId('notification-bell').click();
  await page.getByTestId('reminders-off-note').getByRole('button', { name: 'Đổi trong Nhắc tập' }).click();
  const group = page.getByTestId('class-reminder-prefs');
  await expect(group.locator('.mcy-toggle-row', { hasText: 'Số buổi PT còn lại' }).getByRole('button')).toBeDisabled();
  expect(notifyCalls(f)).not.toContain('notify_prefs_set');
  // Grant, then another device changes the prefs first: the save gets PT409 and the panel reloads the newer revision.
  await page.locator('.mcy-toggle-row', { hasText: 'Nhắc lịch lớp' }).getByRole('button').click();
  const pt = group.locator('.mcy-toggle-row', { hasText: 'Số buổi PT còn lại' }).getByRole('button');
  await expect(pt).toBeEnabled();
  f.prefs = { ...f.prefs, revision: 5 };
  await pt.click();
  await expect(group.getByRole('alert')).toContainText('Lựa chọn vừa được đổi ở nơi khác.');
  await expect.poll(() => f.prefs.pt_left).toBe(true);
  // Revoking again: switches go back to read-only.
  await page.locator('.mcy-toggle-row', { hasText: 'Nhắc lịch lớp' }).getByRole('button').click();
  await expect.poll(() => f.consentWrites.map(w => w.p_action)).toEqual(['granted', 'revoked']);
  await expect(pt).toBeDisabled();
});

test('teacher: sidebar count, link-missing banner, items, mark read, off state', async ({ page }) => {
  const f = makeNotify({ items: { learner: [], staff: [
    item(1, 'teach.tomorrow', { seq: 3, starts_at: at(22 * HOUR), duration_minutes: 60 }, { has_link: false }),
    item(2, 'teach.changed_by_owner', { change: 'moved', seq: 6, starts_at_before: at(30 * HOUR), starts_at_after: at(60 * HOUR) }),
    item(3, 'teach.learner_joined', {}, { learner_name: 'Học viên mẫu 4', enrolled_count: 4 }),
    item(40, 'teach.tomorrow', { seq: 2, starts_at: at(-20 * HOUR), duration_minutes: 60 }, { has_link: true, read: true }),
  ] } });
  await installTeacherNotify(page, f);
  await page.goto('/?workspace=teacher');
  const nav = page.getByRole('navigation', { name: 'Chức năng giáo viên' });
  await expect(nav.getByRole('button', { name: /Thông báo/ })).toContainText('3');
  await expect(nav.getByRole('button', { name: 'Thông báo 3 mới' })).toBeVisible();
  await nav.getByRole('button', { name: /Thông báo/ }).click();
  const panel = page.getByTestId('staff-notifications-teacher');
  await expect(panel.getByTestId('staff-notify-warning')).toContainText('chưa có link phòng học');
  await expect(panel.getByRole('button', { name: 'Thêm link' })).toBeVisible();
  await expect(panel).toContainText('Owner đã dời Buổi 6 sang');
  await expect(panel).toContainText('Học viên mẫu 4 · nay 4 người');
  await expect(panel).toContainText('Sẵn sàng');
  await expect(panel).not.toContainText('@');
  await expect.poll(() => notifyCalls(f)).toContain('notify_mark_read');
  // Review L4: exactly the three unread items on screen, by id. Review M1: the sidebar count asks again and clears.
  expect(f.requests.find(r => r.action === 'notify_mark_read')).toEqual({ action: 'notify_mark_read', ids: [1, 2, 3].map(n => item(n, 'teach.tomorrow', {}).id) });
  await expect(nav.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
  await expect(page.getByTestId('staff-notify-count')).toHaveCount(0);
  await shot(page, 'teacher-list');
  await panel.getByRole('button', { name: 'Thêm link' }).click();
  await expect(page.getByRole('region', { name: 'Đợt học của tôi' })).toBeVisible();

  f.inAppEnabled = false;
  await nav.getByRole('button', { name: /Thông báo/ }).click();
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel).toContainText('Owner đang tắt thông báo lớp. Lịch vẫn xem ở Đợt học của tôi.');
  await shot(page, 'teacher-off');
});

test('teacher: empty list copy', async ({ page }) => {
  const f = makeNotify();
  await installTeacherNotify(page, f);
  await page.goto('/?workspace=teacher');
  await page.getByRole('navigation', { name: 'Chức năng giáo viên' }).getByRole('button', { name: /Thông báo/ }).click();
  await expect(page.getByTestId('staff-notifications-teacher')).toContainText('Chưa có thông báo. Lịch buổi và việc cần làm của đợt sẽ hiện ở đây.');
});

test('teacher (review L8): an account the server refuses as staff never reads "Owner đang tắt…"', async ({ page }) => {
  const f = makeNotify({ items: { learner: [], staff: [item(1, 'teach.tomorrow', { seq: 3, starts_at: at(22 * HOUR), duration_minutes: 60 }, { has_link: true })] } });
  await installTeacherNotify(page, f);
  f.fail.mcy_notify_my_list = { code: '42501', message: 'staff_required', sticky: true };
  f.fail.mcy_notify_my_unread = { code: '42501', message: 'staff_required', sticky: true };
  await page.goto('/?workspace=teacher');
  const nav = page.getByRole('navigation', { name: 'Chức năng giáo viên' });
  await nav.getByRole('button', { name: 'Thông báo', exact: true }).click();
  const panel = page.getByTestId('staff-notifications-teacher');
  await expect(panel).toContainText('Tài khoản này chưa có quyền xem thông báo lớp.');
  await expect(panel).not.toContainText('Owner đang tắt');
  await expect(page.getByTestId('staff-notify-count')).toHaveCount(0);
  expect(notifyCalls(f)).not.toContain('notify_mark_read');
});

test('teacher (review round 2 Medium + A): more than 30 items: older pages load and mark by id; folded rows clear on the next opening; the count reaches 0', async ({ page }) => {
  // Page 1 = item 1 (unread) + 29 read fillers, page 2 = the oldest item (unread); 2 unread folded rows. Count 1 + 1 + 2 = 4.
  const filler = Array.from({ length: 29 }, (_, i) => item(100 + i, 'teach.learner_joined', {}, { learner_name: 'Học viên mẫu', enrolled_count: 2, read: true }));
  const first = item(1, 'teach.changed_by_owner', { change: 'moved', seq: 6, starts_at_before: at(30 * HOUR), starts_at_after: at(60 * HOUR) });
  const last = item(200, 'teach.learner_joined', {}, { learner_name: 'Học viên mẫu 9', enrolled_count: 9 });
  const f = makeNotify({ items: { learner: [], staff: [first, ...filler, last] }, folded: { learner: [], staff: [{ day: '2027-01-19', count: 5, unread: 2 }] } });
  await installTeacherNotify(page, f);
  await page.goto('/?workspace=teacher');
  const nav = page.getByRole('navigation', { name: 'Chức năng giáo viên' });
  await expect(nav.getByRole('button', { name: 'Thông báo 4 mới' })).toBeVisible();
  await nav.getByRole('button', { name: /Thông báo/ }).click();
  const panel = page.getByTestId('staff-notifications-teacher');
  await expect(panel).toContainText('Owner đã dời Buổi 6 sang');
  const marks = () => f.requests.filter(r => r.action === 'notify_mark_read').map(r => ({ ...r }));
  await expect.poll(() => marks().length).toBe(1);
  // An unread item is on the unseen page: ids only, never `all` (which would also clear the folded rows).
  expect(marks()[0]).toEqual({ action: 'notify_mark_read', ids: [first.id] });
  await expect(nav.getByRole('button', { name: 'Thông báo 3 mới' })).toBeVisible();
  await panel.getByTestId('staff-notify-more').click();
  await expect(panel).toContainText('Học viên mẫu 9');
  await expect.poll(() => marks().length).toBe(2);
  // The older page sends ids only (review round 2 A); the folded rows wait for the next opening.
  expect(marks()[1]).toEqual({ action: 'notify_mark_read', ids: [last.id] });
  await expect(nav.getByRole('button', { name: 'Thông báo 2 mới' })).toBeVisible();
  await expect(panel.getByTestId('staff-notify-more')).toHaveCount(0);
  // Next opening: its first answer holds every unread item (none), so `all` clears the folded rows.
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect.poll(() => marks().length).toBe(3);
  expect(marks()[2]).toEqual({ action: 'notify_mark_read', all: true });
  await expect(nav.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
  await expect(page.getByTestId('staff-notify-count')).toHaveCount(0);
  expect(f.items.staff.every(i => i.read)).toBe(true);
  await shot(page, 'teacher-older-page');
});

test('teacher (review round 3, L-R3-1): "Tải lại" waits for an older page; an older page that answers after the list is gone is neither shown nor marked', async ({ page }) => {
  const filler = Array.from({ length: 29 }, (_, i) => item(100 + i, 'teach.learner_joined', {}, { learner_name: 'Học viên mẫu', enrolled_count: 2, read: true }));
  const first = item(1, 'teach.changed_by_owner', { change: 'moved', seq: 6, starts_at_before: at(30 * HOUR), starts_at_after: at(60 * HOUR) });
  const last = item(200, 'teach.learner_joined', {}, { learner_name: 'Học viên mẫu 9', enrolled_count: 9 });
  const f = makeNotify({ items: { learner: [], staff: [first, ...filler, last] } });
  await installTeacherNotify(page, f);
  // Older-page reads are held until released, then answered by the fake as usual.
  const held: (() => Promise<void>)[] = [];
  await page.route('**/functions/v1/owner-control-plane', async route => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null;
    if (body && body.action === 'notify_list' && body.beforeId) { await new Promise<void>(resolve => held.push(async () => { await route.fallback(); resolve(); })); return; }
    await route.fallback();
  });
  await page.goto('/?workspace=teacher');
  const nav = page.getByRole('navigation', { name: 'Chức năng giáo viên' });
  await nav.getByRole('button', { name: /Thông báo/ }).click();
  const panel = page.getByTestId('staff-notifications-teacher');
  const marks = () => f.requests.filter(r => r.action === 'notify_mark_read');
  await expect.poll(() => marks().length).toBe(1);
  await panel.getByTestId('staff-notify-more').click();
  await expect.poll(() => held.length).toBe(1);
  await expect(panel.getByRole('button', { name: 'Tải lại' })).toBeDisabled();
  // Leave the section while the older page is still on its way: the panel closes, the late answer must not mark item 200.
  await nav.getByRole('button', { name: 'Đợt học của tôi' }).click();
  await expect(page.getByTestId('staff-notifications-teacher')).toHaveCount(0);
  await held[0]();
  await page.waitForTimeout(500);
  expect(marks().length).toBe(1);
  expect(f.items.staff.find(i => i.id === last.id)?.read).toBe(false);
  // Opening again: a new list, and its older page marks item 200 once it is on screen.
  await nav.getByRole('button', { name: /Thông báo/ }).click();
  await page.getByTestId('staff-notify-more').click();
  await expect.poll(() => held.length).toBe(2);
  await held[1]();
  await expect(page.getByTestId('staff-notifications-teacher')).toContainText('Học viên mẫu 9');
  await expect.poll(() => marks().length).toBe(2);
  expect(marks()[1]).toEqual({ action: 'notify_mark_read', ids: [last.id] });
  await expect(page.getByTestId('staff-notifications-teacher').getByRole('button', { name: 'Tải lại' })).toBeEnabled();
});

test('learner (review round 3 nit): the "web only" line shows where class reminders do not run, and not on the web', async ({ page }) => {
  const f = makeNotify();
  await installLearner(page, f);
  await openProfile(page);
  await page.getByTestId('notification-bell').click();
  await page.getByTestId('open-reminder-settings').click();
  await expect(page.locator('.mcy-toggle-row', { hasText: 'Nhắc lịch lớp' })).toBeVisible();
  await expect(page.getByTestId('class-reminders-web-only')).toHaveCount(0);
  await page.getByRole('button', { name: 'Quay lại' }).last().click();
  // Capacitor reads the platform at call time: an Android bridge makes this page count as the Android app from here on.
  await page.evaluate(() => { (window as unknown as { androidBridge: unknown }).androidBridge = { postMessage() {} }; });
  await page.getByTestId('open-reminder-settings').click();
  await expect(page.getByTestId('class-reminders-web-only')).toHaveText('Nhắc lịch lớp hiện trong ứng dụng web khi bạn có lớp trực tuyến.');
  await expect(page.getByTestId('class-reminder-prefs')).toHaveCount(0);
});

test('teacher (review L8): an account the workspace denies has no "Thông báo" item and no notification read', async ({ page }) => {
  const f = makeNotify({ items: { learner: [], staff: [item(1, 'teach.tomorrow', { seq: 3, starts_at: at(22 * HOUR), duration_minutes: 60 }, { has_link: true })] } });
  await installTeacherNotify(page, f);
  await page.route('**/functions/v1/teacher-control-plane', route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'workspace_access_required' }) }));
  await page.goto('/?workspace=teacher');
  await expect(page.getByText('Chưa có lời mời giáo viên.').first()).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Chức năng giáo viên' });
  await expect(nav.getByRole('button', { name: 'Đợt học của tôi' })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Thông báo/ })).toHaveCount(0);
  await expect(page.getByTestId('staff-notifications-teacher')).toHaveCount(0);
  expect(notifyCalls(f)).not.toContain('notify_mark_read');
  expect(notifyCalls(f)).not.toContain('notify_list');
});

async function openOwnerLiveTab(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Lớp trực tuyến', exact: true }).click();
  await page.getByTestId('notify-settings-panel').waitFor({ timeout: 30_000 });
}

test('Owner: switch on with revision, limit guard, conflict asks to reload; Owner list shows link_missing', async ({ page }) => {
  const f: FakeNotify = makeNotify({ inAppEnabled: false, items: { learner: [], staff: [item(1, 'owner.link_missing', { seq: 3, starts_at: at(2 * HOUR) }, { has_link: false })] } });
  await installOwnerNotify(page, f);
  await openOwnerLiveTab(page);
  const panel = page.getByTestId('notify-settings-panel');
  const toggle = panel.getByRole('button', { name: /Thông báo trong app/ });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.getByLabel(/Mục mới trong app/)).toHaveValue('10');
  await expect(panel.getByRole('button', { name: 'Lưu quy tắc' })).toBeDisabled();
  await expect(page.getByTestId('staff-notifications-owner')).toHaveCount(0);
  await shot(page, 'owner-off');

  await panel.getByLabel(/Mục mới trong app/).fill('51');
  await toggle.click();
  await panel.getByRole('button', { name: 'Lưu quy tắc' }).click();
  await expect(panel.getByRole('alert')).toContainText('Hạn mức phải từ 1 tới 50.');
  expect(notifyCalls(f)).not.toContain('notify_settings_set');

  await panel.getByLabel(/Mục mới trong app/).fill('12');
  await panel.getByRole('button', { name: 'Lưu quy tắc' }).click();
  await expect(panel.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  const saved = f.requests.filter(r => r.action === 'notify_settings_set');
  expect(saved).toEqual([{ action: 'notify_settings_set', inAppEnabled: true, consentVersion: 'notifications-review-0.2', inAppDailyPerUser: 12, expectedRevision: 2 }]);
  expect(f.inAppEnabled).toBe(true);
  const ownerList = page.getByTestId('staff-notifications-owner');
  await expect(ownerList).toContainText('chưa có link');
  await shot(page, 'owner-on');

  // Someone else saves first: PT409 -> reload copy, no overwrite.
  f.revision = 9;
  await toggle.click();
  await panel.getByRole('button', { name: 'Lưu quy tắc' }).click();
  await expect(panel.getByRole('alert')).toContainText('Quy tắc vừa được sửa ở nơi khác. Tải lại để xem bản mới nhất.');
  expect(f.inAppEnabled).toBe(true);
  await shot(page, 'owner-conflict');
});
