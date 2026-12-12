import { expect, test, type Page } from '@playwright/test';
import { CONTENT_COPY as C, OWNER_COPY as O, TEACHER_COPY } from '../src/staff/teacherDeletionStaff';
import { at, COHORT, installOwnerDeletion, makeDeletion, REQ, REQ2, request, teacherId, type FakeContent, type FakeDeletion, type FakeItem } from './support/teacherDeletionFake';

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
  // Step 2 now reads the list (LC3d): its header counts come from the list summary.
  await expect(panel).toContainText(C.header(0, 12, 8));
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

// ---- LC3d step 2 "Nội dung của giảng viên" (board LC3d-Owner-noi-dung-giang-vien, approved 12/12/2026) ----
const TD = '3c000000-0000-4000-8000-0000000000d1';
const TF = '3c000000-0000-4000-8000-0000000000f1';
const TSELF = '3c000000-0000-4000-8000-0000000000e1';
const item = (kind: FakeItem['kind'], title: string, over: Partial<FakeItem> = {}): FakeItem =>
  ({ kind, title, visible: true, seq: 1, decision: 'approved', shownSeq: 1, owner: 'self', ...over });
function catalog(): FakeContent {
  return { items: {
    'khoa-lung': item('course_group', 'Lưng nhẹ buổi tối', { seq: 4, shownSeq: 4, lessons: ['vid-tho', 'vid-vai', 'vid-hong', 'vid-goi', 'vid-mcy'] }),
    'khoa-ngu': item('course_group', 'Ngủ ngon', { visible: false, shownSeq: null, lessons: ['vid-tho', 'vid-nam'] }),
    'vid-tho': item('video_lesson', 'Thở hộp'),
    'vid-vai': item('video_lesson', 'Thả lỏng vai', { seq: 5, shownSeq: 4, decision: 'pending' }),
    'vid-hong': item('video_lesson', 'Mở hông nhẹ', { visible: false, shownSeq: null }),
    'vid-goi': item('video_lesson', 'Gối và lưng dưới'),
    'vid-mcy': item('video_lesson', 'Bài của MCY', { owner: 'mcy' }),
    'vid-nam': item('video_lesson', 'Nằm thư giãn', { visible: false, shownSeq: null }),
    'vid-le': item('video_lesson', 'Bài lẻ buổi sáng'),
    'doc-tho': item('reading_unit', 'Ghi chú về hơi thở', { visible: false, shownSeq: null }),
    'vid-cu': item('video_lesson', 'Bài đã chuyển trước', { owner: 'mcy', movedAt: at(-DAY) }),
  } };
}
const roster = [
  { user_id: TD, label: 'Giảng viên D', email_masked: 'd***@thu.vn', verified: true, profile_active: true, role_active: true, since: at(-90 * DAY), lessons: 6, courses: 1, waiting: 0 },
  { user_id: TF, label: 'Giảng viên F', email_masked: 'f***@thu.vn', verified: true, profile_active: false, role_active: false, since: at(-90 * DAY), lessons: 2, courses: 0, waiting: 0 },
  { user_id: TSELF, label: 'Cô Lan Thử', email_masked: 'l***@thu.vn', verified: true, profile_active: true, role_active: true, since: at(-90 * DAY), lessons: 9, courses: 2, waiting: 0 },
];
function contentFake(over: Partial<FakeDeletion> = {}) {
  return makeDeletion({ requests: [request()], ...noBlockers, content: catalog(), roster, ...over });
}
async function openStep2(page: Page, f: FakeDeletion) {
  await installOwnerDeletion(page, f);
  const panel = await openQueue(page);
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  return panel;
}
// L10: a plain list of buttons and checkboxes (no ARIA tree without its arrow-key model).
const tree = (page: Page) => page.getByRole('list', { name: C.tree('Cô Lan Thử') });
const contentCalls = (f: FakeDeletion) => f.calls.filter(c => c.name === 'mcy_owner_teacher_deletion_content');

