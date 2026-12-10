import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { createTeacherCollaborationHandler } from '../supabase/functions/_shared/teacherCollaboration.ts';
import { liveProposalFailure, liveProposalStaffActions, liveProposalTeacherActions, liveProposalsOpen } from '../supabase/functions/_shared/liveProposals.ts';
import { cleanProposalText, hasLetterOrDigit, LIVE_PROPOSAL_DECLINE_CODES, LIVE_PROPOSAL_ERRORS, LIVE_PROPOSAL_LIMITS } from '../supabase/functions/_shared/liveProposalsContract.ts';

// LC2 part 2 Edge contract (plan 2026-12-11-lc2-proposals-backend). Fake rpc only: fixtures, not role, RLS, JWT or staging evidence.
// The SQL side is proven by tests/lc2-teacher-proposals-rehearsal.cjs (PGlite); the static checks below tie the two files together.
const STAGING = 'https://mhumbczqrzutdnraafhs.supabase.co';
const MIGRATION = readFileSync(new URL('../supabase/migrations/20261210105118_lc2_teacher_proposals.sql', import.meta.url), 'utf8');
const LC0 = readFileSync(new URL('../supabase/migrations/20261203141401_entitlements_and_cohorts.sql', import.meta.url), 'utf8');
const actor = '6c200000-0000-4000-8000-000000000001';
const other = '6c200000-0000-4000-8000-000000000002';
const proposal = '6c200000-0000-4000-8000-0000000000a1';
const cohort = '6c200000-0000-4000-8000-0000000000c1';
const T0 = '2026-12-10T08:00:00.123456+00:00';
const future = new Date(Date.now() + 14 * 86400e3).toISOString();
const ch = code => String.fromCodePoint(code);

function envOf({ live = true, proposals = true, collaboration = false, url = STAGING } = {}) {
  return name => name === 'SUPABASE_URL' ? url : name === 'MCY_LIVE_CLASSES_ENABLED' ? (live === true ? 'true' : live || undefined)
    : name === 'MCY_LIVE_TEACHER_PROPOSALS_ENABLED' ? (proposals === true ? 'true' : proposals || undefined)
    : name === 'MCY_TEACHER_COLLABORATION_ENABLED' ? (collaboration ? 'true' : 'false') : undefined;
}
const row = (over = {}) => ({ id: proposal, kind: 'group', title: 'Lớp sáng', course_item_id: 'course-t', course_title: 'Khoá T',
  desired_sessions: 8, desired_capacity: 12, planned_first_session_at: T0, duration_minutes: 60, status: 'pending', decline_reason_code: null,
  cohort_id: null, has_note: true, revision: 1, created_at: T0, updated_at: T0, closed_at: null, ...over });
const ownerRow = (over = {}) => row({ teacher_id: other, teacher_name: 'Cô T', note: 'Chỉ Owner đọc', ...over });
const settingsAnswer = { live_enabled: false, teacher_proposals_enabled: true, revision: 3, replayed: false };
const ownerRead = { enabled: false, role: 'owner', settings: { live_enabled: false, teacher_proposals_enabled: false, revision: 2 }, proposals: [ownerRow()] };
const teacherRead = { enabled: true, role: 'teacher', limits: { pending_max: 10, daily_writes_max: 20, pending: 1, writes_24h: 2 },
  courses: [{ item_id: 'course-t', title: 'Khoá T' }], proposals: [row()] };
// A plausible answer for each RPC, as the migration builds it.
function goodAnswer(name, args) {
  if (name === 'mcy_teacher_live_proposal_save' || name === 'mcy_teacher_live_proposal_withdraw') return { data: { ...row(), replayed: false }, error: null };
  if (name === 'mcy_owner_live_proposal_decide') return { data: args.p_decision === 'open'
    ? { ...ownerRow({ status: 'opened', cohort_id: cohort, closed_at: T0, revision: 2 }), cohort: { id: cohort, kind: 'group' }, replayed: false }
    : { ...ownerRow({ status: 'declined', decline_reason_code: args.p_reason_code, closed_at: T0, revision: 2 }), replayed: false }, error: null };
  if (name === 'mcy_owner_live_proposals_settings_set') return { data: settingsAnswer, error: null };
  if (name === 'mcy_live_proposals_read') return { data: ownerRead, error: null };
  return { data: null, error: { code: 'XX000', message: 'unexpected rpc' } };
}
function rpcOf(calls, answer = goodAnswer) {
  return async (name, args) => { calls.push({ name, args }); return typeof answer === 'function' ? answer(name, args) : answer; };
}
function ownerPlane(options = {}) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: envOf(options),
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() }; } };
}
function teacherPlane(options = {}) {
  const calls = [];
  const handler = createTeacherCollaborationHandler({
    env: envOf(options), readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: rpcOf(calls, options.rpc) } }),
  });
  return { calls, run: async (action, payload = {}) => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify({ action, payload }) }));
    return { status: r.status, body: await r.json() }; } };
}
const create = (over = {}) => ({ action: 'live_proposal_save', kind: 'group', title: 'Lớp sáng', courseItemId: 'course-t', note: 'Ghi chú',
  desiredSessions: 8, desiredCapacity: 12, plannedFirstSessionAt: future, durationMinutes: 60, idempotencyKey: 'prop-key-0001', expectedRevision: 0, ...over });
