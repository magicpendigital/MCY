// B10 staff MFA (plan plans/active/2026-12-19-staff-mfa.md): the Edge aal2 gate (supabase/functions/_shared/staffMfaGuard.ts) and
// its wiring into owner-control-plane, teacher-control-plane and teacher-collaboration. Fixtures only: no network, no real token.
// A real Supabase Auth session (aal2 after a real TOTP verify, revocation timing) is NOT proven here (CHƯA CHẠY until staging).
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { createTeacherControlPlaneHandler } from '../supabase/functions/_shared/teacherControlPlane.ts';
import { collaborationActionNames, createTeacherCollaborationHandler, staffMfaLearnerExempt } from '../supabase/functions/_shared/teacherCollaboration.ts';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';
import {
  readVerifiedClaims, requireStaffAal2, STAFF_MFA_OWNER_FLAG, STAFF_MFA_TEACHER_FLAG, staffMfaRequired, verifiedFactorCount,
} from '../supabase/functions/_shared/staffMfaGuard.ts';

const STAGING_URL = 'https://mhumbczqrzutdnraafhs.supabase.co';
const OWNER = '11111111-1111-4111-8111-111111111111';
const TEACHER = '22222222-2222-4222-8222-222222222222';
const LEARNER = '33333333-3333-4333-8333-333333333333';
const NOW = Math.floor(Date.now() / 1000);
const b64url = value => Buffer.from(JSON.stringify(value)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (claims, header = { alg: 'ES256', typ: 'JWT' }) => `${b64url(header)}.${b64url(claims)}.fictional-signature`;
const token = (sub, aal, iat = NOW) => jwt({ sub, aal, iat, exp: iat + 3600, role: 'authenticated', session_id: 'fictional-session' });
const VERIFIED = [{ id: 'f-1', factor_type: 'totp', status: 'verified' }];
const UNVERIFIED = [{ id: 'f-0', factor_type: 'totp', status: 'unverified' }];
const ROLES = { [OWNER]: 'owner', [TEACHER]: 'teacher', [LEARNER]: null };

/** One fake backend for the three handlers. `accepted` = the tokens the fake Auth server accepts (the signature check lives there). */
// The target's authenticators as the fake Auth admin API holds them: a delete removes one; `onDelete` can add one (an attacker
// enrolling while the reset runs) and `listError(n)` fails the n-th list call.
function backend({ flags = {}, accepted = [], factors = {}, policy, revokeBefore = {}, admin = 'ok', rpc = {}, targetFactors, onDelete, listError } = {}) {
  const calls = [];
  const adminCalls = [];
  const held = targetFactors ?? [{ id: 'target-factor-1', factor_type: 'totp', status: 'verified', created_at: '2026-12-01T00:00:00Z' }];
  let lists = 0;
  const env = new Map(Object.entries({
    SUPABASE_URL: STAGING_URL, MCY_TEACHER_API_ENABLED: 'true', MCY_TEACHER_COLLABORATION_ENABLED: 'true', ...flags,
  }).filter(([, value]) => value !== undefined));
  const accept = new Map(accepted.map(entry => [entry.token, entry.sub]));
  const clients = () => ({
    user: {
      auth: {
        getUser: async value => {
          const sub = accept.get(value);
          if (!sub) return { data: { user: null }, error: { status: 401 } };
          return { data: { user: { id: sub, email: `${sub.slice(0, 4)}@example.test`, email_confirmed_at: '2026-12-01T00:00:00Z', factors: factors[sub] ?? [] } }, error: null };
        },
      },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: 'Fictional' }, error: null }) }) }) }),
    },
    server: {
      rpc: async (name, args) => {
        calls.push({ name, args });
        if (name === 'mcy_staff_mfa_policy') {
          if (policy) return policy(args);
          return { data: { role: ROLES[args.p_actor_id] ?? null, revoke_before: revokeBefore[args.p_actor_id] ?? null }, error: null };
        }
        if (rpc[name]) return rpc[name](args);
        if (name === 'mcy_staff_mfa_reset_begin') return { data: { reset_id: '44444444-4444-4444-8444-444444444444', created_at: new Date().toISOString() }, error: null };
        if (name === 'mcy_staff_mfa_reset_finish') return { data: { status: args.p_ok ? 'completed' : 'failed', finished_at: '2026-12-19T10:00:00Z' }, error: null };
        if (name === 'mcy_staff_mfa_reset_log') return { data: [], error: null };
        if (name === 'mcy_teacher_list_own_drafts') return { data: [], error: null };
        return { data: { fictional: true }, error: null };
      },
      auth: {
        admin: admin === 'none' ? {} : {
          inviteUserByEmail: async () => ({ data: null, error: null }),
          mfa: {
            listFactors: async ({ userId }) => {
              adminCalls.push({ op: 'list', userId });
              lists += 1;
              if (admin === 'list-error' || listError?.(lists)) return { data: null, error: { status: 500 } };
              return { data: { factors: held.map(factor => ({ ...factor })) }, error: null };
            },
            deleteFactor: async params => {
              adminCalls.push({ op: 'delete', ...params });
              if (admin === 'delete-error') return { data: null, error: { status: 500 } };
              const at = held.findIndex(factor => factor.id === params.id);
              if (at >= 0) held.splice(at, 1);
              onDelete?.(held, params);
              return { data: { id: params.id }, error: null };
            },
          },
        },
      },
    },
  });
  const common = { env: name => env.get(name), clients, readJson: readBoundedJson, isBodyTooLarge: e => e instanceof RequestBodyTooLargeError, isBodyTimeout: e => e instanceof RequestBodyTimeoutError };
  return {
    calls, adminCalls,
    owner: createOwnerControlPlaneHandler({ ...common, readModels: async () => [] }),
    teacher: createTeacherControlPlaneHandler({ ...common, hashInviteEmail: async () => 'a'.repeat(64) }),
    collaboration: createTeacherCollaborationHandler(common),
  };
}
const post = (bearer, body, headers = {}) => new Request('https://example.test/fn', {
  method: 'POST', headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const answer = async response => ({ status: response.status, body: await response.json() });
const collabBody = action => ({ action, payload: {} });

// Every snake_case string literal in the Edge shared code: a superset of every action name of the three functions. The gate runs before
// dispatch, so each of them must be refused the same way at aal1, with the policy read as the only RPC.
async function everyActionName() {
  const dir = new URL('../supabase/functions/_shared/', import.meta.url);
  const names = new Set();
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.ts')) continue;
    const text = await readFile(new URL(file, dir), 'utf8');
    for (const match of text.matchAll(/["']([a-z][a-z0-9]*(?:_[a-z0-9]+)+)["']/g)) names.add(match[1]);
  }
  // Action names built from object keys (proposals, deletion) are not string literals: add the function's own list too.
  for (const name of collaborationActionNames) names.add(name);
  names.add('unknown_future_action');
  return [...names];
}

test('role switches: unset or "false" is off, "true" is on, anything else is malformed and counts as on', () => {
  for (const [raw, expected] of [[undefined, false], ['false', false], ['true', true], ['TRUE', true], ['1', true], ['yes', true], ['', true], [' true', true], ['off', true]]) {
    const env = name => (name === STAFF_MFA_OWNER_FLAG ? raw : undefined);
    assert.equal(staffMfaRequired(env, 'owner'), expected, `owner ${JSON.stringify(raw)}`);
    assert.equal(staffMfaRequired(env, 'teacher'), false, 'the owner switch never turns on the teacher role');
  }
  assert.equal(staffMfaRequired(name => (name === STAFF_MFA_TEACHER_FLAG ? 'true' : undefined), 'teacher'), true);
});

test('claims are read only from the accepted token, and only when its sub is the verified user', () => {
  assert.deepEqual(readVerifiedClaims(token(OWNER, 'aal2', 100), OWNER), { aal: 'aal2', iat: 100 });
  assert.equal(readVerifiedClaims(token(TEACHER, 'aal2'), OWNER), null, 'sub mismatch');
  for (const bad of ['', 'abc', 'a.b', 'a.!!!.c', `${b64url({})}.${Buffer.from('not json').toString('base64url')}.s`, `${b64url({})}.${b64url([1])}.s`]) {
    assert.equal(readVerifiedClaims(bad, OWNER), null, bad);
  }
  assert.deepEqual(readVerifiedClaims(jwt({ sub: OWNER }), OWNER), { aal: null, iat: null });
  assert.equal(verifiedFactorCount({ factors: [...VERIFIED, ...UNVERIFIED, { factor_type: 'phone', status: 'verified' }] }), 1);
  assert.equal(verifiedFactorCount({ factors: null }), 0);
});

test('switches off: all three functions behave as before and make no extra RPC, whatever the token level', async () => {
  const t = token(OWNER, 'aal1');
  const b = backend({ accepted: [{ token: t, sub: OWNER }] });
  await b.owner(post(t, { action: 'read_ai' }));
  await b.teacher(post(t, { action: 'list_drafts' }));
  await b.collaboration(post(t, collabBody('workspace')));
  assert.equal(b.calls.some(call => call.name === 'mcy_staff_mfa_policy'), false);
  assert.deepEqual(b.calls.map(call => call.name), ['mcy_ai_get_owner_config', 'mcy_teacher_list_own_drafts', 'mcy_collaboration_dispatch']);
});

test('owner switch on: every action of every function refuses an aal1 Owner before dispatch, with the policy read as the only RPC', async () => {
  const names = await everyActionName();
  assert.ok(names.length > 100, `scanned ${names.length} names`);
  for (const [factors, code] of [[VERIFIED, 'mfa_required'], [[], 'mfa_enrollment_required'], [UNVERIFIED, 'mfa_enrollment_required']]) {
    const t = token(OWNER, 'aal1');
    const b = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true' }, accepted: [{ token: t, sub: OWNER }], factors: { [OWNER]: factors } });
    const checked = new Map();
    for (const action of names) {
      if (action === 'staff_mfa_status') continue;
      for (const [fn, body] of [[b.owner, { action }], [b.teacher, { action }], [b.collaboration, collabBody(action)]]) {
        const before = b.calls.length;
        const response = await fn(post(t, body));
        if (response.status === 400) continue; // the collaboration function rejects names outside its action list before any gate or RPC
        if (fn === b.collaboration && staffMfaLearnerExempt.has(action)) continue;
        const result = await answer(response);
        assert.deepEqual([result.status, result.body.error], [403, code], `${action}`);
        assert.deepEqual(b.calls.slice(before).map(call => call.name), ['mcy_staff_mfa_policy'], `${action}: no dispatch`);
        checked.set(fn, (checked.get(fn) ?? 0) + 1);
      }
    }
    // Owner and teacher control planes gate every name (the gate runs before their action switch); teacher-collaboration gates every
    // name of its own action list except the learner-own ones.
    assert.equal(checked.get(b.owner), names.length - 1);
    assert.equal(checked.get(b.teacher), names.length - 1);
    assert.equal(checked.get(b.collaboration), [...collaborationActionNames].filter(name => !staffMfaLearnerExempt.has(name)).length);
  }
});

test('aal2 passes; a token issued before revoke_before is refused; a forged aal2 token is a 401 from Auth', async () => {
  const good = token(OWNER, 'aal2');
  const old = token(TEACHER, 'aal2', NOW - 600);
  const forged = token(OWNER, 'aal2');
  const b = backend({
    flags: { [STAFF_MFA_OWNER_FLAG]: 'true', [STAFF_MFA_TEACHER_FLAG]: 'true' },
    accepted: [{ token: good, sub: OWNER }, { token: old, sub: TEACHER }],
    factors: { [OWNER]: VERIFIED, [TEACHER]: VERIFIED },
    revokeBefore: { [TEACHER]: new Date((NOW - 60) * 1000).toISOString() },
  });
  assert.equal((await b.owner(post(good, { action: 'read_ai' }))).status, 200);
  assert.ok(b.calls.some(call => call.name === 'mcy_ai_get_owner_config'));
  const refused = await answer(await b.teacher(post(old, { action: 'list_drafts' })));
  assert.deepEqual([refused.status, refused.body], [403, { error: 'mfa_required' }]);
  // The forged token claims aal2 but the fake Auth server does not accept it: 401 before any MFA logic or RPC.
  const before = b.calls.length;
  for (const fn of [b.owner, b.teacher]) assert.equal((await fn(post(`${forged}x`, { action: 'read_ai' }))).status, 401);
  assert.equal((await b.collaboration(post(`${forged}x`, collabBody('workspace')))).status, 401);
  assert.equal(b.calls.length, before);
});

test('no client override: body fields, extra headers or a second token never raise the level', async () => {
  const t = token(OWNER, 'aal1');
  const b = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true' }, accepted: [{ token: t, sub: OWNER }], factors: { [OWNER]: VERIFIED } });
  const spoof = { aal: 'aal2', mfa: 'aal2', amr: [{ method: 'totp' }], verified: true };
  const headers = { 'x-aal': 'aal2', 'x-mfa': 'aal2', 'x-client-info': 'aal2' };
  assert.equal((await b.owner(post(t, { action: 'read_ai', ...spoof }, headers))).status, 403);
  assert.equal((await b.teacher(post(t, { action: 'list_drafts', ...spoof }, headers))).status, 403);
  // A collaboration body with extra keys is refused as invalid before the gate (400), never admitted.
  assert.equal((await b.collaboration(post(t, { action: 'workspace', payload: {}, ...spoof }, headers))).status, 400);
  assert.equal((await b.collaboration(post(t, { action: 'workspace', payload: { aal: 'aal2' } }, headers))).status, 403);
});

test('each role switch affects only its role; learners and not-yet-accepted invitees are never asked', async () => {
  const owner = token(OWNER, 'aal1'), teacher = token(TEACHER, 'aal1'), learner = token(LEARNER, 'aal1');
  const accepted = [{ token: owner, sub: OWNER }, { token: teacher, sub: TEACHER }, { token: learner, sub: LEARNER }];
  const ownerOnly = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true' }, accepted });
  assert.equal((await ownerOnly.owner(post(owner, { action: 'read_ai' }))).status, 403);
  assert.equal((await ownerOnly.teacher(post(teacher, { action: 'list_drafts' }))).status, 200);
  const teacherOnly = backend({ flags: { [STAFF_MFA_TEACHER_FLAG]: 'true' }, accepted });
  assert.equal((await teacherOnly.owner(post(owner, { action: 'read_ai' }))).status, 200);
  assert.equal((await teacherOnly.teacher(post(teacher, { action: 'list_drafts' }))).status, 403);
  const both = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true', [STAFF_MFA_TEACHER_FLAG]: 'true' }, accepted });
  assert.equal((await both.teacher(post(learner, { action: 'accept_invite' }))).status !== 403, true, 'an invitee has no staff role yet');
  assert.equal((await both.collaboration(post(learner, collabBody('workspace')))).status, 200);
  // The teacher's own learner actions in teacher-collaboration skip the gate; admin_enrollment does not.
  const live = backend({ flags: { [STAFF_MFA_TEACHER_FLAG]: 'true', MCY_LIVE_CLASSES_ENABLED: 'true' }, accepted });
  for (const action of staffMfaLearnerExempt) {
    const result = await live.collaboration(post(teacher, collabBody(action)));
    assert.notEqual((await answer(result)).body.error, 'mfa_enrollment_required', action);
  }
  assert.equal(staffMfaLearnerExempt.has('admin_enrollment'), false);
  assert.equal((await answer(await live.collaboration(post(teacher, collabBody('admin_enrollment'))))).body.error, 'mfa_enrollment_required');
});

test('a failing or malformed policy read closes the gate (503), never passes', async () => {
  const t = token(OWNER, 'aal2');
  for (const policy of [async () => ({ data: null, error: { code: '42883' } }), async () => ({ data: { role: 'admin', revoke_before: null }, error: null }),
    async () => ({ data: { role: 'owner', revoke_before: 'not a date' }, error: null }), async () => ({ data: [], error: null })]) {
    const b = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'yes' }, accepted: [{ token: t, sub: OWNER }], policy });
    for (const [fn, body] of [[b.owner, { action: 'read_ai' }], [b.teacher, { action: 'list_drafts' }], [b.collaboration, collabBody('workspace')]]) {
      const result = await answer(await fn(post(t, body)));
      assert.deepEqual([result.status, result.body.error], [503, 'staff_mfa_unavailable']);
    }
  }
  const direct = await requireStaffAal2({ token: t, identity: { id: OWNER }, env: () => 'true', server: { rpc: async () => { throw new Error('down'); } } }).catch(() => 'threw');
  assert.equal(direct, 'threw', 'a thrown RPC reaches the handler catch, which answers 503');
});

test('staff_mfa_status answers at aal1 with role, required, count and level only; switches off = no RPC', async () => {
  const t = token(TEACHER, 'aal1');
  const on = backend({ flags: { [STAFF_MFA_TEACHER_FLAG]: 'true' }, accepted: [{ token: t, sub: TEACHER }], factors: { [TEACHER]: [...VERIFIED, ...UNVERIFIED] } });
  for (const fn of [on.owner, on.teacher]) {
    const result = await answer(await fn(post(t, { action: 'staff_mfa_status' })));
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { mfa: { enrolled: 1, aal: 'aal1', role: 'teacher', required: true, verified: false, reset: false } });
  }
  const off = backend({ accepted: [{ token: t, sub: TEACHER }] });
  const result = await answer(await off.teacher(post(t, { action: 'staff_mfa_status' })));
  assert.deepEqual(result.body, { mfa: { enrolled: 0, aal: 'aal1', role: null, required: false, verified: false, reset: false } });
  assert.equal(off.calls.length, 0);
  assert.equal(JSON.stringify(result.body).includes('f-1'), false, 'no factor id leaves the server');
  // After an Owner reset (revoke_before set) the teacher's status says so, and an aal2 token issued before it is not "verified".
  const old = token(TEACHER, 'aal2', NOW - 600);
  const reset = backend({ flags: { [STAFF_MFA_TEACHER_FLAG]: 'true' }, accepted: [{ token: old, sub: TEACHER }], revokeBefore: { [TEACHER]: new Date((NOW - 60) * 1000).toISOString() } });
  const after = await answer(await reset.teacher(post(old, { action: 'staff_mfa_status' })));
  assert.deepEqual(after.body, { mfa: { enrolled: 0, aal: 'aal2', role: 'teacher', required: true, verified: false, reset: true } });
});