test('LC3d list: header and filters from the summary, course tree, lesson sub-lines, moved section; no id or email', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  // 2 courses, 6 own lessons + 1 reading unit; visible: khoa-lung, tho, vai, goi, le = 5
  await expect(panel).toContainText(C.header(2, 7, 5));
  const filters = panel.getByRole('group', { name: C.filters });
  await expect(filters.getByRole('button', { name: C.all(9) })).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.getByRole('button', { name: C.visible(5) })).toBeVisible();
  await expect(filters.getByRole('button', { name: C.hidden(4) })).toBeVisible();
  await expect(filters.getByRole('button', { name: C.moved(1) })).toBeVisible();
  const t = tree(page);
  await expect(t).toContainText('Khóa · Lưng nhẹ buổi tối');
  await expect(t).toContainText('5 bài · phiên bản 4 · đã duyệt');
  await expect(t).toContainText(C.pendingOver(5, 4));
  await expect(t).toContainText(C.moreInCourse(1));
  await expect(t).toContainText(C.otherLessons(1));
  await expect(t).toContainText('Bài video lẻ · Bài lẻ buổi sáng');
  await expect(t).toContainText(`${C.loose} · phiên bản 1 · đã duyệt`);
  await expect(t).toContainText('Bài đọc · Ghi chú về hơi thở');
  await expect(panel).toContainText(C.remaining(5));
  await expect(page.locator('body')).not.toContainText('khoa-lung');
  // The existing roster card further down shows masked emails; the deletion panel shows none.
  await expect(panel).not.toContainText('***');
  await expect(page.locator('body')).not.toContainText(REQ);
  // The list is read only when a request is opened (not when the queue opens), in pages of 50
  // (twice in development: React StrictMode mounts the screen twice).
  expect(contentCalls(f).every(c => c.args.p_cursor === null && c.args.p_limit === 50)).toBe(true);
  await page.screenshot({ path: 'test-results/lc3d-owner-1-list.png', fullPage: true });

  await t.getByRole('button', { name: C.showMore }).click();
  await expect(t).toContainText('Gối và lưng dưới');
  await t.getByRole('button', { name: C.collapse }).first().click();
  await expect(t).not.toContainText('Thả lỏng vai');
  await t.getByRole('button', { name: C.expand }).click();
  await expect(t).toContainText('Thả lỏng vai');

  await filters.getByRole('button', { name: C.hidden(4) }).click();
  await expect(t).toContainText('Mở hông nhẹ');
  await expect(t).not.toContainText('Bài lẻ buổi sáng');
  await filters.getByRole('button', { name: C.moved(1) }).click();
  await expect(panel).toContainText('Bài đã chuyển trước');
  await expect(panel).toContainText(C.movedName.trim().slice(2));
  await page.screenshot({ path: 'test-results/lc3d-owner-2-moved.png', fullPage: true });
});

test('LC3d select a course: its lessons come along, one can be cleared; a lesson in two courses is sent once; move to MCY', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  const t = tree(page);
  await t.getByRole('checkbox', { name: C.pickCourse('Lưng nhẹ buổi tối', 4) }).click();
  await t.getByRole('checkbox', { name: C.pickCourse('Ngủ ngon', 2) }).click();
  await expect(t.getByRole('checkbox', { name: C.pickLesson('Thở hộp') }).first()).toHaveAttribute('aria-checked', 'true');
  await t.getByRole('checkbox', { name: C.pickLesson('Mở hông nhẹ') }).click();
  await expect(t.getByRole('checkbox', { name: C.pickCourse('Lưng nhẹ buổi tối', 4) })).toHaveAttribute('aria-checked', 'mixed');
  const bar = panel.getByRole('region', { name: C.bar });
  // khoa-lung + tho, vai, goi; khoa-ngu + nam (tho already counted) = 2 courses, 4 lessons in course, 6 items
  await expect(bar).toContainText(C.picked(2, 4, 0, 6));
  await page.screenshot({ path: 'test-results/lc3d-owner-3-selected.png', fullPage: true });
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  const dialog = page.getByRole('dialog', { name: C.mcyTitle(6) });
  await expect(dialog).toContainText('Khóa "Lưng nhẹ buổi tối" và 3 bài: Thở hộp, Thả lỏng vai, Gối và lưng dưới.');
  await expect(dialog).toContainText(C.mcyName2('Cô Lan Thử'));
  await expect(dialog.getByRole('button', { name: C.cancel })).toBeFocused();
  await page.screenshot({ path: 'test-results/lc3d-owner-4-mcy-dialog.png', fullPage: true });
  await dialog.getByRole('button', { name: C.mcyGo(6) }).click();
  await expect(panel.getByText(C.done(6, 0))).toBeVisible();
  const sent = f.calls.filter(c => c.name === 'mcy_content_transfer_owner');
  expect(sent).toHaveLength(1);
  expect(sent[0].args.p_to_teacher_id).toBeNull();
  expect([...sent[0].args.p_item_ids].sort()).toEqual(['khoa-lung', 'khoa-ngu', 'vid-goi', 'vid-nam', 'vid-tho', 'vid-vai']);
  // Reloaded from the start: moved items left the list and the selection.
  await expect(panel).toContainText(C.header(0, 3, 1));
  await expect(panel.getByRole('region', { name: C.bar })).not.toContainText('Đã chọn');
  await page.screenshot({ path: 'test-results/lc3d-owner-5-moved-mcy.png', fullPage: true });
});

