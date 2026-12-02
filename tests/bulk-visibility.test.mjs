import assert from 'node:assert/strict';
import test from 'node:test';
import {courseMembers, showCandidates, hideCandidates, toTargets, lessonsOfCourse, forecastShow, fallOffAfterHide, overLimit, visCountConfirmed, visReceiptMatches, visSummary, VIS_DAILY_LIMIT} from '../src/staff/bulkVisibility.ts';

const row = (id, kind, title, approved = 1, seq = 1) => ({item_id: id, kind, title, seq, approved_seq: approved});
const tr = (shown = null, courses = []) => ({shown_seq: shown, on_app: false, courses});
const ref = (id, shown = false) => ({item_id: id, title: id, shown});

const rows = [row('g1', 'course_group', 'Khóa 1'), row('vb', 'video_lesson', 'Bài B'), row('va', 'video_lesson', 'Bài A'), row('vx', 'video_lesson', 'Bài X', null), row('rd', 'reading_unit', 'Đọc')];
const track = new Map([
  ['g1', tr()], ['va', tr(null, [ref('g1')])], ['vb', tr(null, [ref('g1')])], ['vx', tr(null, [ref('g1')])],
]);

test('only approved, not yet shown lessons and courses are candidates, lessons first', () => {
  assert.deepEqual(showCandidates(rows, track).map(r => r.item_id), ['va', 'vb', 'g1']);
  assert.deepEqual(showCandidates(rows, null), []);
  const shownSame = new Map(track).set('va', tr(1, [ref('g1')]));
  assert.deepEqual(showCandidates(rows, shownSame).map(r => r.item_id), ['vb', 'g1']);
  // an older version is shown while a newer one is approved: still a candidate
  const older = new Map(track).set('va', tr(1, []));
  assert.ok(showCandidates([row('va', 'video_lesson', 'Bài A', 2, 2)], older).length === 1);
});

test('hide candidates are the shown ones, with the shown version', () => {
  const t = new Map(track).set('va', tr(1, [ref('g1')])).set('g1', tr(1));
  const out = hideCandidates(rows, t);
  assert.deepEqual(out.map(r => [r.item_id, r.shown_seq]), [['va', 1], ['g1', 1]]);
  assert.deepEqual(hideCandidates(rows, null), []);
});

test('targets carry the right version and order for each direction', () => {
  const picked = showCandidates(rows, track);
  assert.deepEqual(toTargets('show', picked).map(t => t.item_id), ['va', 'vb', 'g1']);
  const t = new Map(track).set('va', tr(3, [])).set('g1', tr(2));
  const hid = hideCandidates(rows, t);
  const out = toTargets('hide', hid);
  assert.deepEqual(out.map(x => [x.item_id, x.seq]), [['g1', 2], ['va', 3]]);
});

test('picking a course finds its approved, not yet shown lessons', () => {
  const members = courseMembers(track, rows);
  assert.deepEqual(members.get('g1').sort(), ['va', 'vb', 'vx']);
  assert.deepEqual(lessonsOfCourse('g1', showCandidates(rows, track), members).sort(), ['va', 'vb']);
  assert.deepEqual(lessonsOfCourse('nope', showCandidates(rows, track), members), []);
});

test('forecast: a lesson alone does not reach the app, a lesson with its course does', () => {
  const members = courseMembers(track, rows);
  const lessonOnly = toTargets('show', showCandidates(rows, track).filter(r => r.item_id === 'va'));
  const f1 = forecastShow(lessonOnly, rows, track, members);
  assert.equal(f1[0].onApp, false);
  assert.match(f1[0].reason, /khóa chứa bài này chưa được bật/);
  const both = toTargets('show', showCandidates(rows, track).filter(r => r.item_id === 'va' || r.item_id === 'g1'));
  const f2 = forecastShow(both, rows, track, members);
  assert.deepEqual(f2.map(x => x.onApp), [true, true]);
  const courseOnly = toTargets('show', showCandidates(rows, track).filter(r => r.item_id === 'g1'));
  const f3 = forecastShow(courseOnly, rows, track, members);
  assert.equal(f3[0].onApp, false);
  assert.match(f3[0].reason, /chưa có bài nào đang bật/);
});

