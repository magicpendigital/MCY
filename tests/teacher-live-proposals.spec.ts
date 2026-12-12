import { expect, test } from '@playwright/test';
import { COPY as LIVE_COPY } from '../src/staff/liveClassesStaff';
import { COPY } from '../src/staff/liveProposalsStaff';
import { endpoint } from './support/aiOwnerFake';
import { answer, DAY, HOUR, installTeacher, makeLive, openTeacherProposals, otherTeacherId, pid, proposal, writes } from './support/liveClassesFake';

// LC2 part 2 teacher section "Đề xuất lớp" (board LC2-Tao-lop 1-2) against the fictional owner-control-plane
// (tests/support/liveClassesFake.ts) behind the REAL Edge reader (unknown keys, shapes, error mapping). UI evidence only: the quota,
// the switches, the course check and roles are proven by the SQL and handler tests, not here.

const vnInput = (ms: number) => new Date(Date.now() + ms + 7 * HOUR).toISOString().slice(0, 16);
const region = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Đề xuất của tôi' });

test('teacher sends a new proposal: one explicit click, a fresh key, no teacher id, and the row waits for the Owner', async ({ page }) => {
  const f = makeLive({ proposals: [proposal(9, { teacher_id: otherTeacherId, title: 'Lớp của giảng viên khác' })] });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await expect(panel.getByText(COPY.emptyTeacher)).toBeVisible();
  await expect(panel).not.toContainText('Lớp của giảng viên khác');
  await expect(panel.getByText(COPY.afterOpen)).toBeVisible();

  await panel.getByRole('button', { name: 'Đề xuất lớp mới' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
  await expect(dialog.getByText(COPY.teacherLockedHint)).toBeVisible();
  await expect(dialog.getByText(COPY.ownerSets)).toBeVisible();
  // Nothing is sent while the form is incomplete.
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  await expect(dialog.getByText(COPY.errCourse)).toBeVisible();
  await expect(dialog.getByText(COPY.errTitle)).toBeVisible();
  expect(writes(f)).toHaveLength(0);

  await dialog.getByLabel('Khóa trực tuyến').selectOption('khoa-tho-cham');
  await dialog.getByLabel('Tên lớp').fill('Thở chậm buổi sáng');
  await dialog.getByLabel('Sĩ số mong muốn (tùy chọn)').fill('12');
  await dialog.getByLabel('Buổi đầu dự kiến (giờ Việt Nam)').fill(vnInput(6 * DAY));
  await dialog.getByLabel('Thời lượng (phút)').fill('60');
  await dialog.getByLabel('Số buổi dự kiến').fill('8');
  await dialog.getByLabel('Ghi chú cho Owner (tùy chọn, tối đa 300 ký tự)').fill('Muốn mở trước Tết.');
  await page.screenshot({ path: 'test-results/lc2-teacher-form.png', fullPage: true });
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText('Đã gửi đề xuất cho Owner.')).toBeVisible();
  const row = panel.getByRole('row', { name: /Thở chậm buổi sáng/ });
  await expect(row).toContainText('Chờ Owner mở');
  await expect(row.getByRole('button', { name: 'Sửa đề xuất Thở chậm buổi sáng' })).toBeVisible();

  const sent = writes(f);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ action: 'live_proposal_save', kind: 'group', title: 'Thở chậm buổi sáng', courseItemId: 'khoa-tho-cham',
    desiredCapacity: 12, desiredSessions: 8, durationMinutes: 60, note: 'Muốn mở trước Tết.', expectedRevision: 0 });
  expect(sent[0].idempotencyKey).toMatch(/^lc2-proposal-[A-Za-z0-9_-]{8,}$/);
  expect(sent[0].plannedFirstSessionAt).toMatch(/\+07:00$/);
  expect(Object.keys(sent[0])).not.toContain('teacherId');
  await expect(panel).not.toContainText('@');
  await page.screenshot({ path: 'test-results/lc2-teacher-sent.png', fullPage: true });
});