test('LC3d move to another teacher: stopped teachers disabled, the leaving teacher not offered; reading units go to MCY only', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  const t = tree(page);
  const bar = panel.getByRole('region', { name: C.bar });
  await t.getByRole('checkbox', { name: C.pickReading('Ghi chú về hơi thở') }).click();
  await expect(bar.getByRole('button', { name: C.toTeacherButton })).toHaveAttribute('aria-disabled', 'true');
  await expect(bar).toContainText(C.readingOnlyMcy);
  await bar.getByRole('button', { name: C.toTeacherButton }).click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3d-owner-6-reading-only-mcy.png', fullPage: true });
  await t.getByRole('checkbox', { name: C.pickReading('Ghi chú về hơi thở') }).click();

  await t.getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  await bar.getByRole('button', { name: C.toTeacherButton }).click();
  const dialog = page.getByRole('dialog', { name: C.teacherTitle(1) });
  const group = dialog.getByRole('radiogroup', { name: C.teacherGroup });
  await expect(group.getByRole('radio')).toHaveCount(2);
  await expect(group).toContainText(C.teacherActive('Giảng viên D', 6));
  await expect(group).toContainText(C.teacherStopped('Giảng viên F'));
  await expect(group).not.toContainText('Cô Lan Thử');
  await expect(group.getByRole('radio').nth(1)).toBeDisabled();
  await expect(dialog).not.toContainText('***');
  await expect(dialog.getByRole('button', { name: C.teacherPick })).toHaveAttribute('aria-disabled', 'true');
  await group.getByRole('radio').first().check();
  // L6/L7: no account id and no item id anywhere in the page's HTML (radio values and group ids are positions).
  const html = await page.content();
  for (const id of [TD, TF, TSELF, 'khoa-lung', 'vid-le']) expect(html).not.toContain(id);
  await expect(group.getByRole('radio').first()).toHaveAttribute('value', '0');
  await page.screenshot({ path: 'test-results/lc3d-owner-7-teacher-dialog.png', fullPage: true });
  await dialog.getByRole('button', { name: C.teacherGo('Giảng viên D') }).click();
  await expect(panel.getByText(C.doneTeacher(1, 0, 'Giảng viên D'))).toBeVisible();
  const sent = f.calls.filter(c => c.name === 'mcy_content_transfer_owner');
  expect(sent.map(c => [c.args.p_item_ids, c.args.p_to_teacher_id])).toEqual([[['vid-le'], TD]]);

  // A reading unit can go to MCY (Q5).
  await t.getByRole('checkbox', { name: C.pickReading('Ghi chú về hơi thở') }).click();
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByText(C.done(1, 0))).toBeVisible();
  expect(f.content!.items['doc-tho'].owner).toBe('mcy');
});

