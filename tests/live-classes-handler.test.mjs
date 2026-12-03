import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { createTeacherCollaborationHandler } from '../supabase/functions/_shared/teacherCollaboration.ts';
import { liveFailure, liveStaffActions } from '../supabase/functions/_shared/liveClasses.ts';

// LC0 Edge contract (plan 2026-12-04-lc0-backend). Fake rpc only: fixtures, not role, RLS, JWT or staging evidence.
const STAGING = 'https://mhumbczqrzutdnraafhs.supabase.co';
const actor = '6c000000-0000-4000-8000-000000000001';
const learner = '6c000000-0000-4000-8000-000000000002';
const teacher = '6c000000-0000-4000-8000-000000000003';
const cohort = '6c000000-0000-4000-8000-0000000000c1';
const session = '6c000000-0000-4000-8000-0000000000a1';
const entitlement = '6c000000-0000-4000-8000-0000000000e1';
const later = '2026-12-20T10:00:00Z';

function envOf({ live = true, collaboration = false, url = STAGING } = {}) {
  return name => name === 'SUPABASE_URL' ? url : name === 'MCY_LIVE_CLASSES_ENABLED' ? (live ? 'true' : undefined)
    : name === 'MCY_TEACHER_COLLABORATION_ENABLED' ? (collaboration ? 'true' : 'false') : undefined;
}
function rpcOf(calls, answer) {
  return async (name, args) => { calls.push({ name, args }); const out = typeof answer === 'function' ? answer(name, args) : answer; return out ?? { data: { ok: true, saved: true }, error: null }; };
}
function owner(options = {}) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: envOf(options),
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json(), headers: r.headers }; } };
}
function learnerEdge(options = {}) {
  const calls = [];
  const handler = createTeacherCollaborationHandler({
    env: envOf(options), readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: learner, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
  });
  return { calls, run: async (action, payload = {}) => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify({ action, payload }) }));
    return { status: r.status, body: await r.json() }; } };
}
const grantBody = (over = {}) => ({ action: 'live_entitlement_grant', userId: learner, subjectKind: 'cohort', subjectRef: cohort,
  validUntilMode: 'auto', reasonCode: 'bank_transfer', idempotencyKey: 'grant-key-0001', ...over });

test('the env switch is off by default and only opens on staging: no RPC otherwise', async () => {
  for (const options of [{ live: false }, { url: 'https://other.invalid' }]) {
    const s = owner(options);
    for (const action of liveStaffActions) {
      const r = await s.run({ action });
      assert.equal(r.status, 404, action);
      // Off staging the whole owner plane is closed first (workspace_not_available).
      assert.deepEqual(r.body, { error: options.url ? 'workspace_not_available' : 'live_classes_unavailable' });
    }
    assert.equal(s.calls.length, 0);
    const l = learnerEdge(options);
    for (const action of ['live_my_entitlements', 'live_meeting_link', 'admin_enrollment']) assert.equal((await l.run(action, {})).status, 404);
    assert.equal(l.calls.length, 0);
  }
});

test('the actor always comes from the verified token and every staff action maps to one reviewed RPC', async () => {
  const bodies = {
    live_settings_set: { enabled: true, linkOpenBeforeMinutes: 15, expectedRevision: 0 },
    live_cohort_save: { kind: 'group', title: 'Nhóm sáng', teacherId: teacher, status: 'open', expectedRevision: 0 },
    live_entitlement_grant: grantBody(),
    live_entitlement_update: { entitlementId: entitlement, validUntilMode: 'date', validUntil: later, reasonCode: 'extension', expectedRevision: 1 },
    live_entitlement_revoke: { entitlementId: entitlement, reasonCode: 'refund', note: '', expectedRevision: 2 },
    live_entitlements_read: { cohortId: cohort },
    live_audit_read: { limit: 50 },
    live_session_save: { cohortId: cohort, startsAt: later, durationMinutes: 60, meetingUrl: 'https://meet.example.test/abc', expectedRevision: 0 },
    live_session_set_status: { sessionId: session, status: 'cancelled', reason: 'Giảng viên ốm', expectedRevision: 1 },
    live_staff_read: {},
    live_meeting_link: { sessionId: session },
  };
  const rpcs = {
    live_settings_set: 'mcy_owner_live_settings_set', live_cohort_save: 'mcy_owner_live_cohort_save', live_entitlement_grant: 'mcy_owner_entitlement_grant',
    live_entitlement_update: 'mcy_owner_entitlement_update', live_entitlement_revoke: 'mcy_owner_entitlement_revoke',
    live_entitlements_read: 'mcy_owner_entitlements_read', live_audit_read: 'mcy_owner_live_audit_read', live_session_save: 'mcy_live_session_save',
    live_session_set_status: 'mcy_live_session_set_status', live_staff_read: 'mcy_live_staff_read', live_meeting_link: 'mcy_live_meeting_link',
  };
  assert.deepEqual(Object.keys(bodies).sort(), [...liveStaffActions].sort());
  for (const [action, fields] of Object.entries(bodies)) {
    const s = owner({ rpc: { data: { ok: true, meeting_url: 'https://meet.example.test/abc', id: 'x' }, error: null } });
    const r = await s.run({ action, ...fields });
    assert.equal(r.status, 200, action);
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].name, rpcs[action]);
    assert.equal(s.calls[0].args.p_actor, actor);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
});