test('staff_mfa_reset: Owner at aal2 only, never oneself, one audited begin/finish pair and exactly one deleteFactor', async () => {
  const owner = token(OWNER, 'aal2'), ownerAal1 = token(OWNER, 'aal1'), teacher = token(TEACHER, 'aal2');
  const accepted = [{ token: owner, sub: OWNER }, { token: ownerAal1, sub: OWNER }, { token: teacher, sub: TEACHER }];
  const body = { action: 'staff_mfa_reset', target_id: TEACHER, reason: 'lost_device' };
  // Switches OFF on purpose: the reset still needs aal2.
  const b = backend({ accepted, factors: { [OWNER]: VERIFIED, [TEACHER]: VERIFIED } });
  assert.deepEqual(await answer(await b.owner(post(teacher, { ...body, target_id: OWNER }))), { status: 403, body: { error: 'owner_access_required' } });
  assert.deepEqual(await answer(await b.owner(post(ownerAal1, body))), { status: 403, body: { error: 'mfa_required' } });
  assert.deepEqual(await answer(await b.owner(post(owner, { ...body, target_id: OWNER }))), { status: 409, body: { error: 'staff_mfa_self_reset' } });
  for (const bad of [{ reason: 'other' }, { target_id: 'not-a-uuid' }, { reason: undefined }]) {
    assert.equal((await b.owner(post(owner, { ...body, ...bad }))).status, 400);
  }
  assert.equal(b.adminCalls.length, 0);
  assert.equal(b.calls.some(call => call.name === 'mcy_staff_mfa_reset_begin'), false);
  const done = await answer(await b.owner(post(owner, body)));
  assert.deepEqual(done, { status: 200, body: { reset: { status: 'completed', finished_at: '2026-12-19T10:00:00Z', factors_removed: 1, late_factors_removed: 0 } } });
  // The list after finish (round-2 finding 1) finds nothing new: no second delete, no second finish.
  assert.deepEqual(b.adminCalls, [{ op: 'list', userId: TEACHER }, { op: 'delete', id: 'target-factor-1', userId: TEACHER }, { op: 'list', userId: TEACHER }]);
  const begin = b.calls.filter(call => call.name === 'mcy_staff_mfa_reset_begin');
  const finish = b.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish');
  assert.deepEqual(begin.map(call => call.args), [{ p_actor_id: OWNER, p_target_id: TEACHER, p_reason: 'lost_device' }]);
  assert.deepEqual(finish.map(call => [call.args.p_ok, call.args.p_factors_removed, call.args.p_late_factors_removed]), [[true, 1, 0]]);
  assert.equal(JSON.stringify(b.calls).includes('target-factor-1'), false, 'no factor id is written to the log RPCs');
});