// Plan 2026-12-12-lc3d-leaver-id-and-republish: the list sends the leaving teacher's id (C), the move names the learner-view delay (B).
const TG = '3c000000-0000-4000-8000-0000000000e2';
test('LC3d leaver by id: a namesake of the leaving teacher stays choosable, the leaver is left out; no id in the page; late learner view named', async ({ page }) => {
  const twin = { ...roster[2], user_id: TG, lessons: 3, email_masked: 'm***@thu.vn' };
  const f = contentFake({ roster: [...roster, twin], leaverId: TSELF, transferSnapshot: false });
  const panel = await openStep2(page, f);
  const t = tree(page);
  const bar = panel.getByRole('region', { name: C.bar });
  await t.getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  await bar.getByRole('button', { name: C.toTeacherButton }).click();
  const dialog = page.getByRole('dialog', { name: C.teacherTitle(1) });
  const group = dialog.getByRole('radiogroup', { name: C.teacherGroup });
  // D, the namesake (3 lessons), F stopped: the leaver (9 lessons) is gone by id, the namesake is not hidden by its name.
  await expect(group.getByRole('radio')).toHaveCount(3);
  await expect(group).toContainText(C.teacherActive('Cô Lan Thử', 3));
  await expect(group).not.toContainText(C.teacherActive('Cô Lan Thử', 9));
  await expect(group).not.toContainText('(2)');
  const html = await page.content();
  for (const id of [TD, TF, TSELF, TG, REQ]) expect(html).not.toContain(id);
  await page.screenshot({ path: 'test-results/lc3d-owner-leaver-by-id.png', fullPage: true });
  await group.getByRole('radio', { name: new RegExp('Cô Lan Thử') }).check();
  await dialog.getByRole('button', { name: C.teacherGo('Cô Lan Thử') }).click();
  await expect(panel.getByText(`${C.doneTeacher(1, 0, 'Cô Lan Thử')} ${C.snapshotLate}`)).toBeVisible();
  expect(f.calls.filter(c => c.name === 'mcy_content_transfer_owner').map(c => [c.args.p_item_ids, c.args.p_to_teacher_id])).toEqual([[['vid-le'], TG]]);
  await page.screenshot({ path: 'test-results/lc3d-owner-move-late-view.png', fullPage: true });
  // A rebuilt view adds nothing to the result line.
  f.transferSnapshot = true;
  await t.getByRole('checkbox', { name: C.pickReading('Ghi chú về hơi thở') }).click();
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByText(C.done(1, 0), { exact: true })).toBeVisible();
});

test('LC3d hide: confirm, one call per visible item with deferSnapshot, one rebuild; already hidden ones are not sent', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  const t = tree(page);
  const bar = panel.getByRole('region', { name: C.bar });
  await t.getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  await t.getByRole('checkbox', { name: C.pickReading('Ghi chú về hơi thở') }).click();
  await bar.getByRole('button', { name: C.hide, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: C.hideTitle(1) });
  await expect(dialog).toContainText(C.hideAlready(1));
  await dialog.getByRole('button', { name: C.hideGo(1) }).click();
  await expect(panel.getByText(C.hideDone(1))).toBeVisible();
  expect(f.plane.filter(p => p.action !== 'teacher_roster').map(p => [p.action, p.itemId, p.visible, p.deferSnapshot]))
    .toEqual([['set_visibility', 'vid-le', false, true], ['sync_content_snapshot', undefined, undefined, undefined]]);
  await expect(panel).toContainText(C.header(2, 7, 4));
  await expect(panel).toContainText(C.remaining(4));
});

test('LC3d paging: every page is read for the filter; 20 rows a page with "Xem thêm"; a moved cursor restarts from the top', async ({ page }) => {
  const items: Record<string, FakeItem> = {};
  for (let i = 1; i <= 60; i++) items[`vid-${String(i).padStart(2, '0')}`] = item('video_lesson', `Bài ${String(i).padStart(2, '0')}`, { visible: i !== 58 });
  const f = contentFake({ content: { items } });
  const panel = await openStep2(page, f);
  await expect(panel).toContainText(C.header(0, 60, 59));
  expect(contentCalls(f).map(c => c.args.p_cursor)).toContain('vid-50');
  await expect(panel).toContainText(C.footer(20, 60));
  await expect(panel).toContainText('trang 1/3');
  await expect(tree(page)).not.toContainText('Bài 58');
  await panel.getByRole('button', { name: C.more(20) }).click();
  await expect(panel).toContainText(C.footer(40, 60));
  await panel.getByRole('group', { name: C.filters }).getByRole('button', { name: C.hidden(1) }).click();
  await expect(tree(page)).toContainText('Bài 58');
  await expect(panel).toContainText(C.footer(1, 1));
  await page.screenshot({ path: 'test-results/lc3d-owner-8-paging-filter.png', fullPage: true });

  // Stale cursor: the reload after a hide finds page 2 changed and restarts once from the top (R3 c).
  await panel.getByRole('group', { name: C.filters }).getByRole('button', { name: C.all(60) }).click();
  await tree(page).getByRole('checkbox', { name: C.pickLesson('Bài 01') }).click();
  await panel.getByRole('region', { name: C.bar }).getByRole('button', { name: C.hide, exact: true }).click();
  const before = contentCalls(f).length;
  f.content!.changeOnce = true;
  await page.getByRole('dialog').getByRole('button', { name: C.hideGo(1) }).click();
  await expect(panel.getByText(C.hideDone(1))).toBeVisible();
  await expect(panel).toContainText(C.header(0, 60, 58));
  expect(contentCalls(f).slice(before).map(c => c.args.p_cursor)).toEqual([null, 'vid-50', null, 'vid-50']);
  await expect(panel.getByRole('alert')).toHaveCount(0);
});

