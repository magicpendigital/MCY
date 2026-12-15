import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { createTeacherCollaborationHandler } from '../supabase/functions/_shared/teacherCollaboration.ts';
import { liveFailure } from '../supabase/functions/_shared/liveClasses.ts';
import { teacherDeletionFailure, teacherDeletionOpen, teacherDeletionStaffActions, teacherDeletionTeacherActions } from '../supabase/functions/_shared/teacherDeletion.ts';
import { TEACHER_DELETION_CONFIRMATION, TEACHER_DELETION_ERRORS, TEACHER_DELETION_REFUSE_CODES, LEGACY_BLOCKER_KEYS, isDeletionContentList } from '../supabase/functions/_shared/teacherDeletionContract.ts';

// LC3 backend Edge contract (plan 2026-12-05-lc3-teacher-deletion-request). Fake rpc only: fixtures, not role, RLS, JWT or staging evidence.
// The SQL side is proven by tests/teacher-deletion-rehearsal.cjs (PGlite); the static checks below tie the two files together.
const STAGING = 'https://mhumbczqrzutdnraafhs.supabase.co';
const MIGRATION = readFileSync(new URL('../supabase/migrations/20261210163215_teacher_deletion_requests.sql', import.meta.url), 'utf8');
// LC3d (plan 2026-12-12-lc3d-backend-r3): the Owner's content list, migration applied to staging 12/12/2026 (remote version 20261211190055).
const LIST_MIGRATION = readFileSync(new URL('../supabase/migrations/20261211190055_lc3d_owner_teacher_content_list.sql', import.meta.url), 'utf8');
const actor = '3c000000-0000-4000-8000-000000000001';
const request = '3c000000-0000-4000-8000-0000000000a1';
const cohort = '3c000000-0000-4000-8000-0000000000c1';
const teacher = '3c000000-0000-4000-8000-000000000002';
const T0 = '2026-12-10T08:00:00.123456+00:00';

function envOf({ live = true, deletion = true, collaboration = false, url = STAGING } = {}) {
  return name => name === 'SUPABASE_URL' ? url : name === 'MCY_LIVE_CLASSES_ENABLED' ? (live === true ? 'true' : live || undefined)
    : name === 'MCY_LIVE_TEACHER_DELETION_ENABLED' ? (deletion === true ? 'true' : deletion || undefined)
    : name === 'MCY_TEACHER_COLLABORATION_ENABLED' ? (collaboration ? 'true' : 'false') : undefined;
}
const reqRow = (over = {}) => ({ id: request, request_code: 'XOA-1A2B3C', status: 'submitted', submitted_at: T0, decided_at: null, executed_step: 0,
  revision: 1, refuse_reason_code: null, ...over });
const ownerReq = (over = {}) => reqRow({ last_error_code: null, teacher_name: 'Cô T', refuse_note: 'Ghi chú riêng', counts_at_approval: null, ...over });
const legacy = Object.fromEntries(LEGACY_BLOCKER_KEYS.map(k => [k, 0]));
const counts = (over = {}) => ({ open_cohorts: 0, pending_proposals: 0, open_cohort_learners: 0, cancelled_cohorts: 1, cancelled_learners: 2, finished_cohorts: 1, legacy, legacy_total: 0,
  blockers: 0, items: 5, visible_items: 3, ...over });
// Round 5: the teacher read carries the blocker numbers (an open class and a pending proposal here) so a screen can say "hoàn thành lớp trước khi xóa".
const teacherRead = { ok: true, request: reqRow(), blockers: { open_cohorts: 1, pending_proposals: 1, other: 0, total: 2 },
  cohorts: [{ id: cohort, title: 'Lớp T', kind: 'group', status: 'open', intake_open: true, revision: 2, learners: 4 }], items: 5, visible_items: 3 };
// LC3d: one page of the Owner's content list, as migration 20261211190055 builds it (a course with one own lesson, a reading unit).
const row = (id, over = {}) => ({ item_id: id, kind: 'video_lesson', title: `Bài ${id}`, latest_seq: 2, latest_status: 'submitted', latest_decision: 'pending',
  approved_seq: 1, shown_seq: 1, learner_visible: true, visible: true, ...over });
const contentPage = (over = {}) => ({ ok: true, request_id: request, open: true,
  rows: [row('course-t', { kind: 'course_group', title: 'Khóa T', latest_seq: 1, latest_decision: 'approved', lessons: [row('vid-a')], other_lessons: 2 }),
    row('read-t', { kind: 'reading_unit', latest_seq: 1, latest_decision: null, approved_seq: null, shown_seq: null, learner_visible: false, visible: false })],
  next_cursor: null, transferred: [{ item_id: 'vid-z', kind: 'video_lesson', title: 'Bài đã chuyển', to: 'mcy', at: T0 }],
  summary: { courses: 1, lessons: 1, reading_units: 1, visible: 2, hidden: 1, pending_review: 1, transferred: 1 }, ...over });
