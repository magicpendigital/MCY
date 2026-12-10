import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { createTeacherCollaborationHandler } from '../supabase/functions/_shared/teacherCollaboration.ts';
import { notifyFailure, notifyKinds, notifyLearnerActions, notifyStaffActions } from '../supabase/functions/_shared/notificationsContract.ts';

// LC1a Edge contract (plan plans/active/2026-12-11-lc1a-notifications-backend.md) for LOCAL DRAFT migration
// 20261211000100_lc1a_notifications.sql. Fake rpc only: fixtures, not role, RLS, JWT or staging evidence (the PGlite rehearsal
// tests/lc1a-notifications-rehearsal.cjs covers the SQL).
const STAGING = 'https://mhumbczqrzutdnraafhs.supabase.co';
const me = '1c1a0000-0000-4000-8000-000000000001';
const other = '1c1a0000-0000-4000-8000-000000000002';
const item = '1c1a0000-0000-4000-8000-0000000000a1';
const migration = readFileSync(new URL('../supabase/migrations/20261211000100_lc1a_notifications.sql', import.meta.url), 'utf8');
const listAnswer = { data: { enabled: true, items: [{ id: item, kind: 'class.enrolled', payload: {} }], has_more: false, unread: 1, folded: [] }, error: null };

function envOf({ live = true, collaboration = false, url = STAGING } = {}) {
  return name => name === 'SUPABASE_URL' ? url : name === 'MCY_LIVE_CLASSES_ENABLED' ? (live ? 'true' : undefined)
    : name === 'MCY_TEACHER_COLLABORATION_ENABLED' ? (collaboration ? 'true' : 'false') : undefined;
}
function rpcOf(calls, answer) {
  return async (name, args) => { calls.push({ name, args }); const out = typeof answer === 'function' ? answer(name, args) : answer;
    return out ?? (name === 'mcy_notify_my_list' ? listAnswer : { data: { ok: true }, error: null }); };
}
function staff(options = {}) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: envOf(options),
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: me, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() }; } };
}
function learner(options = {}) {
  const calls = [];
  const handler = createTeacherCollaborationHandler({
    env: envOf(options), readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: me, email_confirmed_at: options.unconfirmed ? null : '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
  });
  return { calls, run: async (action, payload = {}) => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify({ action, payload }) }));
    return { status: r.status, body: await r.json() }; } };
}

test('closed by default: without MCY_LIVE_CLASSES_ENABLED or off staging, no RPC is called', async () => {
  for (const options of [{ live: false }, { live: false, collaboration: true }, { url: 'https://other.invalid' }]) {
    const s = staff(options);
    for (const action of notifyStaffActions) {
      const r = await s.run({ action });
      assert.equal(r.status, 404, action);
      assert.deepEqual(r.body, { error: options.url ? 'workspace_not_available' : 'live_classes_unavailable' });
    }
    assert.equal(s.calls.length, 0);
    const l = learner(options);
    for (const action of notifyLearnerActions) {
      const r = await l.run(action, {});
      assert.equal(r.status, 404, action);
      assert.ok(['live_classes_unavailable', 'collaboration_unavailable'].includes(r.body.error), r.body.error);
    }
    assert.equal(l.calls.length, 0);
  }
});

test('learner side: each action maps to one RPC with the actor from the verified token', async () => {
  const l = learner();
  const cases = [
    ['notify_list', {}, 'mcy_notify_my_list', { p_actor: me, p_scope: 'learner', p_before_at: null, p_before_id: null, p_limit: null }],
    ['notify_list', { scope: 'staff', before_at: '2026-12-10T08:00:00Z', before_id: item.toUpperCase(), limit: 20 }, 'mcy_notify_my_list',
      { p_actor: me, p_scope: 'staff', p_before_at: '2026-12-10T08:00:00Z', p_before_id: item, p_limit: 20 }],
    ['notify_unread', {}, 'mcy_notify_my_unread', { p_actor: me, p_scope: 'learner' }],
    ['notify_mark_read', { ids: [item, item] }, 'mcy_notify_my_mark_read', { p_actor: me, p_scope: 'learner', p_ids: [item], p_all: null }],
    ['notify_mark_read', { all: true, scope: 'staff' }, 'mcy_notify_my_mark_read', { p_actor: me, p_scope: 'staff', p_ids: null, p_all: true }],
    ['notify_prefs_get', {}, 'mcy_notify_my_prefs', { p_actor: me }],
    ['notify_prefs_set', { reminder_day: false, access_ending: true, pt_left: true, expected_revision: 0 }, 'mcy_notify_my_prefs_set',
      { p_actor: me, p_reminder_day: false, p_access_ending: true, p_pt_left: true, p_expected_revision: 0 }],
  ];
  for (const [action, payload, rpc, args] of cases) {
    l.calls.length = 0;
    const r = await l.run(action, payload);
    assert.equal(r.status, 200, action);
    assert.ok(r.body.result, action);
    assert.deepEqual(l.calls, [{ name: rpc, args }], action);
  }
});