test('LC3d over 100 chosen (a 100-lesson course): move and hide blocked with their texts before anything is sent', async ({ page }) => {
  const items: Record<string, FakeItem> = {};
  const lessons: string[] = [];
  for (let i = 1; i <= 100; i++) { const id = `vid-${String(i).padStart(3, '0')}`; items[id] = item('video_lesson', `Bài ${i}`); lessons.push(id); }
  items['khoa-to'] = item('course_group', 'Khóa lớn', { lessons });
  const f = contentFake({ content: { items } });
  const panel = await openStep2(page, f);
  await tree(page).getByRole('checkbox', { name: C.pickCourse('Khóa lớn', 100) }).click();
  const bar = panel.getByRole('region', { name: C.bar });
  await expect(bar.getByRole('alert').filter({ hasText: C.tooMany(101) })).toBeVisible();
  await expect(bar.getByRole('button', { name: C.toMcyButton })).toHaveAttribute('aria-disabled', 'true');
  await bar.getByRole('button', { name: C.toMcyButton }).click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(f.calls.filter(c => c.name === 'mcy_content_transfer_owner')).toHaveLength(0);
  // L9: "Ẩn" has the same cap of 100 per action (all 101 are visible here).
  await expect(bar.getByRole('alert').filter({ hasText: C.hideTooMany(101) })).toBeVisible();
  await expect(bar.getByRole('button', { name: C.hide, exact: true })).toHaveAttribute('aria-disabled', 'true');
  await bar.getByRole('button', { name: C.hide, exact: true }).click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(f.plane.filter(p => p.action === 'set_visibility')).toHaveLength(0);
  // Clearing one lesson brings both under the cap.
  await tree(page).getByRole('checkbox', { name: C.pickLesson('Bài 1'), exact: true }).click();
  await expect(bar.getByRole('alert')).toHaveCount(0);
  await expect(bar.getByRole('button', { name: C.hide, exact: true })).toHaveAttribute('aria-disabled', 'false');
});

test('LC3d busy and quota: nothing changes, the selection stays, "Thử chuyển lại" reopens the confirm', async ({ page }) => {
  const f = contentFake({ fail: { mcy_content_transfer_owner: { code: 'XX000', message: 'boom' } } });
  const panel = await openStep2(page, f);
  await tree(page).getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  const bar = panel.getByRole('region', { name: C.bar });
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByRole('alert')).toContainText(C.busy);
  await expect(bar).toContainText(C.picked(0, 0, 1, 1));
  expect(f.content!.items['vid-le'].owner).toBe('self');
  await page.screenshot({ path: 'test-results/lc3d-owner-9-busy.png', fullPage: true });
  f.fail = { mcy_content_transfer_owner: { code: 'PT429', message: 'deletion_limit_reached' } };
  await panel.getByRole('button', { name: C.retryMove }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByRole('alert')).toContainText(C.limit);
  expect(f.calls.filter(c => c.name === 'mcy_content_transfer_owner')).toHaveLength(2);
});