// A plausible answer for each RPC, as the migration builds it.
function goodAnswer(name, args) {
  switch (name) {
    case 'mcy_teacher_deletion_request_submit': return { data: { ok: true, request: reqRow() }, error: null };
    case 'mcy_teacher_deletion_request_withdraw': return { data: { ok: true, request: reqRow({ status: 'withdrawn', decided_at: T0, revision: 2 }) }, error: null };
    case 'mcy_teacher_deletion_request_read': return { data: teacherRead, error: null };
    case 'mcy_teacher_content_hide': return { data: { ok: true, hidden: args.p_item_ids.length, already_hidden: 0 }, error: null };
    case 'mcy_teacher_live_cohort_stop_intake': return { data: { ok: true, cohort_id: args.p_cohort_id, intake_open: false, revision: 3 }, error: null };
    case 'mcy_owner_live_cohort_intake_set': return { data: { ok: true, cohort_id: args.p_cohort_id, intake_open: args.p_open, revision: 4 }, error: null };
    case 'mcy_owner_teacher_deletion_queue_read': return { data: { ok: true, requests: [ownerReq()] }, error: null };
    case 'mcy_owner_teacher_deletion_checklist': return { data: { ok: true, request: ownerReq(), counts: counts(), blocked: false, needs_learners_notified: true }, error: null };
    case 'mcy_owner_teacher_deletion_content': return { data: contentPage(), error: null };
    case 'mcy_owner_teacher_deletion_refuse': return { data: { ok: true, request: ownerReq({ status: 'refused', decided_at: T0, refuse_reason_code: args.p_reason_code, revision: 2 }) }, error: null };
    case 'mcy_owner_teacher_deletion_approve': return { data: { ok: true, request: ownerReq({ status: 'executing', decided_at: T0, revision: 2, counts_at_approval: counts() }) }, error: null };
    case 'mcy_owner_teacher_deletion_execute': return { data: { ok: true, request: ownerReq({ status: 'done', decided_at: T0, executed_step: 6, revision: 3 }) }, error: null };
    case 'mcy_content_transfer_owner': return { data: { ok: true, moved: args.p_item_ids.length, already_there: 0, shares_closed: 0, item_ids: args.p_item_ids }, error: null };
    case 'mcy_owner_portrait_cleanup_claim': return { data: { items: [] }, error: null };
    case 'mcy_owner_storage_cleanup_claim': return { data: { paths: [] }, error: null };
    case 'mcy_certificate_public_cleanup_claim': return { data: { paths: [] }, error: null };
    case 'mcy_content_snapshot': return { data: snapshot, error: null };
    case 'mcy_teacher_snapshot_refresh': return { data: snapshot, error: null };
    default: return { data: null, error: { code: 'XX000', message: 'unexpected rpc' } };
  }
}
const snapshot = { display: { discover_order: ['editors_choice', 'video_groups', 'quick_find', 'reading'], policies: { show_teacher_names: true, ai_image_label: true },
  editors_choice: [] }, display_version: 1, items: [] };
const storage = { from: () => ({ upload: async () => ({ data: {}, error: null }), remove: async () => ({ data: {}, error: null }) }) };
function server(calls, answer = goodAnswer, withStorage = false) {
  return { rpc: async (name, args) => { calls.push({ name, args }); return typeof answer === 'function' ? answer(name, args) : answer; }, ...(withStorage ? { storage } : {}) };
}
const user = { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } };
function ownerPlane(options = {}) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: envOf(options), clients: () => ({ user, server: server(calls, options.rpc, options.storage) }),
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
    clients: () => ({ user, server: server(calls, options.rpc, options.storage) }),
  });
  return { calls, run: async (action, payload = {}) => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify({ action, payload }) }));
    return { status: r.status, body: await r.json() }; } };
}
const staffBodies = {
  teacher_deletion_queue: { action: 'teacher_deletion_queue' },
  teacher_deletion_checklist: { action: 'teacher_deletion_checklist', requestId: request },
  teacher_deletion_content_list: { action: 'teacher_deletion_content_list', requestId: request, cursor: null, limit: 20 },
  teacher_deletion_refuse: { action: 'teacher_deletion_refuse', requestId: request, reasonCode: 'identity_unclear', note: '  Ghi chú riêng  ', expectedRevision: 1 },
  teacher_deletion_approve: { action: 'teacher_deletion_approve', requestId: request, typedCode: 'XOA-1A2B3C', learnersNotified: true, expectedRevision: 1 },
  teacher_deletion_execute: { action: 'teacher_deletion_execute', requestId: request },
  teacher_deletion_content_transfer: { action: 'teacher_deletion_content_transfer', itemIds: ['vid-a', 'vid-b'], toTeacherId: teacher },
  teacher_deletion_intake_set: { action: 'teacher_deletion_intake_set', cohortId: cohort, open: true, expectedRevision: 3 },
};
const teacherBodies = {
  teacher_deletion_submit: { confirmation: TEACHER_DELETION_CONFIRMATION },
  teacher_deletion_withdraw: { request_id: request, expected_revision: 1 },
  teacher_deletion_read: {},
  teacher_deletion_hide_content: { item_ids: ['vid-a', 'vid-b'] },
  teacher_deletion_stop_intake: { cohort_id: cohort },
};

test('both switches must be exactly "true" on staging; otherwise no RPC on either plane', async () => {
  assert.deepEqual([...teacherDeletionStaffActions].sort(), Object.keys(staffBodies).sort());
  assert.deepEqual([...teacherDeletionTeacherActions].sort(), Object.keys(teacherBodies).sort());
  for (const options of [{ deletion: false }, { deletion: 'TRUE' }, { deletion: '1' }, { deletion: ' true' }, { live: false }, { live: 'yes' }, { url: 'https://other.invalid' }]) {
    assert.equal(teacherDeletionOpen(envOf(options)), false, JSON.stringify(options));
    const o = ownerPlane(options);
    for (const [action, body] of Object.entries(staffBodies)) {
      const r = await o.run(body);
      assert.equal(r.status, 404, action);
    }
    assert.equal(o.calls.length, 0, `no RPC on the owner plane ${JSON.stringify(options)}`);
    const t = teacherPlane({ ...options, collaboration: true });
    for (const [action, body] of Object.entries(teacherBodies)) assert.equal((await t.run(action, body)).status, 404, action);
    assert.equal(t.calls.length, 0, `no RPC on the teacher plane ${JSON.stringify(options)}`);
  }
  assert.equal(teacherDeletionOpen(envOf()), true);
});