const validStaff = {
  live_proposal_save: create(),
  live_proposal_withdraw: { action: 'live_proposal_withdraw', proposalId: proposal, expectedRevision: 1 },
  live_proposals_read: { action: 'live_proposals_read', status: 'pending' },
  live_proposal_decide: { action: 'live_proposal_decide', proposalId: proposal, decision: 'open', maxLearners: 12, autoMaxDays: 120, expectedRevision: 1 },
  live_proposals_settings_set: { action: 'live_proposals_settings_set', enabled: true, expectedRevision: 2 },
};

test('both switches must be exactly "true" on staging; otherwise no RPC on either plane', async () => {
  assert.deepEqual(liveProposalStaffActions.sort(), Object.keys(validStaff).sort());
  for (const options of [{ proposals: false }, { proposals: 'TRUE' }, { proposals: '1' }, { proposals: ' true' }, { live: false }, { live: 'yes' },
    { url: 'https://other.invalid' }]) {
    assert.equal(liveProposalsOpen(envOf(options)), false, JSON.stringify(options));
    const o = ownerPlane(options);
    for (const [action, body] of Object.entries(validStaff)) {
      const r = await o.run(body);
      assert.equal(r.status, 404, action);
      assert.deepEqual(r.body, { error: options.url ? 'workspace_not_available' : 'live_proposals_unavailable' });
    }
    assert.equal(o.calls.length, 0);
    const t = teacherPlane(options);
    for (const action of liveProposalTeacherActions) {
      const r = await t.run(action, {});
      assert.equal(r.status, 404, action);
      // With LC0 closed (and collaboration off) the teacher plane is closed before the action is read.
      assert.deepEqual(r.body, { error: options.live === false || options.live === 'yes' || options.url ? 'collaboration_unavailable' : 'live_proposals_unavailable' });
    }
    assert.equal(t.calls.length, 0);
  }
  assert.equal(liveProposalsOpen(envOf()), true);
});

test('owner plane: each action calls one RPC with the JWT actor and exactly the migration argument names', async () => {
  const signatures = sqlSignatures();
  for (const [action, body] of Object.entries(validStaff)) {
    const o = ownerPlane();
    const r = await o.run(body);
    assert.equal(r.status, 200, `${action} ${JSON.stringify(r.body)}`);
    assert.equal(o.calls.length, 1);
    const { name, args } = o.calls[0];
    assert.ok(signatures[name], `${name} is a migration RPC`);
    assert.deepEqual(Object.keys(args).sort(), [...signatures[name]].sort(), name);
    assert.equal(args.p_actor, actor);
  }
  // Create: cleaned text, no proposal id, the key, revision 0.
  const o = ownerPlane();
  await o.run(create({ title: `${ch(0x200B)}  Lớp\tsáng${ch(0x202E)}\n`, note: `${ch(0xFEFF)}Dòng 1\r\nDòng 2${ch(0x07)} ` }));
  assert.deepEqual(o.calls[0].args, { p_actor: actor, p_proposal_id: null, p_kind: 'group', p_title: 'Lớp sáng', p_course_item_id: 'course-t',
    p_note: 'Dòng 1\nDòng 2', p_desired_sessions: 8, p_desired_capacity: 12, p_planned_first_session_at: future, p_duration_minutes: 60,
    p_idempotency_key: 'prop-key-0001', p_expected_revision: 0 });
  // Edit: a proposal id, no key; an absent note stays null (keep), '' is sent as '' (remove).
  const e = ownerPlane({ rpc: () => ({ data: { ...row({ revision: 2 }), replayed: false }, error: null }) });
  await e.run(create({ proposalId: proposal.toUpperCase(), idempotencyKey: undefined, note: undefined, expectedRevision: 1 }));
  await e.run(create({ proposalId: proposal, idempotencyKey: undefined, note: '  ', expectedRevision: 1 }));
  assert.equal(e.calls[0].args.p_proposal_id, proposal);
  assert.equal(e.calls[0].args.p_idempotency_key, null);
  assert.equal(e.calls[0].args.p_note, null);
  assert.equal(e.calls[1].args.p_note, '');
  // Decline: the reason code only.
  const d = ownerPlane();
  const r = await d.run({ action: 'live_proposal_decide', proposalId: proposal, decision: 'decline', reasonCode: 'capacity', expectedRevision: 1 });
  assert.equal(r.status, 200);
  assert.deepEqual(d.calls[0].args, { p_actor: actor, p_proposal_id: proposal, p_decision: 'decline', p_reason_code: 'capacity', p_max_learners: null,
    p_paid_sessions: null, p_auto_max_days: null, p_expected_revision: 1 });
});