test('LC3d a changed item reloads the list; a teacher who just stopped is named', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  await tree(page).getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  delete f.content!.items['vid-le'];
  const bar = panel.getByRole('region', { name: C.bar });
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByText(C.changed)).toBeVisible();
  await expect(tree(page)).not.toContainText('Bài lẻ buổi sáng');

  await tree(page).getByRole('checkbox', { name: C.pickLesson('Thở hộp') }).first().click();
  await bar.getByRole('button', { name: C.toTeacherButton }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio').first().check();
  f.roster![0].role_active = false;
  await dialog.getByRole('button', { name: C.teacherGo('Giảng viên D') }).click();
  await expect(panel.getByRole('alert')).toContainText(C.teacherGone('Giảng viên D'));
});

test('LC3d preview: learner card with the teacher byline, the MCY name after a move, video only on click', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  await tree(page).getByRole('button', { name: `${C.preview} Bài lẻ buổi sáng` }).click();
  await expect(panel.getByRole('heading', { name: C.previewTitle('Bài lẻ buổi sáng') })).toBeFocused();
  await expect(panel).toContainText(C.learnerSees);
  await expect(panel).toContainText('Cô Lan Thử');
  await expect(panel).toContainText(C.afterMove);
  await expect(panel).toContainText(C.mcyName);
  await expect(panel.locator('iframe')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3d-owner-10-preview.png', fullPage: true });
  await panel.getByRole('button', { name: C.videoCover }).click();
  await expect(panel.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/abcdefghijk/);
  await panel.getByRole('button', { name: C.back }).click();
  await tree(page).getByRole('button', { name: `${C.preview} Lưng nhẹ buổi tối` }).click();
  await expect(panel).toContainText('Thả lỏng vai');
  await expect(panel).toContainText(C.otherLesson);
  await expect(page.locator('body')).not.toContainText('vid-mcy');
  expect(f.plane.filter(p => p.action === 'read_content').map(p => [p.itemId, p.seq])).toEqual([['vid-le', 1], ['khoa-lung', 4]]);
});

test('LC3d review L1: a late preview answer is dropped after "Quay lại danh sách" or when another item opens', async ({ page }) => {
  const f = contentFake();
  let release!: () => void;
  const held = new Promise<void>(r => { release = r; });
  f.gate = async body => { if (body.action === 'read_content' && body.itemId === 'vid-le') await held; };
  const panel = await openStep2(page, f);
  await tree(page).getByRole('button', { name: `${C.preview} Bài lẻ buổi sáng` }).click();
  await expect(panel.getByText(C.previewLoading)).toBeVisible();
  await panel.getByRole('button', { name: C.back }).click();
  await expect(tree(page)).toBeVisible();
  // Another item opens while the first answer is still out; then the first answer arrives.
  await tree(page).getByRole('button', { name: `${C.preview} Ghi chú về hơi thở` }).click();
  await expect(panel.getByRole('heading', { name: C.previewTitle('Ghi chú về hơi thở') })).toBeVisible();
  release();
  await expect.poll(() => f.plane.filter(p => p.action === 'read_content').map(p => p.itemId).sort()).toEqual(['doc-tho', 'vid-le']);
  await page.waitForTimeout(300);
  await expect(panel.getByRole('heading', { name: C.previewTitle('Ghi chú về hơi thở') })).toBeVisible();
  await expect(panel.getByRole('heading', { name: C.previewTitle('Bài lẻ buổi sáng') })).toHaveCount(0);
  // Back to the list: it stays the list.
  await panel.getByRole('button', { name: C.back }).click();
  await expect(tree(page)).toBeVisible();
});