test('owner actions: the actor comes from the token, arguments map one to one, the answer is checked', async () => {
  const expected = {
    teacher_deletion_queue: ['mcy_owner_teacher_deletion_queue_read', { p_actor: actor }],
    teacher_deletion_checklist: ['mcy_owner_teacher_deletion_checklist', { p_actor: actor, p_request_id: request }],
    teacher_deletion_content_list: ['mcy_owner_teacher_deletion_content', { p_actor: actor, p_request_id: request, p_cursor: null, p_limit: 20 }],
    teacher_deletion_refuse: ['mcy_owner_teacher_deletion_refuse', { p_actor: actor, p_request_id: request, p_reason_code: 'identity_unclear', p_note: 'Ghi chú riêng', p_expected_revision: 1 }],
    teacher_deletion_approve: ['mcy_owner_teacher_deletion_approve', { p_actor: actor, p_request_id: request, p_typed_code: 'XOA-1A2B3C', p_learners_notified: true, p_expected_revision: 1 }],
    teacher_deletion_execute: ['mcy_owner_teacher_deletion_execute', { p_actor: actor, p_request_id: request }],
    teacher_deletion_content_transfer: ['mcy_content_transfer_owner', { p_actor_id: actor, p_item_ids: ['vid-a', 'vid-b'], p_to_teacher_id: teacher }],
    teacher_deletion_intake_set: ['mcy_owner_live_cohort_intake_set', { p_actor: actor, p_cohort_id: cohort, p_open: true, p_expected_revision: 3 }],
  };
  for (const [action, body] of Object.entries(staffBodies)) {
    const o = ownerPlane();
    const r = await o.run(body);
    assert.equal(r.status, 200, action);
    assert.deepEqual(o.calls[0], { name: expected[action][0], args: expected[action][1] }, action);
    // The actor can never be chosen by the caller, and unknown keys are refused before any RPC.
    for (const extra of [{ actor: teacher }, { actorId: teacher }, { teacherId: teacher }, { p_actor: teacher }]) {
      const bad = ownerPlane();
      assert.equal((await bad.run({ ...body, ...extra })).status, 400, `${action} ${Object.keys(extra)}`);
      assert.equal(bad.calls.length, 0);
    }
  }
  // Transfer to MCY: no teacher id.
  const toMcy = ownerPlane();
  await toMcy.run({ action: 'teacher_deletion_content_transfer', itemIds: ['vid-a'] });
  assert.equal(toMcy.calls[0].args.p_to_teacher_id, null);
  // An empty note is sent as null.
  const noNote = ownerPlane();
  await noNote.run({ ...staffBodies.teacher_deletion_refuse, note: '   ' });
  assert.equal(noNote.calls[0].args.p_note, null);
});

test('teacher actions: snake_case fields map to the RPC, the actor comes from the token', async () => {
  const expected = {
    teacher_deletion_submit: ['mcy_teacher_deletion_request_submit', { p_actor: actor, p_confirmation: TEACHER_DELETION_CONFIRMATION }],
    teacher_deletion_withdraw: ['mcy_teacher_deletion_request_withdraw', { p_actor: actor, p_request_id: request, p_expected_revision: 1 }],
    teacher_deletion_read: ['mcy_teacher_deletion_request_read', { p_actor: actor }],
    teacher_deletion_hide_content: ['mcy_teacher_content_hide', { p_actor: actor, p_item_ids: ['vid-a', 'vid-b'] }],
    teacher_deletion_stop_intake: ['mcy_teacher_live_cohort_stop_intake', { p_actor: actor, p_cohort_id: cohort }],
  };
  for (const [action, payload] of Object.entries(teacherBodies)) {
    const t = teacherPlane();
    const r = await t.run(action, payload);
    assert.equal(r.status, 200, action);
    assert.ok(r.body.result, action);
    assert.deepEqual(t.calls[0], { name: expected[action][0], args: expected[action][1] }, action);
    // camelCase names, unknown keys and identity fields are refused; nothing reaches the database.
    for (const extra of [{ actor_id: teacher }, { user_id: teacher }, { teacher_id: teacher }, { requestId: request }, { role: 'owner' }]) {
      const bad = teacherPlane();
      assert.equal((await bad.run(action, { ...payload, ...extra })).status, 400, `${action} ${Object.keys(extra)}`);
      assert.equal(bad.calls.length, 0);
    }
  }
  // The Owner's actions are not reachable from the teacher plane.
  for (const action of Object.keys(staffBodies)) assert.equal((await teacherPlane().run(action, {})).status, 400, action);
});

