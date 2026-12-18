// P1-1 Owner screen "Đo lường" (board P1b): the pure helpers of src/staff/measureOwner.ts and static checks of the panel. Fixtures only.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  capReached, configGetBody, configSetBody, DEFAULT_RANGE, lessonRows, MEASURE_MIN_SAMPLE, measureMessage, parseSetAnswer, parseState, parseSummary, parseVersions,
  percentText, phraseMatches, PURGE_CONFIRM_TOKEN, PURGE_PHRASE, purgeBody, RANGE_OPTIONS, shownRate, SOURCE_LABEL, summaryBody, summaryEmpty,
} from '../src/staff/measureOwner.ts';
import { MEASURE_PURGE_CONFIRM, readMeasureSummary } from '../supabase/functions/_shared/measureOwner.ts';

const state = {
  config: { enabled: false, acceptedVersions: ['measure-2026-12'], revision: 2, updatedAt: null },
  counts: { installs: 5, events: 40, eventsToday: 3, newInstallsToday: 1 },
  limits: { eventsPerDay: 10000, newInstallsPerDay: 500, eventsPerInstallPerDay: 40, retentionDays: 90 },
};
const serverSummary = readMeasureSummary({
  from: '2026-12-13', to: '2026-12-19', days: 7,
  daily: [{ day: '2026-12-19', active_installs: 4, app_open: 9, lesson_start: 8, lesson_complete: 6, programme_day_done: 2, checkin_open: 3, checkin_save: 1, share_tap: 1 }],
  lessons: [{ source: 'today', started: 8, completed: 6, started_installs: 4 }, { source: 'explore', started: 20, completed: 10, started_installs: 9 }],
  programme: [{ day: 2, installs: 2, events: 2 }],
  checkin: { opens: 3, saves: 1, open_installs: 3, save_installs: 1 },
  share: { card: 1, invite: 0 },
  retention: { d1: { cohort: 4, returned: 3 }, d7: { cohort: 0, returned: 0 }, activation: { cohort: 12, started_lesson_on_first_day: 6 } },
  platforms: [{ platform: 'web', installs: 4 }],
  totals: { installs: 4, events: 30, oldest_day: '2026-12-19', newest_day: '2026-12-19' },
});

test('request bodies match the server actions; the range list is the board one', () => {
  assert.deepEqual(configGetBody(), { action: 'owner_measure_config_get' });
  assert.deepEqual(summaryBody(14), { action: 'owner_measure_summary', days: 14 });
  assert.deepEqual(configSetBody(state.config, true, ['measure-2026-12']),
    { action: 'owner_measure_config_set', enabled: true, acceptedVersions: ['measure-2026-12'], expectedRevision: 2 });
  assert.deepEqual([...RANGE_OPTIONS], [7, 14, 30, 90]);
  assert.equal(DEFAULT_RANGE, 30);
});

test('purge: nothing can be sent until the exact phrase is typed; the token matches the server', () => {
  assert.equal(PURGE_CONFIRM_TOKEN, MEASURE_PURGE_CONFIRM);
  assert.equal(PURGE_PHRASE, 'XÓA SỐ ĐO');
  for (const typed of ['', 'xóa số đo', 'XOA SO DO', 'XÓA SỐ', 'XÓA SỐ ĐO!', PURGE_CONFIRM_TOKEN]) {
    assert.equal(phraseMatches(typed), false, typed);
    assert.equal(purgeBody(typed), null, typed);
  }
  assert.deepEqual(purgeBody('  XÓA SỐ ĐO '), { action: 'owner_measure_purge_all', confirm: PURGE_CONFIRM_TOKEN });
  assert.equal(phraseMatches('XÓA SỐ ĐO'.normalize('NFD')), true, 'decomposed Vietnamese input still matches');
});

