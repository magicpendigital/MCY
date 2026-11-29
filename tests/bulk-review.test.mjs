import assert from 'node:assert/strict';
import test from 'node:test';
import {bulkCandidates, bulkFormReady, bulkCountConfirmed, bulkReceiptMatches, bulkSummary, BULK_MAX} from '../src/staff/bulkReview.ts';

const row = (patch = {}) => ({item_id: 'video-aaaaaaaaaaaaaaaa', kind: 'video_lesson', title: 'Bài A', seq: 1, status: 'submitted', content_hash: 'a'.repeat(64), review: {decision: 'pending', revision: 0}, ...patch});
const checks = ['contentAccuracy', 'audienceScope', 'stopGuidance', 'accessibility', 'rightsConfirmed', 'expertiseConfirmed', 'vietnameseAudioReady', 'actualDurationChecked'];
const all = Object.fromEntries(checks.map(k => [k, true]));
const text = 'x'.repeat(12);

test('only submitted, pending videos and courses are candidates, videos first', () => {
  const rows = [
    row({item_id: 'group-1', kind: 'course_group', title: 'Khóa 1'}),
    row({item_id: 'video-b', title: 'Bài B'}),
    row({item_id: 'video-a', title: 'Bài A'}),
    row({item_id: 'video-draft', status: 'draft'}),
    row({item_id: 'video-ok', review: {decision: 'approved', revision: 1}}),
    row({item_id: 'video-fix', review: {decision: 'changes_requested', revision: 1}}),
    row({item_id: 'video-withdrawn', review: {decision: 'withdrawn', revision: 2}}),
    row({item_id: 'reading-1', kind: 'reading_unit'}),
    row({item_id: 'text-1', kind: 'screen_text'}),
  ];
  assert.deepEqual(bulkCandidates(rows).map(r => r.item_id), ['video-a', 'video-b', 'group-1']);
  assert.deepEqual(bulkCandidates([]), []);
});

test('the declaration needs three texts within the server limits and every check except the two practice-only ones', () => {
  const form = {qualification: text, basis: text, rights: text, checks: all};
  assert.equal(bulkFormReady(form, checks), true);
  const exempt = {...all, vietnameseAudioReady: false, actualDurationChecked: false};
  assert.equal(bulkFormReady({...form, checks: exempt}, checks), true);
  assert.equal(bulkFormReady({...form, checks: {...exempt, rightsConfirmed: false}}, checks), false);
  assert.equal(bulkFormReady({...form, checks: {...exempt, expertiseConfirmed: undefined}}, checks), false);
  assert.equal(bulkFormReady({...form, qualification: 'x'.repeat(9)}, checks), false);
  assert.equal(bulkFormReady({...form, basis: '         short   '}, checks), false);
  assert.equal(bulkFormReady({...form, qualification: 'x'.repeat(BULK_MAX.qualification + 1)}, checks), false);
  assert.equal(bulkFormReady({...form, rights: 'x'.repeat(BULK_MAX.rights)}, checks), true);
  assert.equal(bulkFormReady({qualification: '', basis: '', rights: '', checks: {}}, checks), false);
});

test('the count must be typed again exactly', () => {
  assert.equal(bulkCountConfirmed('41', 41), true);
  assert.equal(bulkCountConfirmed(' 41 ', 41), true);
  for (const typed of ['', '40', '42', '041x', '4.1', '-41', 'bốn mươi mốt']) assert.equal(bulkCountConfirmed(typed, 41), false, typed);
  assert.equal(bulkCountConfirmed('0', 0), false);
});

test('a receipt must name the item and, when present, the version that was sent', () => {
  const r = row();
  assert.equal(bulkReceiptMatches({candidate_id: r.item_id, content_version: r.content_hash, revision: 1}, r), true);
  assert.equal(bulkReceiptMatches({candidate_id: r.item_id}, r), true);
  assert.equal(bulkReceiptMatches({candidate_id: 'video-other'}, r), false);
  assert.equal(bulkReceiptMatches({candidate_id: r.item_id, content_version: 'b'.repeat(64)}, r), false);
  for (const bad of [null, undefined, 'x', 3, {}]) assert.equal(bulkReceiptMatches(bad, r), false);
});

test('the summary says how many were written and that nothing is retried', () => {
  assert.match(bulkSummary(3, 3, '', ''), /Đã ghi kết quả duyệt cho 3 mục/);
  const stopped = bulkSummary(2, 5, 'Bài C', 'đã đạt giới hạn.');
  assert.match(stopped, /Đã ghi 2\/5/);
  assert.match(stopped, /Không tự thử lại/);
  assert.match(stopped, /còn 3 mục chưa ghi/);
});