test('inputs: wrong types, bad ids, bad codes and oversized lists are 400 before any RPC', async () => {
  const bad = [
    { ...staffBodies.teacher_deletion_checklist, requestId: 'x' }, { ...staffBodies.teacher_deletion_checklist, requestId: null }, { action: 'teacher_deletion_checklist' },
    { ...staffBodies.teacher_deletion_refuse, reasonCode: 'because' }, { ...staffBodies.teacher_deletion_refuse, reasonCode: undefined },
    { ...staffBodies.teacher_deletion_refuse, note: 'x'.repeat(301) }, { ...staffBodies.teacher_deletion_refuse, note: '<b>x</b>' }, { ...staffBodies.teacher_deletion_refuse, note: 5 },
    { ...staffBodies.teacher_deletion_refuse, expectedRevision: 0 }, { ...staffBodies.teacher_deletion_refuse, expectedRevision: '1' },
    { ...staffBodies.teacher_deletion_approve, typedCode: 'xoa-1a2b3c' }, { ...staffBodies.teacher_deletion_approve, typedCode: 'XOA-12345' }, { ...staffBodies.teacher_deletion_approve, typedCode: undefined },
    { ...staffBodies.teacher_deletion_approve, learnersNotified: 'true' }, { ...staffBodies.teacher_deletion_approve, learnersNotified: undefined },
    { ...staffBodies.teacher_deletion_approve, expectedRevision: 1.5 },
    { ...staffBodies.teacher_deletion_content_transfer, itemIds: [] }, { ...staffBodies.teacher_deletion_content_transfer, itemIds: ['a', 'a'] },
    { ...staffBodies.teacher_deletion_content_transfer, itemIds: ['Bad Id'] }, { ...staffBodies.teacher_deletion_content_transfer, itemIds: 'vid-a' },
    { ...staffBodies.teacher_deletion_content_transfer, itemIds: Array.from({ length: 101 }, (_, i) => `v-${i}`) },
    { ...staffBodies.teacher_deletion_content_transfer, toTeacherId: 'x' },
    { ...staffBodies.teacher_deletion_intake_set, open: 'yes' }, { ...staffBodies.teacher_deletion_intake_set, cohortId: 5 },
  ];
  for (const body of bad) {
    const o = ownerPlane();
    assert.equal((await o.run(body)).status, 400, JSON.stringify(body));
    assert.equal(o.calls.length, 0);
  }
  const badTeacher = [['teacher_deletion_submit', {}], ['teacher_deletion_submit', { confirmation: 'yes' }], ['teacher_deletion_submit', { confirmation: 'request_account_deletion' }],
    ['teacher_deletion_withdraw', { request_id: request }], ['teacher_deletion_withdraw', { request_id: request, expected_revision: 0 }],
    ['teacher_deletion_hide_content', { item_ids: [] }], ['teacher_deletion_hide_content', { item_ids: ['a', 'a'] }], ['teacher_deletion_hide_content', { item_ids: ['A'] }],
    ['teacher_deletion_stop_intake', { cohort_id: 'x' }], ['teacher_deletion_read', { anything: 1 }]];
  // LC3d content list: a cursor is an item id, a page is 1..50; both are optional (absent = first page, 20 rows).
  for (const body of [{ ...staffBodies.teacher_deletion_content_list, cursor: 'Bad Cursor' }, { ...staffBodies.teacher_deletion_content_list, cursor: 'x'.repeat(81) },
    { ...staffBodies.teacher_deletion_content_list, cursor: 5 }, { ...staffBodies.teacher_deletion_content_list, cursor: '' },
    { ...staffBodies.teacher_deletion_content_list, limit: 0 }, { ...staffBodies.teacher_deletion_content_list, limit: 51 }, { ...staffBodies.teacher_deletion_content_list, limit: 2.5 },
    { ...staffBodies.teacher_deletion_content_list, limit: '20' }, { ...staffBodies.teacher_deletion_content_list, requestId: 'x' }, { action: 'teacher_deletion_content_list' },
    { ...staffBodies.teacher_deletion_content_list, teacherId: teacher }, { ...staffBodies.teacher_deletion_content_list, filter: 'visible' }]) {
    const o = ownerPlane();
    assert.equal((await o.run(body)).status, 400, JSON.stringify(body));
    assert.equal(o.calls.length, 0);
  }
  assert.equal((await teacherPlane().run('teacher_deletion_content_list', { request_id: request })).status, 400, 'not on the teacher plane');
  for (const [action, payload] of badTeacher) {
    const t = teacherPlane();
    assert.equal((await t.run(action, payload)).status, 400, `${action} ${JSON.stringify(payload)}`);
    assert.equal(t.calls.length, 0);
  }
  assert.equal(TEACHER_DELETION_REFUSE_CODES.length, 5);
});

test('errors: only named codes leave; a real 40001 or an unknown message is "unavailable", never a conflict', () => {
  const body = (code, message) => teacherDeletionFailure({ code, message });
  for (const m of TEACHER_DELETION_ERRORS.conflict) assert.deepEqual(body('PT409', m), { status: 409, body: { error: m } });
  for (const m of TEACHER_DELETION_ERRORS.forbidden) assert.deepEqual(body('42501', m), { status: 403, body: { error: m } });
  for (const m of TEACHER_DELETION_ERRORS.notFound) assert.deepEqual(body('22023', m), { status: 404, body: { error: m } });
  for (const m of TEACHER_DELETION_ERRORS.invalid) assert.deepEqual(body('22023', m), { status: 400, body: { error: m } });
  assert.deepEqual(body('PT429', 'deletion_limit_reached'), { status: 429, body: { error: 'deletion_limit_reached' } });
  assert.deepEqual(body('PT409', 'secret detail'), { status: 409, body: { error: 'deletion_conflict' } });
  assert.deepEqual(body('42501', 'secret detail'), { status: 403, body: { error: 'deletion_access_denied' } });
  assert.deepEqual(body('22023', 'secret detail'), { status: 400, body: { error: 'invalid_request' } });
  assert.deepEqual(body('PT429', 'secret detail'), { status: 429, body: { error: 'deletion_limit_reached' } });
  for (const code of ['40001', '40P01', '23503', 'XX000', undefined]) assert.deepEqual(body(code, 'blockers_remain'), { status: 503, body: { error: 'deletion_unavailable' } }, String(code));
  // The LC0 error mapper also knows the new grant error the intake trigger raises.
  assert.deepEqual(liveFailure({ code: 'PT409', message: 'cohort_intake_closed' }), { status: 409, body: { error: 'cohort_intake_closed' } });
});