test('rates: shown only when the server sent one and its own denominator reaches 10; the client never computes one', () => {
  assert.equal(MEASURE_MIN_SAMPLE, 10);
  assert.equal(shownRate(0.5, 10), 0.5);
  assert.equal(shownRate(0.5, 9), null, 'a server rate on a small sample is still hidden');
  assert.equal(shownRate(null, 500), null, 'no server rate: nothing derived from the counts');
  assert.equal(shownRate(undefined, 500), null);
  assert.equal(shownRate(1.4, 500), null);
  assert.equal(shownRate(0.5, 12, 5), 0.5, 'a server floor below 10 never lowers it');
  assert.equal(shownRate(0.5, 12, 20), null, 'a higher server floor is honoured');
  assert.equal(percentText(0.375), '38 %');

  const parsed = parseSummary(serverSummary);
  assert.ok(parsed);
  assert.equal(parsed.retention.d1.rate, null, 'n = 4 from the server already has no rate');
  assert.equal(parsed.retention.activation.rate, 0.5);
  const rows = lessonRows(parsed);
  assert.deepEqual(rows.map(r => r.source), ['today', 'explore', 'chut', 'programme', 'course', 'invite_link']);
  assert.deepEqual(rows.map(r => r.rate), [null, 0.5, null, null, null, null]);
  assert.deepEqual(rows.map(r => SOURCE_LABEL[r.source]), ['Hôm nay', 'Khám phá', 'Chút gợi ý', 'Chương trình 7 ngày', 'Khóa học', 'Link mời']);
  assert.equal(summaryEmpty(parsed), false);
  assert.equal(parseSummary({ ...serverSummary, retention: { ...serverSummary.retention, d1: { cohort: 4, count: 3, rate: 7 } } }), null);
  assert.equal(parseSummary({ ...serverSummary, events: { app_open: 1 } }), null);
  assert.equal(parseSummary(null), null);
});

test('state, caps, versions and messages', () => {
  assert.deepEqual(parseState(state), state);
  assert.equal(parseState({ ...state, config: { ...state.config, enabled: 'no' } }), null);
  assert.deepEqual(parseSetAnswer({ config: { ...state.config, enabled: true, revision: 3 }, warning: 'enabled_without_accepted_versions' }, state).config.revision, 3);
  assert.equal(capReached(state), null);
  assert.equal(capReached({ ...state, counts: { ...state.counts, eventsToday: 10000 } }), 'events');
  assert.equal(capReached({ ...state, counts: { ...state.counts, newInstallsToday: 500 } }), 'installs');

  assert.deepEqual(parseVersions('measure-2026-12\n measurement-review-0.1 ,'), { ok: true, versions: ['measure-2026-12', 'measurement-review-0.1'] });
  assert.deepEqual(parseVersions(''), { ok: true, versions: [] });
  assert.equal(parseVersions('Bản Mới').ok, false);
  assert.equal(parseVersions('abc\nabc').ok, false);
  assert.equal(parseVersions(Array.from({ length: 11 }, (_, i) => `v-${i}00`).join('\n')).ok, false);

  assert.equal(measureMessage('owner_access_required').title, 'Chỉ Owner xem số đo.');
  assert.match(measureMessage('confirmation_required').body, /Chưa xóa gì/);
  assert.match(measureMessage('anything').body, /Chưa đổi gì/);
});

test('panel source: lazy tab, no rate arithmetic, the Bật switch needs a version, iOS 15 safe', async () => {
  const panel = await readFile(new URL('../src/staff/MeasureOwnerPanel.tsx', import.meta.url), 'utf8');
  const helpers = await readFile(new URL('../src/staff/measureOwner.ts', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/staff/owner-measure.css', import.meta.url), 'utf8');
  const owner = await readFile(new URL('../src/staff/owner.tsx', import.meta.url), 'utf8');
  assert.match(owner, /const MeasureOwnerPanel = lazy\(\(\) => import\("\.\/MeasureOwnerPanel"\)\)/);
  assert.match(owner, /\{ id: "measure", label: "Đo lường" \}/);
  assert.doesNotMatch(panel, /\/\s*(c|row|data\.checkin)\.(cohort|started|openInstalls)\b/, 'no division by a denominator in the panel');
  assert.doesNotMatch(panel + helpers, /download=|text\/csv|\.csv\b|Blob\(/i, 'no export');
  assert.match(panel, /disabled=\{!config\.enabled && !canEnable\}/);
  assert.match(panel, /disabled=\{busy \|\| !match\}/);
  const code = text => text.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  for (const source of [panel, helpers]) assert.doesNotMatch(code(source), /\(\?<[=!]|\.at\(|structuredClone|toSorted|findLast|randomUUID/);
  assert.doesNotMatch(css.replace(/\/\*[^]*?\*\//g, ""), /:has\(|@container|@layer|color-mix|dvh|svh|lvh/);
});