test('teacher edits a pending proposal, withdraws it after a confirm, and sees opened / declined rows with their actions', async ({ page }) => {
  const f = makeLive({ proposals: [
    proposal(1, { title: 'Lớp chờ sửa', has_note: true, note: 'Ghi chú cũ' }),
    proposal(2, { title: 'Lớp đã mở', status: 'opened', cohort_id: 'c0c0c0c0-0000-4000-8000-000000000001', closed_at: new Date().toISOString() }),
    proposal(3, { title: 'Lớp chưa mở', status: 'declined', decline_reason_code: 'schedule_conflict', closed_at: new Date().toISOString() }),
  ] });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await expect(panel.getByRole('row', { name: /Lớp đã mở/ })).toContainText('thành “Lớp đã mở”');
  await expect(panel.getByRole('row', { name: /Lớp đã mở/ }).getByRole('button', { name: 'Xem đợt học' })).toBeVisible();
  const declined = panel.getByRole('row', { name: /Lớp chưa mở/ });
  await expect(declined).toContainText('Owner chưa mở');
  await expect(declined).toContainText('Lý do: trùng lịch');
  await expect(declined.getByRole('button', { name: 'Đề xuất lại Lớp chưa mở' })).toBeVisible();
  await expect(declined.getByRole('button', { name: /Sửa/ })).toHaveCount(0);
  await expect(panel).not.toContainText('Ghi chú cũ');
  await page.screenshot({ path: 'test-results/lc2-teacher-list.png', fullPage: true });

  // Edit: the stored note is kept unless the teacher writes a new one or ticks "remove".
  await panel.getByRole('button', { name: 'Sửa đề xuất Lớp chờ sửa' }).click();
  const edit = page.getByRole('dialog', { name: 'Sửa đề xuất' });
  await expect(edit.getByText(COPY.noteKept)).toBeVisible();
  await expect(edit.getByLabel('Khóa trực tuyến')).toHaveValue('khoa-tho-cham');
  await edit.getByLabel('Tên lớp').fill('Lớp đã sửa tên');
  await edit.getByRole('button', { name: 'Lưu đề xuất' }).click();
  await expect(edit).toBeHidden();
  await expect(panel.getByText('Đã lưu đề xuất.')).toBeVisible();
  const saved = writes(f).slice(-1)[0];
  expect(saved).toMatchObject({ action: 'live_proposal_save', proposalId: pid(1), title: 'Lớp đã sửa tên', expectedRevision: 1 });
  expect(Object.keys(saved)).not.toContain('note');
  expect(Object.keys(saved)).not.toContain('idempotencyKey');
  expect(f.proposals.find(p => p.title === 'Lớp đã sửa tên')!.note).toBe('Ghi chú cũ');

  // Withdraw: confirm first; "Thôi" sends nothing.
  const before = writes(f).length;
  await panel.getByRole('button', { name: 'Rút đề xuất Lớp đã sửa tên' }).click();
  const confirm = page.getByRole('dialog', { name: 'Rút đề xuất “Lớp đã sửa tên”?' });
  await confirm.getByRole('button', { name: 'Thôi' }).click();
  await expect(confirm).toBeHidden();
  expect(writes(f).length).toBe(before);
  await panel.getByRole('button', { name: 'Rút đề xuất Lớp đã sửa tên' }).click();
  await page.getByRole('dialog', { name: 'Rút đề xuất “Lớp đã sửa tên”?' }).getByRole('button', { name: 'Rút đề xuất' }).click();
  await expect(panel.getByRole('row', { name: /Lớp đã sửa tên/ })).toContainText('Đã rút');
  expect(writes(f).slice(-1)[0]).toMatchObject({ action: 'live_proposal_withdraw', expectedRevision: 2 });

  // "Đề xuất lại" opens a NEW proposal prefilled from the declined one (no note, a new key).
  await declined.getByRole('button', { name: 'Đề xuất lại Lớp chưa mở' }).click();
  const again = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
  await expect(again.getByLabel('Tên lớp')).toHaveValue('Lớp chưa mở');
  await expect(again.getByLabel('Ghi chú cho Owner (tùy chọn, tối đa 300 ký tự)')).toHaveValue('');
  await again.getByRole('button', { name: 'Hủy' }).click();
});