test('answers: a teacher-side answer holding the Owner note, counts, a name or an unknown key is refused (503)', async () => {
  const leaks = [{ refuse_note: 'Ghi chú riêng' }, { counts_at_approval: counts() }, { teacher_name: 'Cô T' }, { teacher_id: teacher }, { learner_id: actor }, { last_error_code: 'blockers_remain' }, { last_error_code: null }];
  for (const leak of leaks) {
    for (const [action, name] of [['teacher_deletion_submit', 'mcy_teacher_deletion_request_submit'], ['teacher_deletion_withdraw', 'mcy_teacher_deletion_request_withdraw']]) {
      const t = teacherPlane({ rpc: (n, a) => n === name ? { data: { ok: true, request: { ...reqRow(), ...leak } }, error: null } : goodAnswer(n, a) });
      const r = await t.run(action, teacherBodies[action]);
      assert.equal(r.status, 503, `${action} ${Object.keys(leak)}`);
      assert.equal(JSON.stringify(r.body).includes('Ghi chú'), false);
    }
    const t = teacherPlane({ rpc: (n, a) => n === 'mcy_teacher_deletion_request_read' ? { data: { ...teacherRead, request: { ...reqRow(), ...leak } }, error: null } : goodAnswer(n, a) });
    assert.equal((await t.run('teacher_deletion_read', {})).status, 503);
  }
  const cohortLeak = { ...teacherRead, cohorts: [{ ...teacherRead.cohorts[0], learner_ids: [actor] }] };
  assert.equal((await teacherPlane({ rpc: (n, a) => n === 'mcy_teacher_deletion_request_read' ? { data: cohortLeak, error: null } : goodAnswer(n, a) }).run('teacher_deletion_read', {})).status, 503);
  // Round 5: the teacher read's blocker numbers have a fixed key list, must add up, and are required; the Owner counts never ride along.
  const readWith = data => teacherPlane({ rpc: (n, a) => n === 'mcy_teacher_deletion_request_read' ? { data, error: null } : goodAnswer(n, a) }).run('teacher_deletion_read', {});
  const goodRead = await readWith(teacherRead);
  assert.deepEqual([goodRead.status, goodRead.body.result.blockers], [200, { open_cohorts: 1, pending_proposals: 1, other: 0, total: 2 }]);
  for (const bad of [{ ...teacherRead, blockers: { ...teacherRead.blockers, total: 1 } }, { ...teacherRead, blockers: { ...teacherRead.blockers, legacy: {} } },
    { ...teacherRead, blockers: { open_cohorts: 1, other: 0, total: 1 } }, (({ blockers, ...rest }) => rest)(teacherRead), { ...teacherRead, counts: counts() },
    { ...teacherRead, blockers: { ...teacherRead.blockers, pending_proposals: -1, total: 0 } }]) {
    assert.equal((await readWith(bad)).status, 503, JSON.stringify(bad.blockers ?? null));
  }
  // Shape checks: bad status, refused without a reason, executed step out of range, blockers that do not add up.
  const owner = (name, data, action) => ownerPlane({ rpc: (n, a) => n === name ? { data, error: null } : goodAnswer(n, a) }).run(staffBodies[action]);
  assert.equal((await owner('mcy_owner_teacher_deletion_refuse', { ok: true, request: ownerReq({ status: 'refused' }) }, 'teacher_deletion_refuse')).status, 503);
  assert.equal((await owner('mcy_owner_teacher_deletion_approve', { ok: true, request: ownerReq({ status: 'weird' }) }, 'teacher_deletion_approve')).status, 503);
  assert.equal((await owner('mcy_owner_teacher_deletion_execute', { ok: true, request: ownerReq({ executed_step: 9 }) }, 'teacher_deletion_execute')).status, 503);
  assert.equal((await owner('mcy_owner_teacher_deletion_checklist', { ok: true, request: ownerReq(), counts: counts({ blockers: 7 }), blocked: true, needs_learners_notified: false }, 'teacher_deletion_checklist')).status, 503);
  // Round 5: pending proposals count in the sum and the key is required.
  assert.equal((await owner('mcy_owner_teacher_deletion_checklist', { ok: true, request: ownerReq(), counts: counts({ pending_proposals: 2, blockers: 2 }), blocked: true, needs_learners_notified: false }, 'teacher_deletion_checklist')).status, 200);
  assert.equal((await owner('mcy_owner_teacher_deletion_checklist', { ok: true, request: ownerReq(), counts: counts({ pending_proposals: 2, blockers: 0 }), blocked: false, needs_learners_notified: false }, 'teacher_deletion_checklist')).status, 503);
  const { pending_proposals: _dropped, ...noPending } = counts();
  assert.equal((await owner('mcy_owner_teacher_deletion_checklist', { ok: true, request: ownerReq(), counts: noPending, blocked: false, needs_learners_notified: false }, 'teacher_deletion_checklist')).status, 503);
  assert.equal((await owner('mcy_owner_teacher_deletion_queue_read', { ok: true, requests: [ownerReq({ request_code: 'abc' })] }, 'teacher_deletion_queue')).status, 503);
  assert.equal((await owner('mcy_content_transfer_owner', { ok: true, moved: 1, already_there: 0, shares_closed: 0, item_ids: ['BAD ID'] }, 'teacher_deletion_content_transfer')).status, 503);
  assert.equal((await owner('mcy_owner_live_cohort_intake_set', { ok: true, cohort_id: 'x', intake_open: true, revision: 1 }, 'teacher_deletion_intake_set')).status, 503);
  // The Owner view may hold the note, the name and the counts.
  const ok = await owner('mcy_owner_teacher_deletion_refuse', { ok: true, request: ownerReq({ status: 'refused', decided_at: T0, refuse_reason_code: 'duplicate' }) }, 'teacher_deletion_refuse');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.request.refuse_note, 'Ghi chú riêng');
  // A database error never echoes its text.
  const err = await ownerPlane({ rpc: () => ({ data: null, error: { code: 'XX000', message: 'relation private.x does not exist' } }) }).run(staffBodies.teacher_deletion_queue);
  assert.deepEqual([err.status, err.body], [503, { error: 'deletion_unavailable' }]);
});