test('arguments reach SQL with the exact parameter names and defaults', async () => {
  const s = owner();
  await s.run(grantBody({ note: 'Chuyển khoản 12/12' }));
  assert.deepEqual(s.calls[0].args, { p_actor: actor, p_user_id: learner, p_subject_kind: 'cohort', p_subject_ref: cohort, p_source: 'owner_grant',
    p_valid_from: null, p_valid_until_mode: 'auto', p_valid_until: null, p_reason_code: 'bank_transfer', p_note: 'Chuyển khoản 12/12',
    p_idempotency_key: 'grant-key-0001' });
  await s.run({ action: 'live_settings_set', enabled: false, expectedRevision: 3 });
  assert.deepEqual(s.calls[1].args, { p_actor: actor, p_enabled: false, p_teacher_sharing_version: null, p_link_open_before_minutes: null,
    p_link_close_after_minutes: null, p_owner_grant_daily_limit: null, p_link_read_daily_limit: null, p_expected_revision: 3 });
  await s.run({ action: 'live_session_save', sessionId: session, startsAt: later, durationMinutes: 45, reason: 'Đổi lịch', expectedRevision: 2 });
  assert.deepEqual(s.calls[2].args, { p_actor: actor, p_session_id: session, p_cohort_id: null, p_starts_at: later, p_duration_minutes: 45,
    p_meeting_url: null, p_reason: 'Đổi lịch', p_expected_revision: 2 });
});

