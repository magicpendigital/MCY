// P1-1 anonymous measurement, the Owner actions in owner-control-plane (step B5). Fake auth and rpc, fictional figures; fixtures, not
// staging evidence (the database side is tests/measure-rehearsal.cjs and the migration 20261223170546, applied to staging 23/12/2026).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';
import {
  handleMeasureOwner, MEASURE_MIN_SAMPLE, MEASURE_PURGE_CONFIRM, measureOwnerFailure, measureRate, readMeasureSummary,
} from '../supabase/functions/_shared/measureOwner.ts';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';

const OWNER = '22222222-2222-4222-8222-222222222222';
const TEACHER = '33333333-3333-4333-8333-333333333333';
const LEARNER = '11111111-1111-4111-8111-111111111111';
const STAGING = 'https://mhumbczqrzutdnraafhs.supabase.co';
const OWNER_RPCS = ['mcy_owner_measure_config_get', 'mcy_owner_measure_config_set', 'mcy_owner_measure_summary', 'mcy_owner_measure_purge_all'];

const config = { enabled: true, accepted_consent_versions: ['measure-2026-12'], revision: 3, updated_at: '2026-12-19T02:00:00+00:00' };
const configGet = { ...config, installs: 41, events: 812, events_today: 120, new_installs_today: 4,
  limits: { events_per_day: 10000, new_installs_per_day: 500, events_per_install_per_day: 40, retention_days: 90 } };
// The database answer after its small-count rule ran: a figure built on 1 to 9 installs is null and named in `suppressed` ("small"),
// and so is a part hidden so that it cannot be found by subtraction ("complement"); every shown figure is 0 or at least 10.
const dailyRow = (d, f) => ({ day: d, active_installs: 0, app_open: 0, lesson_start: 0, lesson_complete: 0, programme_day_done: 0,
  checkin_open: 0, checkin_save: 0, share_tap: 0, ...f });
const summary = {
  from: '2026-11-20', to: '2026-12-19', days: 30, min_n: 10,
  daily: [
    dailyRow('2026-12-18', { active_installs: 12, app_open: 20, lesson_start: 20, lesson_complete: 19, programme_day_done: 11, checkin_open: 30, checkin_save: 12 }),
    dailyRow('2026-12-19', { active_installs: null, app_open: null, lesson_start: null, lesson_complete: null, programme_day_done: null, share_tap: null }),
  ],
  events: { app_open: 30, lesson_start: 31, lesson_complete: 24, programme_day_done: 15, checkin_open: 30, checkin_save: 12, share_tap: null },
  active: { installs: 30, install_days: 21 },
  lessons: [
    { source: 'today', started: 24, completed: 18, started_installs: 15 },
    { source: 'chut', started: null, completed: null, started_installs: null },
    { source: 'explore', started: 12, completed: 14, started_installs: 10 },
  ],
  programme: [{ day: 1, installs: 11, events: 11 }, { day: 3, installs: null, events: null }],
  checkin: { opens: 30, saves: 12, open_installs: 20, save_installs: 12 },
  share: { card: null, invite: null },
  retention: { d1: { cohort: 32, returned: 12 }, d7: { cohort: null, returned: null }, activation: { cohort: 30, started_lesson_on_first_day: 21 } },
  platforms: [{ platform: 'android', installs: 18 }, { platform: 'ios', installs: null }, { platform: 'web', installs: null }],
  totals: { installs: 41, events: 812, oldest_day: '2026-11-21', newest_day: '2026-12-19' },
  suppressed: {
    'daily.2026-12-19.active_installs': 'small', 'daily.2026-12-19.app_open': 'small', 'daily.2026-12-19.lesson_start': 'small',
    'daily.2026-12-19.lesson_complete': 'small', 'daily.2026-12-19.programme_day_done': 'small', 'daily.2026-12-19.share_tap': 'small',
    'events.share_tap': 'small', 'lessons.chut.started': 'small', 'lessons.chut.completed': 'small', 'programme.3': 'small',
    'share.card': 'complement', 'share.invite': 'small', 'retention.d7.cohort': 'small', 'retention.d7.returned': 'small',
    'platforms.ios': 'small', 'platforms.web': 'complement',
  },
};
const zeroSummary = {
  from: '2026-12-13', to: '2026-12-19', days: 7, min_n: 10, daily: [], lessons: [], programme: [], platforms: [],
  events: { app_open: 0, lesson_start: 0, lesson_complete: 0, programme_day_done: 0, checkin_open: 0, checkin_save: 0, share_tap: 0 },
  active: { installs: 0, install_days: 0 }, checkin: { opens: 0, saves: 0, open_installs: 0, save_installs: 0 }, share: { card: 0, invite: 0 },
  retention: { d1: { cohort: 0, returned: 0 }, d7: { cohort: 0, returned: 0 }, activation: { cohort: 0, started_lesson_on_first_day: 0 } },
  totals: { installs: 0, events: 0, oldest_day: null, newest_day: null }, suppressed: {},
};