test('learner side: strict input; refused before any RPC', async () => {
  const l = learner();
  const bad = [
    ['notify_list', { scope: 'owner' }], ['notify_list', { limit: 0 }], ['notify_list', { limit: 51 }], ['notify_list', { limit: '5' }],
    ['notify_list', { before_at: '2026-12-10T08:00:00Z' }], ['notify_list', { before_id: item }], ['notify_list', { before_at: 'yesterday', before_id: item }],
    ['notify_list', { recipient_id: other }], ['notify_unread', { scope: 'staff', extra: 1 }],
    ['notify_mark_read', {}], ['notify_mark_read', { all: false }], ['notify_mark_read', { ids: [] }], ['notify_mark_read', { ids: [item], all: true }],
    ['notify_mark_read', { ids: ['not-a-uuid'] }], ['notify_mark_read', { ids: [null] }], ['notify_mark_read', { ids: item }],
    ['notify_mark_read', { ids: Array.from({ length: 101 }, () => item) }],
    ['notify_prefs_get', { x: 1 }], ['notify_prefs_set', { reminder_day: 'no', access_ending: true, pt_left: true, expected_revision: 0 }],
    ['notify_prefs_set', { reminder_day: true, access_ending: true, pt_left: true }],
    ['notify_prefs_set', { reminder_day: true, access_ending: true, pt_left: true, expected_revision: -1 }],
  ];
  for (const [action, payload] of bad) {
    const r = await l.run(action, payload);
    assert.equal(r.status, 400, `${action} ${JSON.stringify(payload)}`);
    assert.deepEqual(r.body, { error: 'invalid_request' });
  }
  // The shared guard of teacher-collaboration refuses identity fields outright.
  for (const key of ['actor_id', 'user_id', 'role']) assert.deepEqual((await l.run('notify_list', { [key]: other })).body, { error: 'invalid_collaboration_request' });
  assert.equal(l.calls.length, 0);
  // An unconfirmed email is refused before anything.
  const u = learner({ unconfirmed: true });
  assert.equal((await u.run('notify_list', {})).status, 401);
  assert.equal(u.calls.length, 0);
});

test('staff side: the feed is always scope staff; Owner settings; other actions fall through', async () => {
  const s = staff();
  const cases = [
    [{ action: 'notify_list' }, 'mcy_notify_my_list', { p_actor: me, p_scope: 'staff', p_before_at: null, p_before_id: null, p_limit: null }],
    [{ action: 'notify_list', beforeAt: '2026-12-10T08:00:00+07:00', beforeId: item, limit: 50 }, 'mcy_notify_my_list',
      { p_actor: me, p_scope: 'staff', p_before_at: '2026-12-10T08:00:00+07:00', p_before_id: item, p_limit: 50 }],
    [{ action: 'notify_unread' }, 'mcy_notify_my_unread', { p_actor: me, p_scope: 'staff' }],
    [{ action: 'notify_mark_read', ids: [item] }, 'mcy_notify_my_mark_read', { p_actor: me, p_scope: 'staff', p_ids: [item], p_all: null }],
    [{ action: 'notify_settings_read' }, 'mcy_owner_notify_settings_read', { p_actor: me }],
    [{ action: 'notify_settings_set', inAppEnabled: true, consentVersion: 'notifications-review-0.2', inAppDailyPerUser: 10, expectedRevision: 1 },
      'mcy_owner_notify_settings_set', { p_actor: me, p_in_app_enabled: true, p_consent_version: 'notifications-review-0.2', p_in_app_daily_per_user: 10, p_expected_revision: 1 }],
  ];
  for (const [body, rpc, args] of cases) {
    s.calls.length = 0;
    const r = await s.run(body);
    assert.equal(r.status, 200, body.action);
    assert.deepEqual(s.calls, [{ name: rpc, args }], body.action);
  }
  s.calls.length = 0;
  for (const body of [{ action: 'notify_list', scope: 'learner' }, { action: 'notify_list', limit: 51 }, { action: 'notify_list', beforeId: item },
    { action: 'notify_mark_read' }, { action: 'notify_mark_read', all: true, ids: [item] }, { action: 'notify_unread', scope: 'staff' },
    { action: 'notify_settings_read', x: 1 }, { action: 'notify_settings_set', inAppEnabled: true, consentVersion: 'Bad Version', inAppDailyPerUser: 10, expectedRevision: 1 },
    { action: 'notify_settings_set', inAppEnabled: true, consentVersion: 'notifications-review-0.2', inAppDailyPerUser: 51, expectedRevision: 1 },
    { action: 'notify_settings_set', inAppEnabled: 'yes', consentVersion: 'notifications-review-0.2', inAppDailyPerUser: 10, expectedRevision: 1 },
    { action: 'notify_settings_set', inAppEnabled: true, consentVersion: 'notifications-review-0.2', inAppDailyPerUser: 10 },
    { action: 'notify_purge_expired', limit: 10 }]) {
    const r = await s.run(body);
    assert.notEqual(r.status, 200, JSON.stringify(body));
    if (body.action !== 'notify_purge_expired') assert.deepEqual(r.body, { error: 'invalid_request' }, JSON.stringify(body));
  }
  assert.equal(s.calls.filter(c => c.name.startsWith('mcy_notify') || c.name.startsWith('mcy_owner_notify')).length, 0, 'no notification RPC on bad input');
  assert.ok(!s.calls.some(c => c.name === 'mcy_notify_purge_expired'), 'the retention sweep is never reachable from the Edge');
});