test('execute: a finished deletion (and a replay) sweeps the cleanup queues and rebuilds the snapshot; a failure in that never fails the answer', async () => {
  const sweepNames = ['mcy_owner_portrait_cleanup_claim', 'mcy_owner_storage_cleanup_claim', 'mcy_certificate_public_cleanup_claim', 'mcy_content_snapshot'];
  const withStorage = ownerPlane({ storage: true });
  const done = await withStorage.run(staffBodies.teacher_deletion_execute);
  assert.equal(done.status, 200);
  assert.equal(done.body.request.status, 'done');
  assert.equal(done.body.snapshotSynced, true);
  assert.deepEqual(withStorage.calls.map(c => c.name), ['mcy_owner_teacher_deletion_execute', ...sweepNames, 'mcy_content_snapshot']); // K1: second read verifies the write
  for (const call of withStorage.calls.slice(1)) assert.deepEqual(call.args, { p_actor_id: actor });
  // A replay sweeps again (the first call may have stopped before the sweep).
  const replay = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_owner_teacher_deletion_execute' ? { data: { ok: true, replayed: true, request: ownerReq({ status: 'done', decided_at: T0, executed_step: 6, revision: 3 }) }, error: null } : goodAnswer(n, a) });
  const again = await replay.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([again.status, again.body.replayed], [200, true]);
  assert.ok(replay.calls.some(c => c.name === 'mcy_content_snapshot'));
  // Every sweep step may throw or fail; the deletion is still reported as done.
  const broken = ownerPlane({ storage: true, rpc: (n, a) => {
    if (sweepNames.includes(n)) { if (n === 'mcy_content_snapshot') return { data: null, error: { code: 'XX000', message: 'down' } }; throw new Error('storage down'); }
    return goodAnswer(n, a);
  } });
  const r = await broken.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([r.status, r.body.request.status, r.body.snapshotSynced], [200, 'done', false]);
  // No Storage in this runtime: the answer carries no snapshot flag.
  const noStorage = await ownerPlane().run(staffBodies.teacher_deletion_execute);
  assert.equal(noStorage.status, 200);
  assert.equal('snapshotSynced' in noStorage.body, false);
  // Blockers: the database persisted the failure and answers ok:false; nothing is swept and the Owner sees the counts.
  const blocked = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_owner_teacher_deletion_execute'
    ? { data: { ok: false, error: 'blockers_remain', request: ownerReq({ status: 'executing', decided_at: T0, last_error_code: 'blockers_remain', revision: 2 }), counts: counts({ open_cohorts: 1, blockers: 1 }) }, error: null }
    : goodAnswer(n, a) });
  const b = await blocked.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([b.status, b.body.ok, b.body.error, b.body.request.status], [200, false, 'blockers_remain', 'executing']);
  assert.deepEqual(blocked.calls.map(c => c.name), ['mcy_owner_teacher_deletion_execute']);
  // R3 L2: a guard that refused the cascade is recorded by the database and answered the same way; any other error name is not accepted.
  const guarded = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_owner_teacher_deletion_execute'
    ? { data: { ok: false, error: 'guard_refused', request: ownerReq({ status: 'executing', decided_at: T0, last_error_code: 'guard_refused', revision: 2 }) }, error: null }
    : goodAnswer(n, a) });
  const gd = await guarded.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([gd.status, gd.body.ok, gd.body.error], [200, false, 'guard_refused']);
  assert.deepEqual(guarded.calls.map(c => c.name), ['mcy_owner_teacher_deletion_execute']);
  const busy = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_owner_teacher_deletion_execute'
    ? { data: { ok: false, error: 'teacher_busy', request: ownerReq({ status: 'executing', decided_at: T0, last_error_code: 'teacher_busy', revision: 2 }) }, error: null }
    : goodAnswer(n, a) });
  const bz = await busy.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([bz.status, bz.body.ok, bz.body.error], [200, false, 'teacher_busy']);
  const odd = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_owner_teacher_deletion_execute'
    ? { data: { ok: false, error: 'something_else', request: ownerReq({ status: 'executing', decided_at: T0, revision: 2 }) }, error: null }
    : goodAnswer(n, a) });
  assert.equal((await odd.run(staffBodies.teacher_deletion_execute)).status, 503);
  // A database error on execute sweeps nothing either.
  const refused =ownerPlane({ storage: true, rpc: () => ({ data: null, error: { code: 'PT409', message: 'request_not_approved' } }) });
  const rr = await refused.run(staffBodies.teacher_deletion_execute);
  assert.deepEqual([rr.status, rr.body], [409, { error: 'request_not_approved' }]);
  assert.equal(refused.calls.length, 1);
  // A content move to MCY or a teacher rebuilds the snapshot; a move of nothing does not.
  const moved = ownerPlane({ storage: true });
  assert.equal((await moved.run(staffBodies.teacher_deletion_content_transfer)).body.snapshotSynced, true);
  const none = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_content_transfer_owner' ? { data: { ok: true, moved: 0, already_there: 2, shares_closed: 0, item_ids: [] }, error: null } : goodAnswer(n, a) });
  assert.equal('snapshotSynced' in (await none.run(staffBodies.teacher_deletion_content_transfer)).body, false);
  // B (plan 2026-12-12-lc3d-leaver-id-and-republish): the learner snapshot is rebuilt exactly once per move, best effort: a failed
  // rebuild is snapshotSynced:false on a finished move (never an error), no Storage means no flag.
  const once = ownerPlane({ storage: true });
  await once.run(staffBodies.teacher_deletion_content_transfer);
  // K1: one publish = one write plus one verifying read of the snapshot, so two reads still mean exactly one rebuild.
  assert.equal(once.calls.filter(c => c.name === 'mcy_content_snapshot').length, 2);
  assert.deepEqual(once.calls.find(c => c.name === 'mcy_content_snapshot').args, { p_actor_id: actor });
  const late = ownerPlane({ storage: true, rpc: (n, a) => n === 'mcy_content_snapshot' ? { data: null, error: { code: 'XX000', message: 'down' } } : goodAnswer(n, a) });
  const lr = await late.run(staffBodies.teacher_deletion_content_transfer);
  assert.deepEqual([lr.status, lr.body.ok, lr.body.moved, lr.body.snapshotSynced], [200, true, staffBodies.teacher_deletion_content_transfer.itemIds.length, false]);
  const noStore = await ownerPlane().run(staffBodies.teacher_deletion_content_transfer);
  assert.deepEqual([noStore.status, 'snapshotSynced' in noStore.body], [200, false]);
});