function fake(rpc) {
  const calls = [];
  return { calls, server: { rpc: async (name, args) => { calls.push({ name, args }); return rpc(name, args); } } };
}
const ok = data => () => ({ data, error: null });

test('config get and set call the Owner RPCs with the token actor and return a narrowed, camel-cased answer', async () => {
  const { calls, server } = fake(name => ({ data: name === 'mcy_owner_measure_config_get' ? { ...configGet, extra: 'x' } : { ...config, revision: 4 }, error: null }));
  const got = await handleMeasureOwner({ action: 'owner_measure_config_get' }, OWNER, server);
  assert.deepEqual(got, { status: 200, body: {
    config: { enabled: true, acceptedVersions: ['measure-2026-12'], revision: 3, updatedAt: '2026-12-19T02:00:00+00:00' },
    counts: { installs: 41, events: 812, eventsToday: 120, newInstallsToday: 4 },
    limits: { eventsPerDay: 10000, newInstallsPerDay: 500, eventsPerInstallPerDay: 40, retentionDays: 90 },
  } });
  assert.deepEqual(calls[0], { name: 'mcy_owner_measure_config_get', args: { p_actor: OWNER } });

  const saved = await handleMeasureOwner({ action: 'owner_measure_config_set', enabled: false, acceptedVersions: ['measure-2026-12'], expectedRevision: 3 }, OWNER, server);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.config.revision, 4);
  assert.equal('warning' in saved.body, false);
  assert.deepEqual(calls[1], { name: 'mcy_owner_measure_config_set', args: { p_actor: OWNER, p_enabled: false, p_versions: ['measure-2026-12'], p_expected_revision: 3 } });

  const warned = fake(ok({ ...config, accepted_consent_versions: [], warning: 'enabled_without_accepted_versions' })).server;
  assert.deepEqual((await handleMeasureOwner({ action: 'owner_measure_config_set', enabled: true, acceptedVersions: [], expectedRevision: 3 }, OWNER, warned)).body.warning,
    'enabled_without_accepted_versions');
  assert.equal(await handleMeasureOwner({ action: 'read_ai' }, OWNER, server), null, 'other actions pass through');
});