test('quota: 10 waiting blocks a new proposal but not edit; 20 writes in 24 hours blocks edit too; withdraw stays open', async ({ page }) => {
  const ten = Array.from({ length: 10 }, (_, i) => proposal(i + 1));
  const f = makeLive({ proposals: ten });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await expect(panel.getByText(COPY.pendingFullWarn)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đề xuất lớp mới' })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Sửa đề xuất Thở chậm cuối tuần 1', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'test-results/lc2-teacher-quota-pending.png', fullPage: true });

  f.proposals = [proposal(1)];
  f.proposalWrites = Array.from({ length: 20 }, () => Date.now() - HOUR);
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByText(COPY.dailyFull)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đề xuất lớp mới' })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Sửa đề xuất Thở chậm cuối tuần 1', exact: true })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Rút đề xuất Thở chậm cuối tuần 1', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'test-results/lc2-teacher-quota-daily.png', fullPage: true });

  // The server's limit answer (another tab filled the quota) shows the calm text and reloads.
  f.proposalWrites = [];
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByRole('button', { name: 'Đề xuất lớp mới' })).toBeEnabled();
  await panel.getByRole('button', { name: 'Đề xuất lớp mới' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
  await dialog.getByLabel('Khóa trực tuyến').selectOption('khoa-tho-cham');
  await dialog.getByLabel('Tên lớp').fill('Một lớp nữa');
  f.proposalWrites = Array.from({ length: 20 }, () => Date.now() - HOUR);
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  await expect(panel.getByText(COPY.dailyFull).first()).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('busy: the send button locks and says so while the server answers; a second click sends nothing more', async ({ page }) => {
  const f = makeLive();
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await panel.getByRole('button', { name: 'Đề xuất lớp mới' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
  await dialog.getByLabel('Khóa trực tuyến').selectOption('khoa-buoi-toi');
  await dialog.getByLabel('Tên lớp').fill('Lớp chậm trả lời');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(endpoint, async route => {
    if ((route.request().postDataJSON() as { action?: string }).action === 'live_proposal_save') await gate;
    await route.fallback();
  });
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  const busy = dialog.getByRole('button', { name: 'Đang gửi…' });
  await expect(busy).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeDisabled();
  await page.screenshot({ path: 'test-results/lc2-teacher-busy.png' });
  release();
  await expect(dialog).toBeHidden();
  expect(writes(f).filter(b => b.action === 'live_proposal_save')).toHaveLength(1);
});

test('switch off (Owner switch or server env) shows the calm off text and no form; a closed proposal reloads with the board text', async ({ page }) => {
  const f = makeLive({ proposalsOn: false, proposals: [proposal(1)] });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await expect(panel.getByText(COPY.teacherOff)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đề xuất lớp mới' })).toHaveCount(0);
  await expect(panel).not.toContainText('Thở chậm cuối tuần 1');
  await page.screenshot({ path: 'test-results/lc2-teacher-off.png', fullPage: true });

  f.proposalsOn = true;
  f.proposalEnvOpen = false;
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await expect(panel.getByText(COPY.teacherOff)).toBeVisible();

  // The Owner opens the proposal while the teacher edits: PT409 proposal_closed -> board text + reload.
  f.proposalEnvOpen = true;
  await panel.getByRole('button', { name: 'Tải lại' }).click();
  await panel.getByRole('button', { name: 'Sửa đề xuất Thở chậm cuối tuần 1', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Sửa đề xuất' });
  await edit.getByLabel('Tên lớp').fill('Tên mới');
  Object.assign(f.proposals[0], { status: 'opened', cohort_id: 'c0c0c0c0-0000-4000-8000-000000000001', closed_at: new Date().toISOString() });
  await edit.getByRole('button', { name: 'Lưu đề xuất' }).click();
  await expect(edit).toBeHidden();
  await expect(panel.getByText(COPY.closed)).toBeVisible();
  await expect(panel.getByRole('row', { name: /Thở chậm cuối tuần 1/ })).toContainText('Đã mở');
});

test('a failed read shows a retry, and a missing course list explains why nothing can be proposed', async ({ page }) => {
  const f = makeLive({ fail: { live_proposals_read: { code: 'XX000', message: 'boom' } } });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('XX000');
  await page.screenshot({ path: 'test-results/lc2-teacher-error.png', fullPage: true });

  f.fail = undefined;
  f.proposalCourses = [];
  await page.getByRole('button', { name: 'Thử lại' }).click();
  const panel = region(page);
  await expect(panel.getByText(COPY.noCourses)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đề xuất lớp mới' })).toBeDisabled();
});

test('a lost answer keeps the dialog and its key: the retry sends the same key and the server makes one proposal (R2 L11)', async ({ page }) => {
  const f = makeLive();
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await panel.getByRole('button', { name: 'Đề xuất lớp mới' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
  await dialog.getByLabel('Khóa trực tuyến').selectOption('khoa-tho-cham');
  await dialog.getByLabel('Tên lớp').fill('Lớp mạng chập chờn');
  // First send: the server writes, then the answer is lost on the way back.
  const keys: string[] = [];
  let lost = false;
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Record<string, any>;
    if (body.action !== 'live_proposal_save') return route.fallback();
    keys.push(body.idempotencyKey);
    if (!lost) { lost = true; await answer(f, body); return route.abort('failed'); }
    return route.fallback();
  });
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  await expect(dialog.getByText(LIVE_COPY.saveFailedNetwork)).toBeVisible();
  await expect(dialog.getByLabel('Tên lớp')).toHaveValue('Lớp mạng chập chờn');
  await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText(COPY.sentAgain)).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  expect(f.proposals).toHaveLength(1);
  await expect(panel.getByRole('row', { name: /Lớp mạng chập chờn/ })).toHaveCount(1);
});

test('a reused key reloads with the calm text and the next dialog sends a new key (R2 L11)', async ({ page }) => {
  const f = makeLive();
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  const send = async (title: string) => {
    await panel.getByRole('button', { name: 'Đề xuất lớp mới' }).click();
    const dialog = page.getByRole('dialog', { name: 'Đề xuất lớp mới' });
    await dialog.getByLabel('Khóa trực tuyến').selectOption('khoa-buoi-toi');
    await dialog.getByLabel('Tên lớp').fill(title);
    await dialog.getByRole('button', { name: 'Gửi đề xuất cho Owner' }).click();
    await expect(dialog).toBeHidden();
  };
  f.fail = { live_proposal_save: { code: 'PT409', message: 'idempotency_key_reused' } };
  await send('Lớp trùng khóa');
  await expect(panel.getByText(COPY.keyReused)).toBeVisible();
  f.fail = undefined;
  await send('Lớp gửi lại');
  await expect(panel.getByText(COPY.sent)).toBeVisible();
  const keys = writes(f).filter(b => b.action === 'live_proposal_save').map(b => b.idempotencyKey);
  expect(keys).toHaveLength(2);
  expect(keys[1]).not.toBe(keys[0]);
});

test('an unchanged edit says nothing changed; "Xóa ghi chú đã gửi" wins over typed text (R2 L4, M2)', async ({ page }) => {
  const f = makeLive({ proposals: [proposal(1, { title: 'Lớp có ghi chú', has_note: true, note: 'Ghi chú cũ' })] });
  await installTeacher(page, f);
  await openTeacherProposals(page);
  const panel = region(page);
  await panel.getByRole('button', { name: 'Sửa đề xuất Lớp có ghi chú' }).click();
  let edit = page.getByRole('dialog', { name: 'Sửa đề xuất' });
  await edit.getByRole('button', { name: 'Lưu đề xuất' }).click();
  await expect(edit).toBeHidden();
  await expect(panel.getByText(COPY.editUnchanged)).toBeVisible();
  await expect(panel.getByText(COPY.sentAgain)).toHaveCount(0);
  expect(f.proposals[0].revision).toBe(1);

  await panel.getByRole('button', { name: 'Sửa đề xuất Lớp có ghi chú' }).click();
  edit = page.getByRole('dialog', { name: 'Sửa đề xuất' });
  const note = edit.getByLabel('Ghi chú cho Owner (tùy chọn, tối đa 300 ký tự)');
  await note.fill('abc');
  await edit.getByLabel(COPY.noteRemove).check();
  await expect(note).toHaveValue('');
  await expect(note).toBeDisabled();
  await edit.getByRole('button', { name: 'Lưu đề xuất' }).click();
  await expect(edit).toBeHidden();
  await expect(panel.getByText(COPY.saved)).toBeVisible();
  expect(writes(f).slice(-1)[0]).toMatchObject({ action: 'live_proposal_save', proposalId: pid(1), note: '' });
  expect(f.proposals[0].note).toBeNull();
  expect(f.proposals[0].has_note).toBe(false);
});