test('staff_mfa_reset maps SQL refusals and records a failed Auth call as failed', async () => {
  const owner = token(OWNER, 'aal2');
  const accepted = [{ token: owner, sub: OWNER }];
  const body = { action: 'staff_mfa_reset', target_id: LEARNER, reason: 'changed_device' };
  for (const [message, status] of [['staff_mfa_target_not_staff', 409], ['staff_mfa_reset_in_progress', 409], ['staff_mfa_reset_limit', 429], ['something else', 409]]) {
    const b = backend({ accepted, rpc: { mcy_staff_mfa_reset_begin: async () => ({ data: null, error: { code: 'PT409', message } }) } });
    const result = await answer(await b.owner(post(owner, body)));
    assert.deepEqual([result.status, result.body.error], [status, message === 'something else' ? 'staff_mfa_conflict' : message]);
    assert.equal(b.adminCalls.length, 0);
  }
  for (const admin of ['list-error', 'delete-error']) {
    const b = backend({ accepted, admin });
    assert.deepEqual(await answer(await b.owner(post(owner, body))), { status: 503, body: { error: 'staff_mfa_reset_failed' } });
    assert.deepEqual(b.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish').map(call => call.args.p_ok), [false]);
  }
  const noAdmin = backend({ accepted, admin: 'none' });
  assert.equal((await noAdmin.owner(post(owner, body))).status, 503);
  assert.equal(noAdmin.calls.some(call => call.name === 'mcy_staff_mfa_reset_begin'), false);
  // With the owner switch on, the log is an Owner read behind the gate.
  const gated = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true' }, accepted: [{ token: token(OWNER, 'aal1'), sub: OWNER }] });
  assert.equal((await gated.owner(post(token(OWNER, 'aal1'), { action: 'staff_mfa_reset_log' }))).status, 403);
  const log = await answer(await backend({ accepted }).owner(post(owner, { action: 'staff_mfa_reset_log' })));
  assert.deepEqual(log, { status: 200, body: { items: [] } });
});

test('teacher-collaboration: the staff notification feed and meeting links are gated for staff; learners and the learner feed are not', async () => {
  const aal1 = { [OWNER]: token(OWNER, 'aal1'), [TEACHER]: token(TEACHER, 'aal1'), [LEARNER]: token(LEARNER, 'aal1') };
  const aal2 = { [OWNER]: token(OWNER, 'aal2'), [TEACHER]: token(TEACHER, 'aal2') };
  const accepted = [...Object.entries(aal1), ...Object.entries(aal2)].map(([sub, value]) => ({ token: value, sub }));
  const b = backend({ flags: { [STAFF_MFA_OWNER_FLAG]: 'true', [STAFF_MFA_TEACHER_FLAG]: 'true', MCY_LIVE_CLASSES_ENABLED: 'true' }, accepted,
    factors: { [OWNER]: VERIFIED, [TEACHER]: VERIFIED } });
  const session = '55555555-5555-4555-8555-555555555555';
  const MFA_CODES = ['mfa_required', 'mfa_enrollment_required'];
  const staffOnly = [
    ['notify_list', { scope: 'staff' }], ['notify_unread', { scope: 'staff' }], ['notify_mark_read', { scope: 'staff', all: true }],
    ['live_meeting_link', { session_id: session }],
  ];
  const send = async (bearer, action, payload) => {
    const before = b.calls.length;
    const result = await answer(await b.collaboration(post(bearer, { action, payload })));
    return { ...result, rpcs: b.calls.slice(before).map(call => call.name) };
  };
  for (const [action, payload] of staffOnly) {
    for (const actor of [OWNER, TEACHER]) {
      const refused = await send(aal1[actor], action, payload);
      assert.deepEqual([refused.status, refused.body.error, refused.rpcs], [403, 'mfa_required', ['mcy_staff_mfa_policy']], `${action} aal1 ${ROLES[actor]}`);
      // Past the gate the action's own RPC runs (the fake's answer shape is not the contract's, so the status is not asserted).
      const passed = await send(aal2[actor], action, payload);
      assert.equal(MFA_CODES.includes(passed.body.error), false, `${action} aal2 ${ROLES[actor]}`);
      assert.deepEqual(passed.rpcs.slice(0, 1), ['mcy_staff_mfa_policy']);
      assert.equal(passed.rpcs.length, 2, `${action} aal2: dispatched after the gate`);
    }
    // A learner (no staff role) passes the gate; the action's own RPC decides as before.
    const learner = await send(aal1[LEARNER], action, payload);
    assert.equal(MFA_CODES.includes(learner.body.error), false, `${action} learner`);
    assert.equal(learner.rpcs.length, 2);
  }
  // The learner feed (scope absent or "learner") stays exempt for everyone: no policy read, no refusal.
  for (const payload of [{}, { scope: 'learner' }]) {
    for (const actor of [OWNER, TEACHER, LEARNER]) {
      const result = await send(aal1[actor], 'notify_unread', payload);
      assert.equal(MFA_CODES.includes(result.body.error), false, `notify_unread ${JSON.stringify(payload)} ${ROLES[actor]}`);
      assert.deepEqual(result.rpcs, ['mcy_notify_my_unread']);
      assert.equal(result.rpcs.includes('mcy_staff_mfa_policy'), false);
    }
  }
  // A malformed scope is gated (fail closed) before the contract rejects it.
  assert.equal((await send(aal1[TEACHER], 'notify_unread', { scope: 'STAFF' })).status, 403);
  const own = await send(aal1[TEACHER], 'live_my_entitlements', {});
  assert.equal(MFA_CODES.includes(own.body.error), false, 'the caller\'s own entitlements stay a learner call');
  assert.equal(own.rpcs.includes('mcy_staff_mfa_policy'), false);
});

test('staff_mfa_reset retries a failed finish once; a finish that never lands is reported as unrecorded', async () => {
  const owner = token(OWNER, 'aal2');
  const accepted = [{ token: owner, sub: OWNER }];
  const body = { action: 'staff_mfa_reset', target_id: TEACHER, reason: 'lost_device' };
  let attempts = 0;
  const flaky = backend({ accepted, rpc: { mcy_staff_mfa_reset_finish: async args => (++attempts === 1
    ? { data: null, error: { code: '08006', message: 'connection lost' } }
    : { data: { status: args.p_ok ? 'completed' : 'failed', finished_at: '2026-12-19T10:00:01Z' }, error: null }) } });
  const done = await answer(await flaky.owner(post(owner, body)));
  assert.deepEqual(done, { status: 200, body: { reset: { status: 'completed', finished_at: '2026-12-19T10:00:01Z', factors_removed: 1, late_factors_removed: 0 } } });
  assert.deepEqual(flaky.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish').map(call => call.args.p_ok), [true, true]);
  const down = backend({ accepted, rpc: { mcy_staff_mfa_reset_finish: async () => ({ data: null, error: { code: '08006' } }) } });
  assert.deepEqual(await answer(await down.owner(post(owner, body))), { status: 503, body: { error: 'staff_mfa_reset_unrecorded' } });
  assert.equal(down.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish').length, 2);
  assert.equal(down.adminCalls.filter(call => call.op === 'delete').length, 1, 'the devices are not deleted twice');
});

test('round-2 finding 1: an authenticator enrolled while the reset ran is removed after finish, and finish runs again to end sessions', async () => {
  const owner = token(OWNER, 'aal2');
  const accepted = [{ token: owner, sub: OWNER }];
  const body = { action: 'staff_mfa_reset', target_id: TEACHER, reason: 'suspected_compromise' };
  const begun = new Date();
  const beginRpc = { mcy_staff_mfa_reset_begin: async () => ({ data: { reset_id: '44444444-4444-4444-8444-444444444444', created_at: begun.toISOString() }, error: null }) };
  // Someone holding the password signs in at aal1 between the delete and finish and enrols their own authenticator.
  let enrolled = false;
  const attacker = held => { if (!enrolled) { enrolled = true; held.push({ id: 'attacker-factor', factor_type: 'totp', status: 'verified', created_at: new Date(begun.getTime() + 2000).toISOString() }); } };
  const b = backend({ accepted, rpc: beginRpc, onDelete: attacker,
    targetFactors: [{ id: 'old-factor', factor_type: 'totp', status: 'verified', created_at: '2026-12-01T00:00:00Z' }] });
  const done = await answer(await b.owner(post(owner, body)));
  assert.deepEqual(done, { status: 200, body: { reset: { status: 'completed', finished_at: '2026-12-19T10:00:00Z', factors_removed: 1, late_factors_removed: 1 } } });
  assert.deepEqual(b.adminCalls.filter(call => call.op === 'delete').map(call => call.id), ['old-factor', 'attacker-factor']);
  // The second finish repeats the identical outcome (the SQL treats it as success and ends the target's sessions again).
  const finishes = b.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish').map(call => call.args);
  assert.equal(finishes.length, 2);
  assert.deepEqual(finishes.map(args => args.p_late_factors_removed), [0, 1], 'the count of late authenticators removed is recorded by the second finish');
  assert.deepEqual({ ...finishes[1], p_late_factors_removed: 0 }, finishes[0]);
  const order = b.calls.map(call => call.name).filter(name => name.startsWith('mcy_staff_mfa_reset'));
  assert.deepEqual(order, ['mcy_staff_mfa_reset_begin', 'mcy_staff_mfa_reset_finish', 'mcy_staff_mfa_reset_finish']);
  assert.equal(JSON.stringify(b.calls).includes('attacker-factor'), false, 'no factor id reaches the log RPCs');

  // A factor that existed before the reset and survived (it cannot after an ok reset, but a list may be stale) is left alone: only
  // factors created at or after the start, less a minute of clock skew, or with no readable time, are removed after finish.
  const keep = backend({ accepted, rpc: beginRpc, onDelete: held => { if (!held.some(f => f.id === 'stale')) held.push({ id: 'stale', factor_type: 'totp', status: 'verified', created_at: new Date(begun.getTime() - 120000).toISOString() }, { id: 'no-time', factor_type: 'totp', status: 'unverified' }); } });
  const kept = await answer(await keep.owner(post(owner, body)));
  assert.equal(kept.body.reset.late_factors_removed, 1);
  assert.deepEqual(keep.adminCalls.filter(call => call.op === 'delete').map(call => call.id), ['target-factor-1', 'no-time']);
});

test('round-2 finding 1: when the check after finish cannot run, the Owner is told to reset again (never a plain success)', async () => {
  const owner = token(OWNER, 'aal2');
  const accepted = [{ token: owner, sub: OWNER }];
  const body = { action: 'staff_mfa_reset', target_id: TEACHER, reason: 'lost_device' };
  const listFails = backend({ accepted, listError: n => n === 2 });
  assert.deepEqual(await answer(await listFails.owner(post(owner, body))), { status: 503, body: { error: 'staff_mfa_reset_unchecked' } });
  assert.equal(listFails.calls.filter(call => call.name === 'mcy_staff_mfa_reset_finish').length, 1, 'the reset itself was recorded');
  // A late authenticator removed, but the second finish (ending sessions again) does not land.
  let finishes = 0;
  const late = backend({ accepted,
    onDelete: held => { if (!held.some(f => f.id === 'late')) held.push({ id: 'late', factor_type: 'totp', status: 'verified', created_at: new Date(Date.now() + 1000).toISOString() }); },
    rpc: { mcy_staff_mfa_reset_finish: async () => (++finishes === 1 ? { data: { status: 'completed', finished_at: '2026-12-19T10:00:00Z' }, error: null } : { data: null, error: { code: '08006' } }) } });
  assert.deepEqual(await answer(await late.owner(post(owner, body))), { status: 503, body: { error: 'staff_mfa_reset_unchecked' } });
  // A failed reset is not swept: the Owner runs the reset again, which removes every authenticator.
  const failed = backend({ accepted, admin: 'delete-error' });
  assert.deepEqual(await answer(await failed.owner(post(owner, body))), { status: 503, body: { error: 'staff_mfa_reset_failed' } });
  assert.equal(failed.adminCalls.filter(call => call.op === 'list').length, 1);
});