test('summary: rates exist only from 10 people or starts; counts always stay; hidden figures stay null with their reason; the shape is fixed', async () => {
  const { calls, server } = fake(ok(summary));
  const { status, body } = await handleMeasureOwner({ action: 'owner_measure_summary', days: 30 }, OWNER, server);
  assert.equal(status, 200);
  assert.deepEqual(calls[0], { name: 'mcy_owner_measure_summary', args: { p_actor: OWNER, p_days: 30 } });
  assert.equal(body.minSample, MEASURE_MIN_SAMPLE);
  assert.deepEqual(body.range, { from: '2026-11-20', to: '2026-12-19', days: 30 });
  assert.deepEqual(body.active, { installs: 30, perDay: 0.7 });
  assert.deepEqual(body.events, { app_open: 30, lesson_start: 31, lesson_complete: 24, programme_day_done: 15, checkin_open: 30, checkin_save: 12, share_tap: null },
    'the database totals, never re-summed from the days (a hidden day would be read as 0)');
  assert.deepEqual(body.retention.d1, { cohort: 32, count: 12, rate: 0.375 });
  assert.deepEqual(body.retention.d7, { cohort: null, count: null, rate: null }, 'hidden cohort: no figure, no rate');
  assert.deepEqual(body.retention.activation, { cohort: 30, count: 21, rate: 0.7 });
  assert.deepEqual(body.lessons.map(l => [l.source, l.started, l.completed, l.startedInstalls, l.rate]),
    [['today', 24, 18, 15, 0.75], ['chut', null, null, null, null], ['explore', 12, 14, 10, null]], 'hidden or more completions than starts: no rate');
  assert.deepEqual(body.programme.map(p => p.installs), [11, 0, null, 0, 0, 0, 0], 'a day nobody did is 0, a hidden day is null');
  assert.deepEqual(body.checkin, { opens: 30, saves: 12, openInstalls: 20, saveInstalls: 12, rate: 0.6 });
  assert.deepEqual(body.share, { card: null, invite: null });
  assert.deepEqual(body.platforms, { web: null, android: 18, ios: null });
  assert.deepEqual(body.totals, { installs: 41, events: 812, oldestDay: '2026-11-21', newestDay: '2026-12-19' });
  assert.deepEqual(body.hidden, {
    'events.share_tap': 'small', 'lessons.chut.started': 'small', 'lessons.chut.completed': 'small', 'programme.3': 'small',
    'share.card': 'complement', 'share.invite': 'small', 'retention.d7.cohort': 'small', 'retention.d7.count': 'small',
    'platforms.ios': 'small', 'platforms.web': 'complement',
  });
  assert.equal(JSON.stringify(body).includes('install_key'), false);

  for (const [part, whole, rate] of [[0, 0, null], [9, 9, null], [3, 10, 0.3], [11, 10, null], [-1, 20, null], [null, 20, null], [5, null, null]]) assert.equal(measureRate(part, whole), rate);
  const empty = readMeasureSummary(zeroSummary);
  assert.equal(empty.active.installs, 0);
  assert.equal(empty.active.perDay, 0);
  assert.equal(empty.retention.d1.rate, null);
  assert.deepEqual(empty.hidden, {});
  // Everything hidden (3 installs in all): nulls throughout, no day range, and a null per-day average rather than 0.
  const few = readMeasureSummary({ ...zeroSummary, active: { installs: null, install_days: null }, events: { ...zeroSummary.events, app_open: null },
    totals: { installs: null, events: null, oldest_day: null, newest_day: null },
    suppressed: { 'active.installs': 'small', 'active.install_days': 'small', 'events.app_open': 'small', 'totals.installs': 'small', 'totals.events': 'small' } });
  assert.deepEqual(few.active, { installs: null, perDay: null });
  assert.deepEqual(few.hidden, { 'active.installs': 'small', 'active.perDay': 'small', 'events.app_open': 'small', 'totals.installs': 'small', 'totals.events': 'small' });
});