test('LC3d content list: paging arguments pass through, the answer is checked key by key, nothing is written or rebuilt', async () => {
  const first = ownerPlane({ storage: true });
  const r = await first.run({ action: 'teacher_deletion_content_list', requestId: request.toUpperCase() });
  assert.equal(r.status, 200);
  assert.deepEqual(first.calls, [{ name: 'mcy_owner_teacher_deletion_content', args: { p_actor: actor, p_request_id: request, p_cursor: null, p_limit: null } }], 'a read: no snapshot rebuild');
  assert.deepEqual(r.body, contentPage());
  const next = ownerPlane();
  await next.run({ action: 'teacher_deletion_content_list', requestId: request, cursor: 'course-t', limit: 50 });
  assert.deepEqual(next.calls[0].args, { p_actor: actor, p_request_id: request, p_cursor: 'course-t', p_limit: 50 });
  const list = (data, body = staffBodies.teacher_deletion_content_list) => ownerPlane({ rpc: (n, a) => n === 'mcy_owner_teacher_deletion_content' ? { data, error: null } : goodAnswer(n, a) }).run(body);
  const page = contentPage();
  const [course, reading] = page.rows;
  const bad = {
    'an account id': { ...page, author_id: teacher }, 'a teacher id on a row': { ...page, rows: [{ ...course, teacher_id: teacher }, reading] },
    'a teacher id that is not a uuid': { ...page, teacher_id: 'Cô T' }, 'a teacher id as a number': { ...page, teacher_id: 7 },
    'no teacher id on an open request (null)': { ...page, teacher_id: null }, 'a teacher name': { ...page, rows: [{ ...course, teacher_name: 'Cô T' }, reading] },
    'an author on a row': { ...page, rows: [{ ...course, author_id: teacher }, reading] }, 'an email on a moved item': { ...page, transferred: [{ ...page.transferred[0], to_email: 'u@example.invalid' }] },
    'who received a moved item': { ...page, transferred: [{ ...page.transferred[0], to: teacher }] }, 'a lesson that is a course': { ...page, rows: [{ ...course, lessons: [{ ...course }] }, reading] },
    'lessons on a lesson': { ...page, rows: [course, { ...reading, kind: 'video_lesson', lessons: [] }] }, 'a learner-visible row without a switch': { ...page, rows: [course, { ...reading, learner_visible: true }] },
    'a shown version above the latest': { ...page, rows: [course, { ...reading, shown_seq: 4, learner_visible: true, visible: true }] }, 'a bad kind': { ...page, rows: [{ ...course, kind: 'screen_text' }, reading] },
    'a cursor that is not the last row': { ...page, next_cursor: 'course-t' }, 'a cursor on an empty page': { ...page, rows: [], next_cursor: 'read-t' },
    'counts that do not add up': { ...page, summary: { ...page.summary, hidden: 0 } }, 'a missing count': { ...page, summary: { ...page.summary, pending_review: undefined } },
    'another request': { ...page, request_id: teacher }, 'too many rows': { ...page, rows: Array.from({ length: 51 }, (_, i) => row(`v-${i}`)) },
    'a closed request with rows': { ...page, open: false }, 'ok false': { ...page, ok: false },
  };
  for (const [why, data] of Object.entries(bad)) assert.equal((await list(JSON.parse(JSON.stringify(data)))).status, 503, why);
  // A later page never carries the moved-away list; a closed request is an empty answer.
  assert.equal((await list(page, { ...staffBodies.teacher_deletion_content_list, cursor: 'course-t' })).status, 503);
  assert.equal((await list({ ...page, transferred: [] }, { ...staffBodies.teacher_deletion_content_list, cursor: 'course-t' })).status, 200);
  const closed = { ok: true, request_id: request, open: false, rows: [], next_cursor: null, transferred: [], summary: { courses: 0, lessons: 0, reading_units: 0, visible: 0, hidden: 0, pending_review: 0, transferred: 0 } };
  assert.equal((await list(closed)).status, 200);
  // C (migration 20261212122817, applied to staging 12/12/2026): teacher_id is optional (the applied function has none: absent = unknown), a uuid while
  // the request is open and null once it is closed; the Edge passes it through unchanged.
  const withId = await list({ ...page, teacher_id: teacher });
  assert.deepEqual([withId.status, withId.body.teacher_id], [200, teacher]);
  assert.deepEqual([(await list(page)).status, 'teacher_id' in (await list(page)).body], [200, false], 'the old answer still works');
  assert.equal((await list({ ...closed, teacher_id: null })).status, 200);
  assert.equal((await list({ ...closed, teacher_id: teacher })).status, 503, 'a closed request names no one');
  assert.equal((await list({ ...page, teacher_id: teacher.toUpperCase() })).status, 503, 'lower-case uuid only, as the database writes it');
  assert.equal(isDeletionContentList({ ...page, next_cursor: 'read-t' }), true);
  // Errors: a moved cursor is a conflict the screen answers by starting again; an unknown request is 404; a teacher is 403.
  const err = (code, message) => ownerPlane({ rpc: () => ({ data: null, error: { code, message } }) }).run(staffBodies.teacher_deletion_content_list);
  assert.deepEqual(await err('PT409', 'content_list_changed'), { status: 409, body: { error: 'content_list_changed' } });
  assert.deepEqual(await err('22023', 'request_not_found'), { status: 404, body: { error: 'request_not_found' } });
  assert.deepEqual(await err('42501', 'owner_required'), { status: 403, body: { error: 'owner_required' } });
});