test('errors: named codes only; SQL text never leaves; 40001 is unavailable, not a conflict', async () => {
  const cases = [
    [{ code: 'PT409', message: 'stale_revision' }, 409, 'stale_revision'], [{ code: 'PT409', message: 'something else' }, 409, 'notify_conflict'],
    [{ code: '42501', message: 'feature_disabled' }, 403, 'feature_disabled'], [{ code: '42501', message: 'staff_required' }, 403, 'staff_required'],
    [{ code: '42501', message: 'owner_required' }, 403, 'owner_required'], [{ code: '42501', message: 'account_blocked' }, 403, 'account_blocked'],
    [{ code: '42501', message: 'actor_required' }, 403, 'actor_required'], [{ code: '42501', message: 'permission denied for table x' }, 403, 'notify_access_denied'],
    [{ code: '22023', message: 'invalid_request' }, 400, 'invalid_request'], [{ code: '40001', message: 'serialization' }, 503, 'notify_unavailable'],
    [{ code: '40P01', message: 'deadlock' }, 503, 'notify_unavailable'], [{ code: 'XX000', message: 'boom' }, 503, 'notify_unavailable'],
  ];
  for (const [error, status, name] of cases) {
    assert.deepEqual(notifyFailure(error), { status, body: { error: name } });
    const l = learner({ rpc: () => ({ data: null, error }) });
    const r = await l.run('notify_unread', {});
    assert.deepEqual([r.status, r.body], [status, { error: name }]);
    const s = staff({ rpc: () => ({ data: null, error }) });
    const o = await s.run({ action: 'notify_settings_read' });
    assert.deepEqual([o.status, o.body], [status, { error: name }]);
  }
  // A malformed answer (not an object, or an unknown kind) is "unavailable", never passed on.
  for (const data of [null, [], 'x', { enabled: true, items: 'x' }, { enabled: true, items: [{ kind: 'class.unknown' }] }]) {
    const l = learner({ rpc: () => ({ data, error: null }) });
    assert.deepEqual((await l.run('notify_list', {})).body, { error: 'notify_unavailable' }, JSON.stringify(data));
  }
});

test('contract matches the draft migration: kinds, RPC names, consent version, service-only grants, no purge caller', () => {
  const kindCheck = migration.match(/kind text not null check \(kind in \(([^)]*)\)\)/);
  assert.ok(kindCheck);
  assert.deepEqual([...kindCheck[1].matchAll(/'([a-z_.]+)'/g)].map(m => m[1]), [...notifyKinds]);
  const grants = migration.match(/grant execute on function ([^;]*) to service_role;/g) ?? [];
  assert.equal(grants.length, 1, 'one grant statement, to service_role only');
  assert.doesNotMatch(migration, /to (anon|authenticated|public)\b/i);
  for (const rpc of ['mcy_notify_my_list', 'mcy_notify_my_unread', 'mcy_notify_my_mark_read', 'mcy_notify_my_prefs', 'mcy_notify_my_prefs_set',
    'mcy_owner_notify_settings_read', 'mcy_owner_notify_settings_set']) {
    assert.match(migration, new RegExp(`create function public\\.${rpc}\\(p_actor uuid`), rpc);
    assert.match(grants[0], new RegExp(`public\\.${rpc}\\(`), `${rpc} granted to service_role`);
  }
  assert.match(migration, /LOCAL DRAFT/);
  assert.match(migration, /consent_version text not null default 'notifications-review-0\.2'/);
  const edge = ['notifications.ts', 'notificationsContract.ts', 'teacherCollaboration.ts', 'ownerControlPlane.ts']
    .map(f => readFileSync(new URL(`../supabase/functions/_shared/${f}`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(edge, /rpc:\s*["']mcy_notify_purge_expired/, 'no Edge action calls the retention sweep');
  assert.doesNotMatch(edge, /resend|sendEmail|smtp/i, 'LC1a sends no email');
});