test('summary: an unexpected database answer is a 503, never passed through', async () => {
  const without = key => { const copy = { ...summary.suppressed }; delete copy[key]; return copy; };
  const odd = [
    { ...summary, lessons: [{ source: 'elsewhere', started: 10, completed: 0, started_installs: 10 }] },
    { ...summary, programme: [{ day: 8, installs: 10, events: 10 }] },
    { ...summary, platforms: [{ platform: 'desktop', installs: 10 }] },
    { ...summary, daily: [dailyRow('2026-12-19', { app_open: -1 })] },
    { ...summary, retention: { ...summary.retention, d1: { cohort: '24', returned: 12 } } },
    { ...summary, from: '19/12/2026' },
    { ...summary, checkin: { opens: 30, saves: 12, open_installs: 20 } },
    // Small-count rule: a shown figure from 1 to 9 means the database rule did not run.
    { ...summary, platforms: [{ platform: 'android', installs: 7 }, ...summary.platforms.slice(1)] },
    { ...summary, retention: { ...summary.retention, d1: { cohort: 32, returned: 9 } } },
    { ...summary, daily: [{ ...summary.daily[0], active_installs: 3 }, summary.daily[1]] },
    { ...summary, checkin: { ...summary.checkin, open_installs: 9 } },
    // A null without its reason (it would otherwise read as 0), a reason without its null, an unknown reason, a lower floor.
    { ...summary, events: { ...summary.events, app_open: null } },
    { ...summary, suppressed: without('platforms.web') },
    { ...summary, suppressed: without('daily.2026-12-19.app_open') },
    { ...summary, suppressed: { ...summary.suppressed, 'events.app_open': 'small' } },
    { ...summary, suppressed: { ...summary.suppressed, 'events.nothing_here': 'small' } },
    { ...summary, suppressed: { ...summary.suppressed, 'share.card': 'tiny' } },
    { ...summary, suppressed: [] },
    { ...summary, suppressed: undefined },
    { ...summary, min_n: 5 },
    { ...summary, min_n: undefined },
    // Half-hidden pairs and a day range that would date a hidden total.
    { ...summary, lessons: [{ source: 'chut', started: null, completed: null, started_installs: 10 }] },
    { ...summary, programme: [{ day: 3, installs: null, events: 10 }] },
    { ...summary, totals: { ...summary.totals, events: null }, suppressed: { ...summary.suppressed, 'totals.events': 'small' } },
    null, [],
  ];
  // Each case breaks one thing only: the unchanged fixture passes.
  assert.equal((await handleMeasureOwner({ action: 'owner_measure_summary', days: 7 }, OWNER, fake(ok(summary)).server)).status, 200);
  for (const data of odd) assert.deepEqual(await handleMeasureOwner({ action: 'owner_measure_summary', days: 7 }, OWNER, fake(ok(data)).server),
    { status: 503, body: { error: 'measure_unavailable' } }, JSON.stringify(data)?.slice(0, 80));
  const badGet = [{ ...configGet, limits: null }, { ...configGet, accepted_consent_versions: ['BAD VERSION'] }, { ...configGet, revision: 0 }, { ...configGet, events_today: 1.5 }];
  for (const data of badGet) assert.equal((await handleMeasureOwner({ action: 'owner_measure_config_get' }, OWNER, fake(ok(data)).server)).status, 503);
});

test('purge: only the exact confirmation reaches the database, and only counts come back', async () => {
  const { calls, server } = fake(ok({ deleted_events: 812, deleted_installs: 41, extra: 'x' }));
  for (const payload of [
    { action: 'owner_measure_purge_all' },
    { action: 'owner_measure_purge_all', confirm: '' },
    { action: 'owner_measure_purge_all', confirm: 'XÓA SỐ ĐO' },
    { action: 'owner_measure_purge_all', confirm: 'DELETE-ALL-MEASUREMENT-DATA' },
    { action: 'owner_measure_purge_all', confirm: true },
  ]) assert.deepEqual(await handleMeasureOwner(payload, OWNER, server), { status: 400, body: { error: 'confirmation_required' } }, JSON.stringify(payload));
  assert.equal(calls.length, 0, 'no call without the confirmation');
  const done = await handleMeasureOwner({ action: 'owner_measure_purge_all', confirm: MEASURE_PURGE_CONFIRM }, OWNER, server);
  assert.deepEqual(done, { status: 200, body: { deletedEvents: 812, deletedInstalls: 41 } });
  assert.deepEqual(calls, [{ name: 'mcy_owner_measure_purge_all', args: { p_actor: OWNER, p_confirm: 'delete-all-measurement-data' } }]);
  assert.equal((await handleMeasureOwner({ action: 'owner_measure_purge_all', confirm: MEASURE_PURGE_CONFIRM }, OWNER, fake(ok({ deleted_events: 1 })).server)).status, 503);
});

