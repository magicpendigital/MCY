// P1-1 Owner screen "Đo lường" (board P1b): the pure helpers of src/staff/measureOwner.ts and static checks of the panel. Fixtures only.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  anyComplement, capReached, configGetBody, configSetBody, DEFAULT_RANGE, figureText, hiddenReason, lessonRows, MEASURE_MIN_SAMPLE, measureMessage, parseSetAnswer,
  parseState, parseSummary, parseVersions, percentText, phraseMatches, PURGE_CONFIRM_TOKEN, PURGE_PHRASE, purgeBody, RANGE_OPTIONS, shownRate, SOURCE_LABEL,
  summaryBody, summaryEmpty,
} from '../src/staff/measureOwner.ts';
import { MEASURE_PURGE_CONFIRM, readMeasureSummary } from '../supabase/functions/_shared/measureOwner.ts';

const state = {
  config: { enabled: false, acceptedVersions: ['measure-2026-12'], revision: 2, updatedAt: null },
  counts: { installs: 5, events: 40, eventsToday: 3, newInstallsToday: 1 },
  limits: { eventsPerDay: 10000, newInstallsPerDay: 500, eventsPerInstallPerDay: 40, retentionDays: 90 },
};
// A database answer after its small-count rule (fewer than 10 devices behind a figure: null, named in `suppressed`).
const dbSummary = {
  from: '2026-12-13', to: '2026-12-19', days: 7, min_n: 10,
  daily: [{ day: '2026-12-19', active_installs: 14, app_open: 14, lesson_start: 28, lesson_complete: null, programme_day_done: null, checkin_open: null,
    checkin_save: null, share_tap: null }],
  events: { app_open: 14, lesson_start: 28, lesson_complete: null, programme_day_done: null, checkin_open: null, checkin_save: null, share_tap: null },
  active: { installs: 14, install_days: 14 },
  lessons: [{ source: 'today', started: null, completed: null, started_installs: null }, { source: 'explore', started: 20, completed: null, started_installs: 10 }],
  programme: [{ day: 2, installs: null, events: null }],
  checkin: { opens: null, saves: null, open_installs: null, save_installs: null },
  share: { card: null, invite: 0 },
  retention: { d1: { cohort: null, returned: null }, d7: { cohort: 0, returned: 0 }, activation: { cohort: 20, started_lesson_on_first_day: 10 } },
  platforms: [{ platform: 'android', installs: null }, { platform: 'web', installs: null }],
  totals: { installs: 14, events: 52, oldest_day: '2026-12-19', newest_day: '2026-12-19' },
  suppressed: {
    'daily.2026-12-19.lesson_complete': 'small', 'daily.2026-12-19.programme_day_done': 'small', 'daily.2026-12-19.checkin_open': 'small',
    'daily.2026-12-19.checkin_save': 'small', 'daily.2026-12-19.share_tap': 'small',
    'events.lesson_complete': 'small', 'events.programme_day_done': 'small', 'events.checkin_open': 'small', 'events.checkin_save': 'small', 'events.share_tap': 'small',
    'lessons.today.started': 'small', 'lessons.today.completed': 'small', 'lessons.explore.completed': 'small', 'programme.2': 'small', 'share.card': 'small',
    'retention.d1.cohort': 'small', 'retention.d1.returned': 'small', 'platforms.android': 'small', 'platforms.web': 'complement',
  },
};
const serverSummary = readMeasureSummary(dbSummary);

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

  assert.equal(shownRate(0.5, null), null, 'a hidden denominator never shows a rate');
  const parsed = parseSummary(serverSummary);
  assert.ok(parsed);
  assert.equal(parsed.retention.d1.rate, null, 'a hidden cohort from the server has no rate');
  assert.equal(parsed.retention.activation.rate, 0.5);
  const rows = lessonRows(parsed);
  assert.deepEqual(rows.map(r => r.source), ['today', 'explore', 'chut', 'programme', 'course', 'invite_link']);
  assert.deepEqual(rows.map(r => r.rate), [null, null, null, null, null, null], 'explore: 20 starts but its completions are hidden, so no rate');
  assert.deepEqual(rows.map(r => r.started), [null, 20, 0, 0, 0, 0], 'a hidden row stays null; a way in nobody used is 0');
  assert.deepEqual(rows.map(r => SOURCE_LABEL[r.source]), ['Hôm nay', 'Khám phá', 'Chút gợi ý', 'Chương trình 7 ngày', 'Khóa học', 'Link mời']);
  assert.equal(summaryEmpty(parsed), false);
  assert.equal(parseSummary({ ...serverSummary, retention: { ...serverSummary.retention, d1: { cohort: 4, count: 3, rate: 7 } } }), null);
  assert.equal(parseSummary({ ...serverSummary, events: { app_open: 1 } }), null);
  assert.equal(parseSummary(null), null);
});

