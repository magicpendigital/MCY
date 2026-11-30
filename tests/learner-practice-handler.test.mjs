import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearnerPracticeHandler, LEARNER_PRACTICE_MAX_BYTES, validPracticeEntry, validSavedLessonChange } from '../supabase/functions/_shared/learnerPractice.ts';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';

// X3 (plan 2026-11-30-x3-account-practice-sync): Edge `learner-practice`. A fake rpc and getUser; fixtures, not RLS or staging evidence.
const actor = '59000000-0000-4000-8000-000000000001';
const other = '59000000-0000-4000-8000-000000000002';
const entry = (over = {}) => ({ id: '7a000000-0000-4000-8000-000000000001', day: '2026-11-30', kind: 'chut', regionId: 'back', watched: 3, total: 4,
  seconds: 240, outcome: null, recordedAt: '2026-11-30T08:00:00.000Z', ...over });
const lesson = (over = {}) => entry({ kind: 'lesson', regionId: null, watched: 0, total: 0, seconds: 0, outcome: 'better', ...over });

function harness(options = {}) {
  const calls = [];
  const handler = createLearnerPracticeHandler({
    clients: () => ({
      user: { auth: { getUser: async () => ({ data: { user: options.identity === false ? null : { id: actor } }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); return options.rpc ?? { data: { saved: 1, created: 1 }, error: null }; } },
    }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const run = async (body, { token = true, method = 'POST', raw } = {}) => {
    const init = { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer fictional-only' } : {}) } };
    if (method === 'POST') init.body = raw ?? JSON.stringify(body);
    const response = await handler(new Request('https://edge.invalid', init));
    const text = await response.text();
    return { status: response.status, body: text && text !== 'ok' ? JSON.parse(text) : text };
  };
  return { calls, run };
}

test('entry contract: Chút sessions and course lessons, no free text, no extra keys', () => {
  assert.equal(validPracticeEntry(entry()), true);
  assert.equal(validPracticeEntry(entry({ regionId: null, outcome: 'uncertain' })), true);
  assert.equal(validPracticeEntry(lesson()), true);
  assert.equal(validPracticeEntry(lesson({ outcome: 'skipped' })), true);
  for (const bad of [null, [], entry({ note: 'x' }), entry({ id: 'x' }), entry({ day: '30/11/2026' }), entry({ kind: 'class' }), entry({ regionId: 'face' }),
    entry({ watched: 0 }), entry({ watched: 5 }), entry({ watched: 1.5 }), entry({ seconds: -1 }), entry({ outcome: 'cured' }), entry({ recordedAt: 'yesterday' }),
    lesson({ regionId: 'back' }), lesson({ watched: 1, total: 1 }), lesson({ seconds: 3 })]) {
    assert.equal(validPracticeEntry(bad), false, JSON.stringify(bad));
  }
  const { outcome, ...missing } = entry();
  assert.equal(validPracticeEntry(missing), false, 'outcome must be present (null when not answered)');
});

test('the user id comes only from the verified token; nothing reaches the database without it', async () => {
  for (const [options, runOptions] of [[{ identity: false }, {}], [{}, { token: false }]]) {
    const h = harness(options);
    assert.equal((await h.run({ action: 'list' }, runOptions)).status, 401);
    assert.equal(h.calls.length, 0);
  }
  const h = harness({ rpc: { data: { entries: [] }, error: null } });
  const r = await h.run({ action: 'list' });
  assert.deepEqual([r.status, r.body, h.calls], [200, { result: { entries: [] } }, [{ name: 'mcy_practice_entries_list', args: { p_user_id: actor, p_since: null } }]]);
  for (const body of [{ action: 'list', userId: other }, { action: 'save', entries: [entry()], userId: other }, { action: 'delete_all', userId: other }]) {
    const x = harness(); assert.equal((await x.run(body)).status, 400); assert.equal(x.calls.length, 0);
  }
});

test('save, list and delete_all pass exactly what the RPCs need', async () => {
  const s = harness();
  const saved = await s.run({ action: 'save', entries: [entry(), lesson({ id: '7a000000-0000-4000-8000-000000000002' })] });
  assert.equal(saved.status, 200);
  assert.deepEqual(s.calls[0], { name: 'mcy_practice_entries_save', args: { p_user_id: actor, p_entries: [entry(), lesson({ id: '7a000000-0000-4000-8000-000000000002' })] } });
  const l = harness({ rpc: { data: { entries: [] }, error: null } });
  await l.run({ action: 'list', since: '2026-10-05' });
  assert.deepEqual(l.calls[0].args, { p_user_id: actor, p_since: '2026-10-05' });
  const d = harness({ rpc: { data: { deleted: 4 }, error: null } });
  assert.deepEqual(await d.run({ action: 'delete_all' }), { status: 200, body: { result: { deleted: 4 } } });
  assert.deepEqual(d.calls[0], { name: 'mcy_practice_entries_delete', args: { p_user_id: actor } });
});

test('off-contract requests stop before the database', async () => {
  const cases = [{}, { action: 'drop' }, { action: 'save' }, { action: 'save', entries: [] }, { action: 'save', entries: [entry({ note: 'x' })] },
    { action: 'save', entries: Array.from({ length: 21 }, () => entry()) }, { action: 'list', since: 'last week' }, { action: 'list', since: 5 }, { action: 'delete_all', all: true }];
  for (const body of cases) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const big = harness();
  assert.equal((await big.run(null, { raw: JSON.stringify({ action: 'list', pad: 'x'.repeat(LEARNER_PRACTICE_MAX_BYTES) }) })).status, 413);
  assert.equal((await harness().run(null, { raw: '{"action":' })).status, 400);
  assert.equal((await harness().run(null, { method: 'GET' })).status, 405);
  assert.equal((await harness().run(null, { method: 'OPTIONS' })).status, 200);
});

test('database errors map to stable codes', async () => {
  const cases = [[{ code: '42501', message: 'wellbeing_consent_required' }, 403, 'consent_required'], [{ code: '42501', message: 'account_required' }, 401, 'authentication_required'],
    [{ code: '22023', message: 'invalid_entries' }, 400, 'invalid_request'], [{ code: 'PT429', message: 'practice_limit_reached' }, 429, 'limit_reached'],
    [{ code: 'XX000', message: 'internal detail' }, 503, 'unavailable']];
  for (const [error, status, code] of cases) {
    const r = await harness({ rpc: { data: null, error } }).run({ action: 'save', entries: [entry()] });
    assert.deepEqual([r.status, r.body], [status, { error: code }]);
  }
});

// R3 "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu): the choice, saved lessons and the combined delete.
const change = (over = {}) => ({ courseId: 'gentle', lessonId: '04', saved: true, at: '2026-11-30T08:00:00.000Z', ...over });

test('saved-lesson change contract: ids, a boolean and a dated time with zone, nothing else', () => {
  assert.equal(validSavedLessonChange(change()), true);
  assert.equal(validSavedLessonChange(change({ saved: false, at: '2026-11-30T15:00:00+07:00' })), true);
  for (const bad of [null, [], change({ note: 'x' }), change({ courseId: 'gen tle' }), change({ lessonId: 'bài-1' }), change({ lessonId: 'x'.repeat(41) }),
    change({ courseId: 4 }), change({ saved: 'true' }), change({ at: '2026-11-30' }), change({ at: '2026-11-30T08:00:00' }), change({ at: 'yesterday' })]) {
    assert.equal(validSavedLessonChange(bad), false, JSON.stringify(bad));
  }
  const { at, ...missing } = change();
  assert.equal(validSavedLessonChange(missing), false);
});

test('sync_get, sync_set, saved_put, saved_list and data_delete pass exactly what the RPCs need, with the token user only', async () => {
  const cases = [
    [{ action: 'sync_get' }, 'mcy_account_sync_get', {}],
    [{ action: 'sync_set', enabled: false, copyVersion: 'account-sync-0.1' }, 'mcy_account_sync_set', { p_enabled: false, p_copy_version: 'account-sync-0.1' }],
    [{ action: 'saved_put', items: [change(), change({ lessonId: '05', saved: false })] }, 'mcy_saved_lessons_put', { p_items: [change(), change({ lessonId: '05', saved: false })] }],
    [{ action: 'saved_list' }, 'mcy_saved_lessons_list', {}],
    [{ action: 'data_delete' }, 'mcy_account_data_delete', {}],
  ];
  for (const [body, name, args] of cases) {
    const h = harness({ rpc: { data: { ok: true }, error: null } });
    assert.deepEqual(await h.run(body), { status: 200, body: { result: { ok: true } } }, body.action);
    assert.deepEqual(h.calls, [{ name, args: { p_user_id: actor, ...args } }], body.action);
    const anon = harness({ identity: false });
    assert.equal((await anon.run(body)).status, 401);
    assert.equal(anon.calls.length, 0);
  }
  const bads = [{ action: 'sync_get', userId: other }, { action: 'sync_set', enabled: true }, { action: 'sync_set', enabled: 'yes', copyVersion: 'account-sync-0.1' },
    { action: 'sync_set', enabled: true, copyVersion: 'Account Sync' }, { action: 'sync_set', enabled: true, copyVersion: 'account-sync-0.1', userId: other },
    { action: 'saved_put' }, { action: 'saved_put', items: [] }, { action: 'saved_put', items: [change({ note: 'x' })] },
    { action: 'saved_put', items: Array.from({ length: 21 }, (_, i) => change({ lessonId: `l${i}` })) }, { action: 'saved_put', items: [change()], userId: other },
    { action: 'saved_list', all: true }, { action: 'data_delete', userId: other }];
  for (const body of bads) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
});

test('the choice being off is a stable 409 the app can show; the saved cap is a 429', async () => {
  const off = await harness({ rpc: { data: null, error: { code: 'PT409', message: 'account_sync_off' } } }).run({ action: 'saved_put', items: [change()] });
  assert.deepEqual([off.status, off.body], [409, { error: 'account_sync_off' }]);
  const journalOff = await harness({ rpc: { data: null, error: { code: 'PT409', message: 'account_sync_off' } } }).run({ action: 'save', entries: [entry()] });
  assert.deepEqual([journalOff.status, journalOff.body], [409, { error: 'account_sync_off' }]);
  const cap = await harness({ rpc: { data: null, error: { code: 'PT429', message: 'saved_limit_reached' } } }).run({ action: 'saved_put', items: [change()] });
  assert.deepEqual([cap.status, cap.body], [429, { error: 'limit_reached' }]);
  const otherConflict = await harness({ rpc: { data: null, error: { code: 'PT409', message: 'something_else' } } }).run({ action: 'saved_list' });
  assert.deepEqual([otherConflict.status, otherConflict.body], [503, { error: 'unavailable' }]);
});