test('bad shapes, unknown keys and client-chosen actors are refused before any RPC', async () => {
  const bad = [
    { action: 'live_staff_read', actor: learner },
    { action: 'live_meeting_link', sessionId: 'not-a-uuid' },
    { action: 'live_meeting_link' },
    { action: 'live_settings_set', enabled: 'true', expectedRevision: 0 },
    { action: 'live_settings_set', enabled: true, linkOpenBeforeMinutes: 121, expectedRevision: 0 },
    { action: 'live_settings_set', enabled: true, linkCloseAfterMinutes: -1, expectedRevision: 0 },
    { action: 'live_settings_set', enabled: true, linkReadDailyLimit: 1.5, expectedRevision: 0 },
    grantBody({ reasonCode: 'because' }),
    grantBody({ reasonCode: 'Nguyễn Văn A trả tiền' }),
    grantBody({ note: 'x'.repeat(301) }),
    grantBody({ validUntilMode: 'date' }),
    grantBody({ validUntilMode: 'none', validUntil: later }),
    grantBody({ subjectKind: 'course', subjectRef: 'course-1', validUntilMode: 'auto' }),
    grantBody({ subjectRef: 'not-a-uuid' }),
    grantBody({ source: 'play' }),
    grantBody({ idempotencyKey: 'short' }),
    grantBody({ validFrom: '20/12/2026' }),
    grantBody({ p_actor: learner }),
    { action: 'live_entitlement_update', entitlementId: entitlement, validUntilMode: 'auto', reasonCode: 'extension' },
    { action: 'live_entitlement_revoke', entitlementId: entitlement, reasonCode: 'refund', expectedRevision: -1 },
    { action: 'live_cohort_save', kind: 'private', title: 'x', teacherId: teacher, status: 'open', expectedRevision: 0 },
    { action: 'live_cohort_save', kind: 'group', title: 'x'.repeat(121), teacherId: teacher, status: 'open', expectedRevision: 0 },
    { action: 'live_cohort_save', kind: 'pt_1_1', title: 'x', teacherId: teacher, paidSessions: 0, status: 'open', expectedRevision: 0 },
    { action: 'live_cohort_save', kind: 'pt_1_1', title: 'x', teacherId: teacher, paidSessions: 4.5, status: 'open', expectedRevision: 0 },
    { action: 'live_cohort_save', kind: 'group', title: 'x', teacherId: teacher, autoMaxDays: 401, status: 'open', expectedRevision: 0 },
    { action: 'live_cohort_save', kind: 'group', title: 'x', teacherId: teacher, autoMaxDays: 6, status: 'open', expectedRevision: 0 },
    { action: 'live_session_save', startsAt: later, durationMinutes: 60, expectedRevision: 0 },
    { action: 'live_session_save', cohortId: cohort, startsAt: later, durationMinutes: 241, expectedRevision: 0 },
    { action: 'live_session_save', cohortId: cohort, startsAt: later, durationMinutes: 60, meetingUrl: 'javascript:alert(1)', expectedRevision: 0 },
    { action: 'live_session_save', cohortId: cohort, startsAt: later, durationMinutes: 60, meetingUrl: 'http://meet.example.test', expectedRevision: 0 },
    { action: 'live_session_set_status', sessionId: session, status: 'scheduled', expectedRevision: 0 },
    { action: 'live_audit_read', limit: 501 },
  ];
  for (const body of bad) {
    const s = owner();
    const r = await s.run(body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.deepEqual(r.body, { error: 'invalid_request' });
    assert.equal(s.calls.length, 0, JSON.stringify(body));
  }
  // Removing a link ('') and clearing a note ('') are valid requests.
  const s = owner();
  assert.equal((await s.run({ action: 'live_session_save', sessionId: session, startsAt: later, durationMinutes: 60, meetingUrl: '', expectedRevision: 1 })).status, 200);
  assert.equal(s.calls[0].args.p_meeting_url, '');
});

test('errors leave the Edge as named codes only; rule (a) carries the 24-hour notice', async () => {
  const cases = [
    [{ code: 'PT409', message: 'teacher_notice_24h' }, 409, { error: 'teacher_notice_24h', notice_hours: 24 }],
    [{ code: 'PT409', message: 'session_overlap' }, 409, { error: 'session_overlap' }],
    [{ code: 'PT409', message: 'stale_revision' }, 409, { error: 'stale_revision' }],
    [{ code: 'PT409', message: 'something private' }, 409, { error: 'live_conflict' }],
    [{ code: 'PT429', message: 'link_limit_reached' }, 429, { error: 'link_limit_reached' }],
    [{ code: 'PT429', message: 'entitlement_limit_reached' }, 429, { error: 'entitlement_limit_reached' }],
    [{ code: '42501', message: 'owner_required' }, 403, { error: 'owner_required' }],
    [{ code: '42501', message: 'account_blocked' }, 403, { error: 'account_blocked' }],
    [{ code: '42501', message: 'permission denied for table mcy_entitlements' }, 403, { error: 'live_access_denied' }],
    [{ code: '22023', message: 'session_not_found' }, 404, { error: 'session_not_found' }],
    [{ code: '22023', message: 'schedule_required' }, 400, { error: 'schedule_required' }],
    [{ code: '22023', message: 'value 7 for column secret' }, 400, { error: 'invalid_request' }],
    [{ code: '40001', message: 'could not serialize access' }, 503, { error: 'live_unavailable' }],
    [{ code: 'XX000', message: 'internal' }, 503, { error: 'live_unavailable' }],
  ];
  for (const [error, status, body] of cases) {
    assert.deepEqual(liveFailure(error), { status, body });
    const s = owner({ rpc: { data: null, error } });
    const r = await s.run({ action: 'live_staff_read' });
    assert.equal(r.status, status);
    assert.deepEqual(r.body, body);
    assert.equal(s.calls.length, 1, 'no retry');
  }
});

test('meeting link: refusals keep their audit row (answer, not exception) and never leak a link or another session', async () => {
  const answers = [
    [{ ok: false, error: 'meeting_link_not_allowed' }, 403, { error: 'meeting_link_not_allowed' }],
    [{ ok: false, error: 'session_closed' }, 409, { error: 'session_closed' }],
    [{ ok: false, error: 'meeting_link_missing' }, 409, { error: 'meeting_link_missing' }],
    [{ ok: false, error: 'meeting_link_not_open', session_id: session, opens_at: '2026-12-20T09:45:00Z', closes_at: '2026-12-20T11:30:00Z' }, 409,
      { error: 'meeting_link_not_open', session_id: session, opens_at: '2026-12-20T09:45:00Z', closes_at: '2026-12-20T11:30:00Z' }],
    [{ ok: false, error: 'meeting_link_closed', session_id: session, opens_at: 'a', closes_at: 'b', meeting_url: 'https://leak.invalid' }, 409,
      { error: 'meeting_link_closed', session_id: session, opens_at: 'a', closes_at: 'b' }],
    [{ ok: false, error: 'link_limit_reached', session_id: session, meeting_url: 'https://leak.invalid' }, 429, { error: 'link_limit_reached' }],
    [{ ok: false, error: 'unexpected', meeting_url: 'https://leak.invalid' }, 403, { error: 'meeting_link_not_allowed' }],
    [{ ok: true, meeting_url: 'javascript:alert(1)' }, 503, { error: 'live_unavailable' }],
  ];
  for (const [data, status, body] of answers) {
    const s = owner({ rpc: { data, error: null } });
    const r = await s.run({ action: 'live_meeting_link', sessionId: session });
    assert.equal(r.status, status, JSON.stringify(data));
    assert.deepEqual(r.body, body);
    const l = learnerEdge({ rpc: { data, error: null } });
    const lr = await l.run('live_meeting_link', { session_id: session });
    assert.equal(lr.status, status);
    assert.deepEqual(lr.body, body);
    assert.equal(l.calls[0].args.p_actor, learner);
  }
  const ok = { ok: true, session_id: session, starts_at: later, duration_minutes: 60, opens_at: 'a', closes_at: 'b', meeting_url: 'https://meet.example.test/x' };
  const l = learnerEdge({ rpc: { data: ok, error: null } });
  const r = await l.run('live_meeting_link', { session_id: session });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { result: { session_id: session, starts_at: later, duration_minutes: 60, opens_at: 'a', closes_at: 'b', meeting_url: 'https://meet.example.test/x' } });
});