test('teacher plane: snake_case payload, answer wrapped in result, three actions only', async () => {
  const t = teacherPlane({ rpc: (name) => name === 'mcy_live_proposals_read' ? { data: teacherRead, error: null } : { data: { ...row(), replayed: false }, error: null } });
  const saved = await t.run('live_proposal_save', { kind: 'pt_1_1', title: 'Kèm 1-1', course_item_id: 'course-t', desired_capacity: 1,
    planned_first_session_at: future, idempotency_key: 'prop-key-0002', expected_revision: 0 });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { result: { ...row(), replayed: false } });
  assert.deepEqual(t.calls[0].args, { p_actor: actor, p_proposal_id: null, p_kind: 'pt_1_1', p_title: 'Kèm 1-1', p_course_item_id: 'course-t', p_note: null,
    p_desired_sessions: null, p_desired_capacity: 1, p_planned_first_session_at: future, p_duration_minutes: null, p_idempotency_key: 'prop-key-0002',
    p_expected_revision: 0 });
  assert.equal((await t.run('live_proposal_withdraw', { proposal_id: proposal, expected_revision: 1 })).status, 200);
  assert.deepEqual((await t.run('live_proposals_read', {})).body, { result: teacherRead });
  assert.deepEqual(t.calls.map(c => c.name), ['mcy_teacher_live_proposal_save', 'mcy_teacher_live_proposal_withdraw', 'mcy_live_proposals_read']);
  // The Owner's actions are not teacher-plane actions; a camelCase or unknown field, or an identity field, is refused before any RPC.
  const before = t.calls.length;
  for (const action of ['live_proposal_decide', 'live_proposals_settings_set']) assert.deepEqual((await t.run(action, {})).body, { error: 'invalid_collaboration_request' });
  assert.deepEqual((await t.run('live_proposal_withdraw', { proposalId: proposal, expected_revision: 1 })).body, { error: 'invalid_request' });
  assert.deepEqual((await t.run('live_proposal_withdraw', { proposal_id: proposal, expected_revision: 1, teacher_id: other })).body, { error: 'invalid_request' });
  assert.deepEqual((await t.run('live_proposal_withdraw', { proposal_id: proposal, expected_revision: 1, actor_id: other })).body, { error: 'invalid_collaboration_request' });
  assert.deepEqual((await t.run('live_proposals_read', { status: 'pending', role: 'owner' })).body, { error: 'invalid_collaboration_request' });
  assert.equal(t.calls.length, before);
});