test('malformed payloads are refused before any call; database errors map to stable codes and never echo messages', async () => {
  const { calls, server } = fake(ok(config));
  const bad = [
    [{ action: 'owner_measure_config_get', actor: OWNER }, 'invalid_request'],
    [{ action: 'owner_measure_config_get', p_actor: OWNER }, 'invalid_request'],
    [{ action: 'owner_measure_summary', days: 30, actor: TEACHER }, 'invalid_request'],
    [{ action: 'owner_measure_summary' }, 'invalid_measure_range'],
    [{ action: 'owner_measure_summary', days: 0 }, 'invalid_measure_range'],
    [{ action: 'owner_measure_summary', days: 91 }, 'invalid_measure_range'],
    [{ action: 'owner_measure_summary', days: 7.5 }, 'invalid_measure_range'],
    [{ action: 'owner_measure_summary', days: '30' }, 'invalid_measure_range'],
    [{ action: 'owner_measure_config_set', enabled: 'yes', acceptedVersions: [], expectedRevision: 1 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: 'measure-2026-12', expectedRevision: 1 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: ['Measure 2026'], expectedRevision: 1 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: ['abc', 'abc'], expectedRevision: 1 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: Array.from({ length: 11 }, (_, i) => `v-${i}00`), expectedRevision: 1 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: [], expectedRevision: 0 }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: [] }, 'invalid_measure_config'],
    [{ action: 'owner_measure_config_set', enabled: true, acceptedVersions: [], expectedRevision: 1, updatedBy: OWNER }, 'invalid_request'],
    [{ action: 'owner_measure_purge_all', confirm: MEASURE_PURGE_CONFIRM, all: true }, 'invalid_request'],
  ];
  for (const [payload, error] of bad) assert.deepEqual((await handleMeasureOwner(payload, OWNER, server)).body, { error }, JSON.stringify(payload));
  assert.equal(calls.length, 0);

  const map = [
    [{ code: '42501', message: 'owner_required' }, 403, 'owner_access_required'],
    [{ code: 'PT409', message: 'stale_revision' }, 409, 'measure_config_changed'],
    [{ code: '22023', message: 'invalid_measure_config' }, 400, 'invalid_measure_config'],
    [{ code: '22023', message: 'invalid_measure_range' }, 400, 'invalid_measure_range'],
    [{ code: '22023', message: 'confirmation_required' }, 400, 'confirmation_required'],
    [{ code: '22023', message: 'private detail' }, 400, 'invalid_request'],
    [{ code: '40001', message: 'could not serialize' }, 503, 'measure_unavailable'],
    [{ code: 'PGRST202', message: 'function not found' }, 503, 'measure_unavailable'],
  ];
  for (const [error, status, code] of map) {
    assert.deepEqual(measureOwnerFailure(error), { status, body: { error: code } });
    assert.deepEqual(await handleMeasureOwner({ action: 'owner_measure_config_get' }, OWNER, fake(() => ({ data: null, error })).server), { status, body: { error: code } });
  }
  const throwing = { rpc: async () => { throw new Error('socket closed with private detail'); } };
  assert.deepEqual(await handleMeasureOwner({ action: 'owner_measure_summary', days: 7 }, OWNER, throwing), { status: 503, body: { error: 'measure_unavailable' } });
});