test('teacher hide: rebuilds the learner snapshot only when something was hidden', async () => {
  const t = teacherPlane({ storage: true });
  const r = await t.run('teacher_deletion_hide_content', teacherBodies.teacher_deletion_hide_content);
  assert.equal(r.body.result.snapshotSynced, true);
  assert.deepEqual(t.calls.map(c => c.name), ['mcy_teacher_content_hide', 'mcy_teacher_snapshot_refresh', 'mcy_teacher_snapshot_refresh']); // K1: second read verifies the write
  const none = teacherPlane({ storage: true, rpc: (n, a) => n === 'mcy_teacher_content_hide' ? { data: { ok: true, hidden: 0, already_hidden: 2 }, error: null } : goodAnswer(n, a) });
  const q = await none.run('teacher_deletion_hide_content', teacherBodies.teacher_deletion_hide_content);
  assert.deepEqual(q.body.result, { ok: true, hidden: 0, already_hidden: 2 });
  assert.equal(none.calls.length, 1);
});

test('migration and Edge agree: every RPC, argument name, error name and fixed list', () => {
  const schema = (name, args) => assert.match(MIGRATION.replace(/\s+/g, ' '), new RegExp(`create function public\\.${name}\\(${args}`), name);
  schema('mcy_teacher_deletion_request_submit', 'p_actor uuid, p_confirmation text');
  schema('mcy_teacher_deletion_request_withdraw', 'p_actor uuid, p_request_id uuid, p_expected_revision integer');
  schema('mcy_teacher_deletion_request_read', 'p_actor uuid');
  schema('mcy_teacher_content_hide', 'p_actor uuid, p_item_ids text\\[\\]');
  schema('mcy_teacher_live_cohort_stop_intake', 'p_actor uuid, p_cohort_id uuid');
  schema('mcy_owner_teacher_deletion_queue_read', 'p_actor uuid');
  schema('mcy_owner_teacher_deletion_checklist', 'p_actor uuid, p_request_id uuid');
  schema('mcy_owner_teacher_deletion_refuse', 'p_actor uuid, p_request_id uuid, p_reason_code text, p_note text, p_expected_revision integer');
  schema('mcy_owner_teacher_deletion_approve', 'p_actor uuid, p_request_id uuid, p_typed_code text, p_learners_notified boolean, p_expected_revision integer');
  schema('mcy_owner_teacher_deletion_execute', 'p_actor uuid, p_request_id uuid');
  schema('mcy_content_transfer_owner', 'p_actor_id uuid, p_item_ids text\\[\\], p_to_teacher_id uuid');
  schema('mcy_owner_live_cohort_intake_set', 'p_actor uuid, p_cohort_id uuid, p_open boolean, p_expected_revision integer');
  assert.match(LIST_MIGRATION.replace(/\s+/g, ' '), /create function public\.mcy_owner_teacher_deletion_content\(p_actor uuid, p_request_id uuid, p_cursor text, p_limit integer\)/);
  assert.match(LIST_MIGRATION, /^-- APPLIED to staging mhumbczqrzutdnraafhs on 12\/12\/2026 \(remote version 20261211190055;/);
  assert.doesNotMatch(LIST_MIGRATION, /grant [^;]*\b(anon|authenticated)\b/i);
  assert.doesNotMatch(LIST_MIGRATION, /errcode = '(40001|40P01)'/);
  assert.ok(MIGRATION.includes(`'${TEACHER_DELETION_CONFIRMATION}'`));
  // The refuse reasons: the table check, the RPC check and the Edge list are the same five.
  for (const code of TEACHER_DELETION_REFUSE_CODES) assert.equal(MIGRATION.split(`'${code}'`).length - 1 >= 2, true, code);
  // The nine legacy tables the checklist counts are the ones the guard expects (the Edge list is the checklist's key list).
  for (const key of LEGACY_BLOCKER_KEYS) assert.ok(MIGRATION.includes(`'${key}', (select count(*) from public.${key} x`), key);
  // Every business error the migration raises is a name the Edge maps (nothing falls through to the generic answer), and vice versa.
  const raised = new Set([...(MIGRATION + LIST_MIGRATION).matchAll(/errcode = '(PT409|PT429|42501|22023)', message = '([a-z0-9_]+)'/g)].map(m => m[2]));
  const mapped = new Set(Object.values(TEACHER_DELETION_ERRORS).flat());
  // content_versions_are_immutable is the text of the patched immutable-versions guard: execute catches it and answers guard_refused.
  const internal = new Set(['cohort_change_not_allowed', 'deletion_request_change_not_allowed', 'cohort_not_found_or_closed', 'content_versions_are_immutable']);
  assert.match(MIGRATION, /'guard_refused'/);
  assert.match(MIGRATION, /message = 'teacher_state_changed'/);
  for (const name of raised) assert.ok(mapped.has(name) || internal.has(name), `${name} is raised by the migration but not mapped`);
  // The LC0 helpers raise these and the Edge names them too.
  for (const name of ['teacher_required', 'owner_required', 'account_blocked', 'actor_required']) assert.ok(mapped.has(name), name);
  // Names the Edge lists but the migration never raises would be dead copy.
  const viaHelpers = new Set(['owner_required', 'staff_required', 'account_blocked', 'actor_required']);
  // R3 round 3: 'teacher_busy' is not raised; execute answers it ({ok:false}) after catching a deadlock, so it is never a 40P01 for the client (INC-002).
  const answered = new Set(['teacher_busy']);
  for (const name of answered) assert.match(MIGRATION, new RegExp(`'${name}'`), `${name} is answered by the migration`);
  for (const name of mapped) assert.ok(raised.has(name) || viaHelpers.has(name) || answered.has(name), `${name} is mapped but never raised`);
  // No business conflict may use the retryable codes (INC-002).
  assert.doesNotMatch(MIGRATION, /errcode = '(40001|40P01)'/);
  // The migration is a local draft: nothing in it grants to a client role or touches the other private objects of other features.
  assert.match(MIGRATION, /APPLIED to staging mhumbczqrzutdnraafhs/);
  assert.doesNotMatch(MIGRATION, /grant [^;]*\b(anon|authenticated)\b/i);
  assert.doesNotMatch(MIGRATION, /service_role_key|secret|password/i);
});