test('invalid input is refused with 400 before any RPC', async () => {
  const bad = [
    create({ teacherId: other }), create({ actorId: other }), create({ extra: 1 }),
    create({ kind: 'solo' }), create({ title: '' }), create({ title: `${ch(0x200B)}${ch(0x202E)} \n` }), create({ title: 'x'.repeat(121) }),
    // R3 finding 1: nothing visible left, or no letter or digit.
    create({ title: ch(0xA0).repeat(3) }), create({ title: `${ch(0x3164)}${ch(0x115F)}${ch(0xFFA0)}${ch(0x2800)}` }), create({ title: `${ch(0xE0041)}${ch(0xFE0F)}${ch(0x34F)}` }),
    create({ title: '!!!' }), create({ title: '...' }), create({ title: ch(0x1F9D8) }), create({ title: '★ — ★' }), create({ title: `${ch(0x2028)}-${ch(0x85)}` }),
    create({ title: 7 }), create({ title: 'a'.repeat(LIVE_PROPOSAL_LIMITS.rawTextMax + 1) }), create({ note: 'n'.repeat(301) }), create({ note: 'a\u0000b' }),
    create({ courseItemId: 'Course T' }), create({ courseItemId: '' }), create({ desiredSessions: 0 }), create({ desiredSessions: 201 }),
    create({ desiredSessions: 1.5 }), create({ desiredSessions: '8' }), create({ desiredCapacity: 0 }), create({ desiredCapacity: 501 }),
    create({ kind: 'pt_1_1', desiredCapacity: 2 }), create({ durationMinutes: 14 }), create({ durationMinutes: 241 }),
    create({ plannedFirstSessionAt: '2026-13-01' }), create({ plannedFirstSessionAt: '20 December' }), create({ plannedFirstSessionAt: '2026-12-20T10:00:00' }),
    create({ plannedFirstSessionAt: new Date(Date.now() + 367 * 86400e3).toISOString() }),
    // Impossible calendar dates and times pass Date.parse in some engines but Postgres raises 22008: refused here (R3 finding 3).
    ...['2027-02-30T10:00Z', '2027-02-29T10:00Z', '2027-04-31T10:00:00Z', '2027-01-01T24:00Z', '2027-01-01T10:60Z', '2027-01-01T10:00:60Z',
      '2027-00-10T10:00Z', '2027-01-00T10:00Z', '0000-01-01T10:00Z', '2027-01-01T10:00+15:00', '2027-01-01T10:00+07:60']
      .map(at => create({ plannedFirstSessionAt: at })),
    create({ idempotencyKey: 'short' }), create({ idempotencyKey: 'has space key' }), create({ idempotencyKey: undefined }),
    create({ proposalId: proposal }), create({ proposalId: 'not-a-uuid', idempotencyKey: undefined }), create({ expectedRevision: -1 }),
    create({ expectedRevision: '0' }), create({ expectedRevision: undefined }),
    { action: 'live_proposal_withdraw', proposalId: proposal }, { action: 'live_proposal_withdraw', proposalId: null, expectedRevision: 1 },
    { action: 'live_proposals_read', status: 'open' }, { action: 'live_proposals_read', teacherId: other },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'approve', expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'decline', expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'decline', reasonCode: 'too_busy', expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'decline', reasonCode: 'other', maxLearners: 3, expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'open', reasonCode: 'other', expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'open', teacherId: other, expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'open', autoMaxDays: 6, expectedRevision: 1 },
    { action: 'live_proposal_decide', proposalId: proposal, decision: 'open', maxLearners: 0, expectedRevision: 1 },
    { action: 'live_proposals_settings_set', enabled: 'true', expectedRevision: 2 }, { action: 'live_proposals_settings_set', enabled: true },
  ];
  const o = ownerPlane();
  for (const body of bad) assert.deepEqual(await o.run(body), { status: 400, body: { error: 'invalid_request' } }, JSON.stringify(body));
  assert.equal(o.calls.length, 0);
  // Real dates still pass unchanged (past dates too: SQL decides "not in the past"; an edit may keep a stored date).
  const good = ['2027-02-28T23:59:59.5+14:00', '2024-02-29T10:00Z', '2026-12-31T00:00-12:00', '2027-01-01T10:00:00.123456+07:00', future];
  const ok = ownerPlane();
  for (const at of good) assert.equal((await ok.run(create({ plannedFirstSessionAt: at }))).status, 200, at);
  assert.deepEqual(ok.calls.map(c => c.args.p_planned_first_session_at), good);
});