function controlPlane() {
  const seen = [];
  const users = { owner: OWNER, teacher: TEACHER, learner: LEARNER, unconfirmed: LEARNER };
  const handler = createOwnerControlPlaneHandler({
    env: name => (name === 'SUPABASE_URL' ? STAGING : undefined),
    clients: () => ({
      user: { auth: { getUser: async token => ({ data: { user: users[token]
        ? { id: users[token], email_confirmed_at: token === 'unconfirmed' ? null : '2026-12-01T00:00:00Z' } : null }, error: null }) } },
      server: { rpc: async (name, args) => {
        seen.push({ name, args });
        // The database re-checks the actor: only the Owner passes private.mcy_live_require_owner.
        if (args.p_actor !== OWNER) return { data: null, error: { code: '42501', message: 'owner_required' } };
        if (name === 'mcy_owner_measure_config_get') return { data: configGet, error: null };
        if (name === 'mcy_owner_measure_summary') return { data: summary, error: null };
        if (name === 'mcy_owner_measure_purge_all') return { data: { deleted_events: 812, deleted_installs: 41 }, error: null };
        return { data: config, error: null };
      } },
    }),
    readModels: async () => [],
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const call = async (token, body) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await handler(new Request('https://edge.invalid/functions/v1/owner-control-plane', {
      method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json(), cache: response.headers.get('Cache-Control') };
  };
  return { seen, call };
}

test('owner-control-plane: the Owner gets the four actions; teacher, learner, unconfirmed and anonymous callers are refused', async () => {
  const { seen, call } = controlPlane();
  const payloads = [
    { action: 'owner_measure_config_get' },
    { action: 'owner_measure_config_set', enabled: true, acceptedVersions: ['measure-2026-12'], expectedRevision: 3 },
    { action: 'owner_measure_summary', days: 30 },
    { action: 'owner_measure_purge_all', confirm: MEASURE_PURGE_CONFIRM },
  ];
  for (const payload of payloads) {
    const owner = await call('owner', payload);
    assert.equal(owner.status, 200, payload.action);
    assert.equal(owner.cache, 'no-store');
    for (const role of ['teacher', 'learner']) assert.deepEqual(await call(role, payload), { status: 403, body: { error: 'owner_access_required' }, cache: 'no-store' }, `${role} ${payload.action}`);
    assert.deepEqual((await call(null, payload)).body, { error: 'authentication_required' });
    assert.deepEqual((await call('unconfirmed', payload)).body, { error: 'authentication_required' });
    assert.deepEqual((await call('forged-token', payload)).body, { error: 'authentication_required' });
  }
  assert.deepEqual([...new Set(seen.map(s => s.name))].sort(), [...OWNER_RPCS].sort(), 'only the four Owner RPCs');
  assert.deepEqual([...new Set(seen.map(s => s.args.p_actor))].sort(), [LEARNER, OWNER, TEACHER].sort(), 'the actor is always the verified token');
  assert.equal(seen.length, payloads.length * 3, 'anonymous, unconfirmed and forged callers reach no RPC');
});

test('owner-control-plane: unknown or malformed measure requests are refused without any call', async () => {
  const { seen, call } = controlPlane();
  assert.deepEqual((await call('owner', { action: 'owner_measure_export_csv' })).body, { error: 'unsupported_action' });
  assert.deepEqual((await call('owner', { action: 'mcy_owner_measure_purge_all', p_confirm: MEASURE_PURGE_CONFIRM })).body, { error: 'unsupported_action' });
  assert.deepEqual((await call('owner', { action: 'owner_measure_purge_all' })).body, { error: 'confirmation_required' });
  assert.deepEqual((await call('owner', { action: 'owner_measure_summary', days: 30, actor: TEACHER })).body, { error: 'invalid_request' });
  assert.deepEqual((await call('owner', '[{"action":"owner_measure_config_get"}]')).body, { error: 'invalid_request' });
  assert.deepEqual((await call('owner', '{"action":')).body, { error: 'invalid_request' });
  assert.equal(seen.length, 0);
});

test('source: the module calls only service RPCs through the server client, never the user client, and the migration is untouched by this step', async () => {
  const source = await readFile(new URL('../supabase/functions/_shared/measureOwner.ts', import.meta.url), 'utf8');
  const rpcs = [...source.matchAll(/server\.rpc\("([a-z_]+)"/g)].map(m => m[1]);
  assert.deepEqual(rpcs.sort(), [...OWNER_RPCS].sort());
  assert.doesNotMatch(source, /\.from\(|user\.|createClient|service_role|sb_secret_/);
  const plane = await readFile(new URL('../supabase/functions/_shared/ownerControlPlane.ts', import.meta.url), 'utf8');
  assert.match(plane, /handleMeasureOwner\(payload, identity\.user\.id, server\)/);
  const migration = await readFile(new URL('../supabase/migrations/20261223170546_anonymous_measurement.sql', import.meta.url), 'utf8');
  for (const name of OWNER_RPCS) assert.match(migration, new RegExp(`create function public\\.${name}\\(p_actor uuid`));
  assert.match(migration, /p_confirm is distinct from 'delete-all-measurement-data'/);
});