test('learner Edge: own entitlements only, gated by the live switch even when collaboration is off', async () => {
  const l = learnerEdge({ rpc: { data: { enabled: true, entitlements: [] }, error: null } });
  const r = await l.run('live_my_entitlements');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { result: { enabled: true, entitlements: [] } });
  assert.deepEqual(l.calls, [{ name: 'mcy_my_entitlements', args: { p_actor: learner } }]);
  for (const [action, payload] of [['live_my_entitlements', { learner_id: learner }], ['live_meeting_link', { session_id: session, learner_id: learner }],
    ['live_meeting_link', { session_id: 'x' }]]) {
    const s = learnerEdge();
    assert.equal((await s.run(action, payload)).status, 400);
    assert.equal(s.calls.length, 0);
  }
  // Live switch on, collaboration off: the candidate dispatch stays closed.
  const c = learnerEdge();
  assert.equal((await c.run('workspace')).status, 404);
  assert.equal(c.calls.length, 0);
});

test('admin_enrollment now writes F0 cohort entitlements; the old candidate payload is refused', async () => {
  const s = learnerEdge();
  await s.run('admin_enrollment', { op: 'grant', learner_id: teacher, cohort_id: cohort, valid_until_mode: 'auto', reason_code: 'pilot_free',
    idempotency_key: 'enrol-key-0001' });
  await s.run('admin_enrollment', { op: 'extend', enrollment_id: entitlement, valid_until_mode: 'date', valid_until: later, reason_code: 'extension',
    note: 'Học bù', expected_revision: 1 });
  await s.run('admin_enrollment', { op: 'revoke', enrollment_id: entitlement, reason_code: 'learner_request', expected_revision: 2 });
  assert.deepEqual(s.calls.map(c => c.name), ['mcy_owner_entitlement_grant', 'mcy_owner_entitlement_update', 'mcy_owner_entitlement_revoke']);
  assert.equal(s.calls[0].args.p_subject_kind, 'cohort');
  assert.equal(s.calls[0].args.p_subject_ref, cohort);
  assert.equal(s.calls[0].args.p_user_id, teacher);
  assert.equal(s.calls.every(c => c.args.p_actor === learner), true, 'actor is the caller; SQL refuses a non-Owner');
  assert.equal(s.calls.some(c => c.name === 'mcy_collaboration_dispatch'), false);
  for (const payload of [
    { teacher_id: teacher, learner_id: learner, learner_label: 'Fictional', course_version_id: cohort, status: 'active' },
    { op: 'grant', learner_id: learner, cohort_id: cohort, valid_until_mode: 'auto', reason_code: 'pilot_free', idempotency_key: 'enrol-key-0002', learner_label: 'x' },
    { op: 'extend', enrollment_id: entitlement, valid_until_mode: 'none', reason_code: 'extension', expected_generation: 1 },
    { op: 'delete', enrollment_id: entitlement },
  ]) {
    const x = learnerEdge();
    assert.equal((await x.run('admin_enrollment', payload)).status, 400, JSON.stringify(payload));
    assert.equal(x.calls.length, 0);
  }
  const denied = learnerEdge({ rpc: { data: null, error: { code: '42501', message: 'owner_required' } } });
  const r = await denied.run('admin_enrollment', { op: 'revoke', enrollment_id: entitlement, reason_code: 'refund', expected_revision: 0 });
  assert.equal(r.status, 403);
  assert.deepEqual(r.body, { error: 'owner_required' });
});