test('errors: only named reasons leave; unknown codes (including real 40001/40P01) are 503', async () => {
  const cases = [
    ['PT409', 'stale_revision', 409], ['PT409', 'proposal_closed', 409], ['PT409', 'idempotency_key_reused', 409], ['PT409', 'something_else', 409, 'live_conflict'],
    ['PT429', 'proposal_limit_reached', 429], ['PT429', 'entitlement_limit_reached', 429, 'live_limit_reached'],
    ['42501', 'teacher_required', 403], ['42501', 'teacher_proposals_disabled', 403], ['42501', 'owner_required', 403], ['42501', 'staff_required', 403],
    ['42501', 'account_blocked', 403], ['42501', 'actor_required', 403], ['42501', 'proposal_change_not_allowed', 403, 'live_access_denied'],
    ['22023', 'proposal_not_found', 404], ['22023', 'course_not_owned', 400], ['22023', 'course_not_reviewed', 400], ['22023', 'teacher_not_active', 400],
    ['22023', 'paid_sessions_required', 400], ['22023', 'auto_max_days_too_short', 400], ['22023', 'pt_1_1_max_is_one', 400], ['22023', 'course_not_found', 400],
    ['22023', 'invalid_request', 400], ['22023', 'raw database detail', 400, 'invalid_request'],
    // Outside save, a date error is not the caller's input: 503 (second review THAP-4).
    ['22007', 'invalid input syntax for type timestamp with time zone', 503, 'live_unavailable'],
    ['22008', 'date/time field value out of range', 503, 'live_unavailable'],
    ['40001', 'could not serialize', 503, 'live_unavailable'], ['40P01', 'deadlock', 503, 'live_unavailable'], ['23505', 'dup', 503, 'live_unavailable'],
    [undefined, undefined, 503, 'live_unavailable'],
  ];
  for (const [code, message, status, error = message] of cases) {
    assert.deepEqual(liveProposalFailure({ code, message }), { status, body: { error } }, `${code} ${message}`);
    const o = ownerPlane({ rpc: { data: null, error: { code, message } } });
    assert.deepEqual(await o.run(validStaff.live_proposal_withdraw), { status, body: { error } });
  }
  // The date backstop (22007/22008 -> 400) holds for save only, on both planes; every other action keeps 503.
  for (const code of ['22007', '22008']) {
    const err = { code, message: 'date problem' };
    assert.deepEqual(liveProposalFailure(err, true), { status: 400, body: { error: 'invalid_request' } });
    for (const [action, payload] of Object.entries(validStaff)) {
      const o = ownerPlane({ rpc: { data: null, error: err } });
      const expected = action === 'live_proposal_save' ? { status: 400, body: { error: 'invalid_request' } } : { status: 503, body: { error: 'live_unavailable' } };
      assert.deepEqual(await o.run(payload), expected, `${code} ${action}`);
    }
    const t = teacherPlane({ rpc: { data: null, error: err } });
    assert.deepEqual(await t.run('live_proposal_save', { kind: 'group', title: 'Lớp', course_item_id: 'course-t', idempotency_key: 'prop-key-0009',
      expected_revision: 0 }), { status: 400, body: { error: 'invalid_request' } });
    assert.deepEqual(await t.run('live_proposal_withdraw', { proposal_id: proposal, expected_revision: 1 }), { status: 503, body: { error: 'live_unavailable' } });
    assert.deepEqual(await t.run('live_proposals_read', {}), { status: 503, body: { error: 'live_unavailable' } });
  }
});

test('answers are checked: a note, a teacher id or an unexpected shape never reaches a teacher (503)', async () => {
  const teacherBad = [
    { ...row(), replayed: false, note: 'leak' }, { ...row(), replayed: false, teacher_id: other }, { ...row(), replayed: false, teacher_name: 'Cô T' },
    { ...row(), replayed: false, learner_email: 'x@example.test' }, { ...row(), replayed: false, cohort: { id: cohort } }, row(),
    { ...row({ status: 'declined' }), replayed: false }, { ...row({ cohort_id: cohort }), replayed: false }, { ...row({ closed_at: T0 }), replayed: false },
    { ...row({ title: 'x'.repeat(121) }), replayed: false }, { ...row({ revision: 0 }), replayed: false }, { ...row({ created_at: 'yesterday' }), replayed: false },
    null, [], 'ok',
  ];
  for (const data of teacherBad) {
    const o = ownerPlane({ rpc: { data, error: null } });
    assert.deepEqual(await o.run(validStaff.live_proposal_withdraw), { status: 503, body: { error: 'live_unavailable' } }, JSON.stringify(data));
    const t = teacherPlane({ rpc: { data, error: null } });
    assert.deepEqual(await t.run('live_proposal_withdraw', { proposal_id: proposal, expected_revision: 1 }), { status: 503, body: { error: 'live_unavailable' } });
  }
  const readBad = [
    { ...teacherRead, proposals: [ownerRow()] }, { enabled: false, role: 'teacher', proposals: [] }, { ...teacherRead, limits: { ...teacherRead.limits, pending_max: 11 } },
    { ...teacherRead, courses: [{ item_id: 'course-t', title: 'Khoá T', author_id: other }] }, { ...ownerRead, role: 'learner' },
    { ...ownerRead, proposals: [{ ...ownerRow(), learner_count: 3 }] }, { ...ownerRead, settings: { ...ownerRead.settings, secret: 1 } },
    { ...ownerRead, proposals: Array.from({ length: 201 }, () => ownerRow()) },
  ];
  for (const data of readBad) {
    const o = ownerPlane({ rpc: { data, error: null } });
    assert.equal((await o.run(validStaff.live_proposals_read)).status, 503, JSON.stringify(data).slice(0, 120));
  }
  for (const data of [teacherRead, { enabled: false, role: 'teacher' }, ownerRead, { ...ownerRead, proposals: [] }]) {
    const o = ownerPlane({ rpc: { data, error: null } });
    assert.deepEqual(await o.run(validStaff.live_proposals_read), { status: 200, body: data });
  }
  // Owner decide: the open answer carries the LC0 cohort with the same id; a different cohort is refused.
  const bad = ownerPlane({ rpc: { data: { ...ownerRow({ status: 'opened', cohort_id: cohort, closed_at: T0 }), cohort: { id: other }, replayed: false }, error: null } });
  assert.equal((await bad.run(validStaff.live_proposal_decide)).status, 503);
  const bad2 = ownerPlane({ rpc: { data: { ...settingsAnswer, note: 'x' }, error: null } });
  assert.equal((await bad2.run(validStaff.live_proposals_settings_set)).status, 503);
});