test('LC3d review L3/L4: picking and the bar are locked while the list reloads after a write; a failed reload keeps the result', async ({ page }) => {
  const f = contentFake();
  const panel = await openStep2(page, f);
  const t = tree(page);
  const bar = panel.getByRole('region', { name: C.bar });
  await t.getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') }).click();
  let release!: () => void;
  const held = new Promise<void>(r => { release = r; });
  f.gate = async body => { if (body.action === 'teacher_deletion_content_list') await held; };
  await bar.getByRole('button', { name: C.toMcyButton }).click();
  await page.getByRole('dialog').getByRole('button', { name: C.mcyGo(1) }).click();
  await expect(panel.getByText(C.done(1, 0))).toBeVisible();
  await expect(panel.getByText(C.reloading)).toBeVisible();
  const tho = t.getByRole('checkbox', { name: C.pickLesson('Thở hộp') }).first();
  await expect(tho).toHaveAttribute('aria-disabled', 'true');
  await tho.click({ force: true });
  await expect(tho).toHaveAttribute('aria-checked', 'false');
  // The reload fails: the result of the move stays, with a note and "Thử lại"; the old rows stay, still locked.
  f.fail = { mcy_owner_teacher_deletion_content: { code: 'XX000', message: 'boom' } };
  f.gate = undefined;
  release();
  await expect(panel.getByRole('alert')).toContainText(C.reloadFailed);
  await expect(panel.getByText(C.done(1, 0))).toBeVisible();
  await expect(t).toContainText('Bài lẻ buổi sáng');
  await expect(tho).toHaveAttribute('aria-disabled', 'true');
  await page.screenshot({ path: 'test-results/lc3d-owner-14-reload-failed.png', fullPage: true });
  f.fail = {};
  await panel.getByRole('alert').getByRole('button', { name: C.retry }).click();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(t).not.toContainText('Bài lẻ buổi sáng');
  await expect(tho).toHaveAttribute('aria-disabled', 'false');
});

test('LC3d review L5: a request that changed state has its own text, not the connection error', async ({ page }) => {
  const f = contentFake({ fail: { mcy_owner_teacher_deletion_content: { code: 'PT409', message: 'request_not_open' } } });
  const panel = await openStep2(page, f);
  await expect(panel).toContainText(C.requestChanged);
  await expect(panel).not.toContainText(C.loadFailed);
  await expect(panel.getByRole('region', { name: C.bar })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3d-owner-15-request-changed.png', fullPage: true });
});

test('LC3d review L11: an approved request (deletion running) shows the list read-only; preview still works', async ({ page }) => {
  const f = contentFake({ requests: [request({ status: 'executing', decided_at: at(-DAY), revision: 2 })] });
  const panel = await openStep2(page, f);
  const t = tree(page);
  await expect(t).toContainText('Bài lẻ buổi sáng');
  await expect(panel.getByRole('region', { name: C.bar })).toHaveCount(0);
  const le = t.getByRole('checkbox', { name: C.pickLesson('Bài lẻ buổi sáng') });
  await expect(le).toHaveAttribute('aria-disabled', 'true');
  await le.click({ force: true });
  await expect(le).toHaveAttribute('aria-checked', 'false');
  await t.getByRole('button', { name: `${C.preview} Bài lẻ buổi sáng` }).click();
  await expect(panel.getByRole('heading', { name: C.previewTitle('Bài lẻ buổi sáng') })).toBeVisible();
  await panel.getByRole('button', { name: C.back }).click();
  await expect(t).toBeVisible();
  expect(f.calls.filter(c => c.name === 'mcy_content_transfer_owner')).toHaveLength(0);
});

test('LC3d empty, load error with retry, switch off for the list only', async ({ page }) => {
  const f = contentFake({ content: { items: {} } });
  const panel = await openStep2(page, f);
  await expect(panel).toContainText(C.empty('Cô Lan Thử'));
  await expect(panel.getByRole('region', { name: C.bar })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3d-owner-11-empty.png', fullPage: true });

  f.content = catalog();
  f.fail = { mcy_owner_teacher_deletion_content: { code: 'XX000', message: 'boom' } };
  await panel.getByRole('button', { name: O.back, exact: false }).click();
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await expect(panel.getByRole('alert')).toContainText(C.loadFailed);
  await expect(panel.getByRole('region', { name: C.bar })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/lc3d-owner-12-error.png', fullPage: true });
  f.fail = {};
  await panel.getByRole('alert').getByRole('button', { name: C.retry }).click();
  await expect(panel).toContainText(C.header(2, 7, 5));

  f.contentOff = true;
  await panel.getByRole('button', { name: O.back, exact: false }).click();
  await panel.getByRole('button', { name: /Mở X O A/ }).click();
  await expect(panel).toContainText(C.off);
  await expect(panel.getByRole('region', { name: C.bar })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: O.approve })).toBeVisible();
  await page.screenshot({ path: 'test-results/lc3d-owner-13-off.png', fullPage: true });
});