test('forecast: a lesson that belongs to no course says so', () => {
  const t = new Map([['lone', tr()]]);
  const r = [row('lone', 'video_lesson', 'Lẻ')];
  const f = forecastShow(toTargets('show', showCandidates(r, t)), r, t, courseMembers(t, r));
  assert.equal(f[0].onApp, false);
  assert.match(f[0].reason, /không nằm trong khóa nào|chưa nằm trong khóa nào/);
});

test('forecast counts lessons and courses that are already shown', () => {
  const t = new Map(track).set('g1', tr(1)).set('va', tr(null, [ref('g1', false)]));
  const members = courseMembers(t, rows);
  const only = toTargets('show', showCandidates(rows, t).filter(r => r.item_id === 'va'));
  assert.equal(forecastShow(only, rows, t, members)[0].onApp, true);
});

test('hiding a course drops its lessons off the app and hiding the last lesson drops the course', () => {
  const t = new Map([['g1', tr(1)], ['va', tr(1, [ref('g1', true)])], ['vb', tr(1, [ref('g1', true)])]]);
  const r = [row('g1', 'course_group', 'K'), row('va', 'video_lesson', 'A'), row('vb', 'video_lesson', 'B')];
  const members = courseMembers(t, r);
  const hideCourse = toTargets('hide', hideCandidates(r, t).filter(x => x.item_id === 'g1'));
  assert.deepEqual(fallOffAfterHide(hideCourse, r, t, members).sort(), ['va', 'vb']);
  const hideBoth = toTargets('hide', hideCandidates(r, t).filter(x => x.item_id !== 'g1'));
  assert.deepEqual(fallOffAfterHide(hideBoth, r, t, members), ['g1']);
  const hideOne = toTargets('hide', hideCandidates(r, t).filter(x => x.item_id === 'va'));
  assert.deepEqual(fallOffAfterHide(hideOne, r, t, members), []);
});

test('limit, typed count and receipts', () => {
  assert.equal(VIS_DAILY_LIMIT, 200);
  assert.equal(overLimit(200), false);
  assert.equal(overLimit(201), true);
  assert.equal(visCountConfirmed('5', 5), true);
  assert.equal(visCountConfirmed(' 5 ', 5), true);
  assert.equal(visCountConfirmed('05', 5), true);
  assert.equal(visCountConfirmed('6', 5), false);
  assert.equal(visCountConfirmed('', 0), false);
  assert.equal(visCountConfirmed('5x', 5), false);
  const target = {item_id: 'va', seq: 2};
  assert.equal(visReceiptMatches({item_id: 'va', seq: 2, visible: true, unchanged: false}, target, true), true);
  assert.equal(visReceiptMatches({item_id: 'va', seq: 2, visible: false}, target, true), false);
  assert.equal(visReceiptMatches({item_id: 'vb', seq: 2, visible: true}, target, true), false);
  assert.equal(visReceiptMatches({item_id: 'va', seq: 1, visible: true}, target, true), false);
  assert.equal(visReceiptMatches(null, target, true), false);
  assert.equal(visReceiptMatches('x', target, true), false);
});

test('summary states what was written, what stopped it and the snapshot result honestly', () => {
  const base = {mode: 'show', done: 3, total: 3, stopTitle: '', reason: '', onApp: 2, notOnApp: 1, snapshot: true};
  const ok = visSummary(base);
  assert.match(ok, /Đã bật hiển thị 3\/3/);
  assert.match(ok, /2 mục lên app, 1 mục chưa lên app/);
  assert.match(ok, /đã cập nhật/);
  assert.match(visSummary({...base, snapshot: false}), /Chưa dựng được bản công khai/);
  assert.match(visSummary({...base, snapshot: null}), /chưa bật bản công khai/);
  const stopped = visSummary({...base, done: 1, stopTitle: 'Bài B', reason: 'máy chủ chưa xác nhận.'});
  assert.match(stopped, /Đã bật 1\/3/);
  assert.match(stopped, /Dừng ở "Bài B"/);
  assert.match(stopped, /còn 2 mục chưa ghi/);
  const none = visSummary({...base, done: 0, stopTitle: 'Bài A', reason: 'x'});
  assert.doesNotMatch(none, /bản công khai/);
  assert.match(visSummary({...base, mode: 'hide'}), /Đã tắt hiển thị/);
  assert.doesNotMatch(visSummary({...base, mode: 'hide'}), /Dự báo/);
});