test('other owner-plane actions still reach their handlers (registration does not swallow them)', async () => {
  const o = ownerPlane({ rpc: { data: { cohorts: [] }, error: null } });
  const r = await o.run({ action: 'live_cohorts_read' });
  assert.notEqual(r.body.error, 'live_proposals_unavailable');
  assert.equal(o.calls.every(c => !c.name.includes('proposal')), true);
});

// ---- static contract: the Edge files and the migration agree -------------------------------------------------------------
function sqlSignatures() {
  const out = {};
  for (const m of MIGRATION.matchAll(/create function public\.(\w+)\(([\s\S]*?)\)\s*returns/g)) out[m[1]] = [...m[2].matchAll(/\b(p_\w+)\s+\w+/g)].map(x => x[1]);
  return out;
}
const body = (sql, name, stop = 'end $$;') => { const i = sql.indexOf(`create function ${name}(`); assert.ok(i >= 0, name); return sql.slice(i, sql.indexOf(stop, i)); };
const raised = text => [...text.matchAll(/errcode = '(\w+)', message = '(\w+)'/g)].map(m => [m[1], m[2]]);

test('static: RPC names, decline codes, limits, switch names and every raised error match the migration', () => {
  const sig = sqlSignatures();
  assert.deepEqual(Object.keys(sig).sort(), ['mcy_live_proposals_read', 'mcy_owner_live_proposal_decide', 'mcy_owner_live_proposals_settings_set',
    'mcy_teacher_live_proposal_save', 'mcy_teacher_live_proposal_withdraw']);
  for (const args of Object.values(sig)) assert.equal(args[0], 'p_actor');
  const table = MIGRATION.match(/decline_reason_code text check \(decline_reason_code in \(([^)]*)\)\)/)[1];
  assert.deepEqual([...table.matchAll(/'(\w+)'/g)].map(m => m[1]), [...LIVE_PROPOSAL_DECLINE_CODES]);
  const decide = body(MIGRATION, 'public.mcy_owner_live_proposal_decide');
  assert.ok(decide.includes(`p_reason_code not in (${LIVE_PROPOSAL_DECLINE_CODES.map(c => `'${c}'`).join(', ')})`));
  assert.match(MIGRATION, new RegExp(`'pending_max', ${LIVE_PROPOSAL_LIMITS.pendingMax}, 'daily_writes_max', ${LIVE_PROPOSAL_LIMITS.dailyWritesMax}`));
  assert.match(body(MIGRATION, 'public.mcy_teacher_live_proposal_save'), new RegExp(`>= ${LIVE_PROPOSAL_LIMITS.pendingMax}\\b[\\s\\S]*>= ${LIVE_PROPOSAL_LIMITS.dailyWritesMax}\\b`));
  assert.match(MIGRATION, /char_length\(note\) between 1 and 300/);
  assert.match(MIGRATION, /char_length\(btrim\(title\)\) between 1 and 120/);
  assert.match(MIGRATION, /interval '366 days'/);
  assert.match(MIGRATION, /teacher_proposals_enabled boolean not null default false/);
  const edge = readFileSync(new URL('../supabase/functions/_shared/liveProposals.ts', import.meta.url), 'utf8');
  assert.match(edge, /env\("MCY_LIVE_TEACHER_PROPOSALS_ENABLED"\) === "true"/);
  for (const name of Object.keys(sig)) assert.ok(edge.includes(`"${name}"`), name);

  // Every (code, reason) a proposal RPC can raise, directly, through its helpers, or through the LC0 functions it calls on that path,
  // maps to a named answer (never 503).
  const pairs = [
    ...raised(MIGRATION.slice(MIGRATION.indexOf('-- 3. Private helpers'), MIGRATION.indexOf('-- 7. Privileges'))),
    ...[...body(MIGRATION, 'private.mcy_live_proposal_course_error', '$$;\n').matchAll(/then '(\w+)'/g)].map(m => ['22023', m[1]]),
    ...raised(body(LC0, 'private.mcy_live_actor')), ...raised(body(LC0, 'private.mcy_live_require_owner')),
    // LC0 cohort_save, create path only (p_cohort_id null), which is the only way the decide RPC calls it.
    ...raised(body(LC0, 'public.mcy_owner_live_cohort_save', 'select * into c from private.mcy_live_cohorts where id = p_cohort_id')),
  ];
  assert.ok(pairs.length >= 25, `found ${pairs.length} raised errors`);
  for (const [code, message] of pairs) {
    const answer = liveProposalFailure({ code, message });
    assert.notEqual(answer.status, 503, `${code} ${message}`);
    assert.equal(answer.body.error, message, `${code} ${message} keeps its name`);
  }
  const named = new Set(Object.values(LIVE_PROPOSAL_ERRORS).flat());
  for (const [, message] of pairs) assert.ok(named.has(message), message);
});