test('small counts: a hidden figure reads "ít hơn 10" or "ẩn", never 0, and is never taken as nothing', () => {
  const parsed = parseSummary(serverSummary);
  assert.ok(parsed);
  assert.equal(figureText(0), '0');
  assert.equal(figureText(1234), (1234).toLocaleString('vi-VN'));
  assert.equal(figureText(null, 'small'), 'ít hơn 10');
  assert.equal(figureText(null, 'complement'), 'ẩn');
  assert.equal(figureText(null), 'ít hơn 10', 'a null is never written as 0');
  assert.deepEqual([parsed.platforms.android, parsed.platforms.web, parsed.platforms.ios], [null, null, 0]);
  assert.equal(hiddenReason(parsed, 'platforms.android'), 'small');
  assert.equal(hiddenReason(parsed, 'platforms.web'), 'complement');
  assert.equal(hiddenReason(parsed, 'platforms.ios'), undefined);
  assert.equal(hiddenReason(parsed, 'retention.d1.cohort'), 'small');
  assert.deepEqual(parsed.checkin, { opens: null, saves: null, openInstalls: null, saveInstalls: null, rate: null });
  assert.equal(anyComplement(parsed), true);
  // Only true zeros make an empty range: hidden events (null) are something.
  const allHidden = { ...parsed, totals: { ...parsed.totals, events: null },
    events: { app_open: null, lesson_start: null, lesson_complete: 0, programme_day_done: 0, checkin_open: 0, checkin_save: 0, share_tap: 0 } };
  assert.equal(summaryEmpty(allHidden), false);
  assert.equal(summaryEmpty({ ...parsed, totals: { ...parsed.totals, events: 0 } }), true);
  // A null with no reason, or an unknown reason, is refused (so it can never fall through as 0); the floor never goes below 10.
  assert.equal(parseSummary({ ...parsed, platforms: { ...parsed.platforms, ios: null } }), null);
  assert.equal(parseSummary({ ...parsed, active: { installs: null, perDay: 2 } }), null);
  assert.equal(parseSummary({ ...parsed, hidden: { ...parsed.hidden, 'platforms.android': 'tiny' } }), null);
  assert.equal(parseSummary({ ...parsed, hidden: undefined }), null);
  assert.equal(parseSummary({ ...parsed, minSample: 5 }), null);
  // The Edge refuses a database answer that shows a figure from 1 to 9.
  assert.equal(readMeasureSummary({ ...dbSummary, active: { installs: 4, install_days: 14 } }), null);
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
  assert.doesNotMatch(panel + helpers, /\?\?\s*0\b|\|\|\s*0\b/, 'no hidden figure is turned into 0');
  const summaryView = panel.slice(panel.indexOf('function RateLine('), panel.indexOf('function EnableDialog('));
  assert.ok(summaryView.length > 1000);
  assert.doesNotMatch(summaryView, /numberText\(/, 'every summary figure goes through figureText');
  assert.doesNotMatch(panel + helpers, /download=|text\/csv|\.csv\b|Blob\(/i, 'no export');
  assert.match(panel, /disabled=\{!config\.enabled && !canEnable\}/);
  assert.match(panel, /disabled=\{busy \|\| !match\}/);
  const code = text => text.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  for (const source of [panel, helpers]) assert.doesNotMatch(code(source), /\(\?<[=!]|\.at\(|structuredClone|toSorted|findLast|randomUUID/);
  assert.doesNotMatch(css.replace(/\/\*[^]*?\*\//g, ""), /:has\(|@container|@layer|color-mix|dvh|svh|lvh/);
});