test('static: Edge cleaning uses the same four character classes as the SQL rule (full SQL comparison runs in the PGlite rehearsal)', () => {
  // In order: dropped, line breaks -> LF, spaces (multi-line), spaces (one line). Postgres writes astral escapes as \U000XXXXX.
  const sqlClasses = [...body(MIGRATION, 'private.mcy_live_clean_text', '$$;\n').matchAll(/'\[([^\]]*)\]'/g)]
    .map(m => m[1].replace(/\\U000([0-9A-F]{5})/g, '\\u{$1}'));
  const edge = readFileSync(new URL('../supabase/functions/_shared/liveProposalsContract.ts', import.meta.url), 'utf8');
  const edgeClass = name => edge.match(new RegExp(`const ${name} = \\/\\[([^\\]]*)\\]\\/gu?;`))[1];
  assert.deepEqual(sqlClasses, ['INVISIBLE', 'LINE_BREAKS', 'SPACES', 'SPACES_ONE_LINE'].map(edgeClass));
  // Titles need a letter or digit in both layers, and the table refuses one without.
  assert.match(body(MIGRATION, 'public.mcy_teacher_live_proposal_save'), /v_title !~ '\[\[:alnum:\]\]'/);
  assert.match(MIGRATION, /title text not null check \(char_length\(btrim\(title\)\) between 1 and 120 and title ~ '\[\[:alnum:\]\]' and title is nfc normalized\)/);
  assert.match(MIGRATION, /note text check \(note is null or \(char_length\(note\) between 1 and 300 and note is nfc normalized\)\)/);
  // Second review THAP-2: letter-numbers (\p{Nl}) are not letters or digits, as under ICU on staging.
  assert.match(edge, /const LETTER_OR_DIGIT = \/\[\\p\{L\}\\p\{Nd\}\]\/u;/);
  for (const t of ['Lớp', 'Ở', '1', '١٢', '日本', 'ß']) assert.equal(hasLetterOrDigit(t), true, t);
  for (const t of [ch(0x2160), ch(0x216B), ch(0x3007), '²', '½', '!!!', ch(0x1F9D8)]) assert.equal(hasLetterOrDigit(t), false, t);
  // THAP-3: NFC on both sides, after the drops and before the trim; the hash takes the exact numeric epoch (THAP-1).
  const clean = body(MIGRATION, 'private.mcy_live_clean_text', '$$;\n');
  assert.match(clean, /pg_catalog\.btrim\(pg_catalog\.normalize\(pg_catalog\.regexp_replace\(/);
  assert.match(clean, /' ', 'g'\), 'NFC'\), E' \\n'\)/);
  assert.match(edge, /\.replace\(multiline \? SPACES : SPACES_ONE_LINE, " "\)\s*\.normalize\("NFC"\)\.replace\(\/\^\[ \\n\]\+\/, ""\)/);
  const saveSql = body(MIGRATION, 'public.mcy_teacher_live_proposal_save');
  assert.match(saveSql, /pg_catalog\.extract\('epoch', p_planned_first_session_at\)/);
  assert.equal(/date_part\s*\(/.test(saveSql), false, 'no float epoch in the request hash');
  // The source files hold escapes, never the invisible or special-space characters themselves.
  const proposals = readFileSync(new URL('../supabase/functions/_shared/liveProposals.ts', import.meta.url), 'utf8');
  const literal = /[\u0085\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F-\u2069\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/u;
  for (const text of [MIGRATION, edge, proposals]) assert.equal(literal.test(text), false);
  assert.equal(cleanProposalText(` \n${ch(0x200B)}a\r\n\tb${ch(0x2066)}\n `, true), 'a\n b');
  assert.equal(cleanProposalText(` \n${ch(0x200B)}a\r\n\tb${ch(0x2066)}\n `, false), 'a  b');
  // R3 finding 1: NBSP and other spaces become a plain space (then trimmed); NEL/LS/PS are line breaks; fillers, braille blank,
  // variation selectors, the grapheme joiner and tag characters are dropped.
  assert.equal(cleanProposalText(`${ch(0xA0)}x${ch(0x3000)}y${ch(0x202F)}`, false), 'x y');
  for (const c of [0x85, 0x2028, 0x2029]) {
    assert.equal(cleanProposalText(`a${ch(c)}b`, false), 'a b');
    assert.equal(cleanProposalText(`a${ch(c)}b`, true), 'a\nb');
  }
  for (const c of [0x34F, 0x115F, 0x1160, 0x2800, 0x3164, 0xFE00, 0xFE0F, 0xFFA0, 0xE0000, 0xE0041, 0xE007F, 0xE0100, 0xE01EF]) {
    assert.equal(cleanProposalText(`${ch(c)}x${ch(c)}y${ch(c)}`, false), 'xy', c.toString(16));
  }
  for (const c of [0x84, 0x86]) assert.equal(cleanProposalText(`x${ch(c)}`, false), 'x', c.toString(16));
  // Neighbours just outside the ranges stay.
  for (const c of [0x2801, 0xE0080, 0xE01F0, 0x1F9D8]) assert.equal(cleanProposalText(`x${ch(c)}`, false), `x${ch(c)}`, c.toString(16));
  // NFD Vietnamese becomes NFC; a dropped grapheme joiner no longer blocks the composition.
  const nfd = 'Lớp tối'.normalize('NFD');
  assert.notEqual(nfd, 'Lớp tối'.normalize('NFC'));
  assert.equal(cleanProposalText(nfd, false), 'Lớp tối'.normalize('NFC'));
  assert.equal(cleanProposalText(`o${ch(0x34F)}${ch(0x301)}`, false), ch(0xF3));
});

test('NFC: decomposed Vietnamese is sent composed, and the 120 limit counts NFC code points', async () => {
  const o = ownerPlane();
  const nfc = 'ớ'.normalize('NFC').repeat(LIVE_PROPOSAL_LIMITS.titleMax);
  const nfd = nfc.normalize('NFD');
  assert.equal(Array.from(nfd).length, 3 * LIVE_PROPOSAL_LIMITS.titleMax);
  assert.equal((await o.run(create({ title: nfd }))).status, 200);
  assert.equal(o.calls[0].args.p_title, nfc);
  await o.run(create({ title: 'Lớp sáng'.normalize('NFD'), note: 'Ghi chú'.normalize('NFD') }));
  assert.equal(o.calls[1].args.p_title, 'Lớp sáng'.normalize('NFC'));
  assert.equal(o.calls[1].args.p_note, 'Ghi chú'.normalize('NFC'));
  assert.deepEqual(await o.run(create({ title: `${nfd}${'ớ'.normalize('NFD')}` })), { status: 400, body: { error: 'invalid_request' } });
  assert.deepEqual(await o.run(create({ title: ch(0x216B) })), { status: 400, body: { error: 'invalid_request' } });
  assert.deepEqual(await o.run(create({ title: ch(0x3007).repeat(2) })), { status: 400, body: { error: 'invalid_request' } });
  assert.equal(o.calls.length, 2);
});
