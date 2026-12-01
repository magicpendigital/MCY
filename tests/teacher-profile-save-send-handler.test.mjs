import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { emptyProfile } from '../supabase/functions/_shared/teacherProfileContract.ts';

// Fix B5 (Owner 1/12, "save is send"): the Edge actions profile_save_send, profile_status and owner_profile_status. A fake rpc;
// fixtures, not role or staging evidence.
const actor = '59500000-0000-4000-8000-000000000001';
const teacher = '59500000-0000-4000-8000-000000000002';
const profile = (over = {}) => ({ displayName: 'Fictional Teacher', tagline: 'Gentle yoga.', story: '', style: '', suitedFor: '', cautions: '',
  yearsTeaching: null, languages: ['vi'], expertise: [], introVideoId: null, socialLinks: [], ...over });
const status = (over = {}) => ({ public_name: 'Fictional', profile: { state: 'pending', seq: 2, submitted_at: '2026-12-01T03:00:00Z', owner_note: null, has_shown: false,
  draft_complete: true, draft_unsent: false }, portrait: 'none', certificates: { accepted: 1, pending: 0 }, verified: false, names_shown: true, live_courses: 0, page_live: false, ...over });

function harness(rpc) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); return typeof rpc === 'function' ? rpc(name, args) : rpc; } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; } };
}

test('save_send validates before the database, passes the actor from the token and returns the send outcome', async () => {
  for (const body of [{ action: 'profile_save_send', payload: profile({ story: '<b>' }), expectedRevision: 0 }, { action: 'profile_save_send', payload: profile(), expectedRevision: -1 },
    { action: 'profile_save_send', payload: profile() }, { action: 'profile_save_send', payload: profile(), expectedRevision: 0, actorId: teacher }]) {
    const h = harness({ data: null, error: null }); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  for (const sent of ['incomplete', 'limit_reached', 'same_as_shown', 'withdrawn', 'already_waiting', 'sent']) {
    const h = harness({ data: { revision: 3, sent, ...(sent === 'sent' ? { seq: 4 } : {}) }, error: null });
    const r = await h.run({ action: 'profile_save_send', payload: emptyProfile(), expectedRevision: 2 });
    assert.deepEqual([r.status, r.body.receipt.sent, r.body.published, h.calls[0].name, h.calls[0].args.p_actor_id, h.calls[0].args.p_expected_revision],
      [200, sent, false, 'mcy_teacher_profile_save_send', actor, 2]);
  }
  // An answer outside the contract is an uncertain result, never a success.
  assert.equal((await harness({ data: { revision: 3, sent: 'approved' }, error: null }).run({ action: 'profile_save_send', payload: profile(), expectedRevision: 2 })).status, 503);
  const errors = [[{ code: 'PT409', message: 'profile_conflict' }, 409, 'profile_conflict'], [{ code: '42501', message: 'active_teacher_required' }, 403, 'active_teacher_required'],
    [{ code: '22023', message: 'invalid_profile' }, 400, 'invalid_profile'], [{ code: 'XX000', message: 'secret detail' }, 503, 'profile_result_uncertain']];
  for (const [error, code, name] of errors) {
    const r = await harness({ data: null, error }).run({ action: 'profile_save_send', payload: profile(), expectedRevision: 1 });
    assert.deepEqual([r.status, r.body.error], [code, name]);
  }
});

test('profile_status reads the caller only; owner_profile_status names a teacher; both check the answer shape', async () => {
  const h = harness({ data: status(), error: null });
  const r = await h.run({ action: 'profile_status' });
  assert.deepEqual([r.status, r.body.status.profile.state, h.calls[0].name, h.calls[0].args], [200, 'pending', 'mcy_teacher_profile_status', { p_actor_id: actor, p_teacher_id: null }]);
  const extra = harness({ data: status(), error: null });
  assert.equal((await extra.run({ action: 'profile_status', teacherId: teacher })).status, 400);
  assert.equal(extra.calls.length, 0);
  const o = harness({ data: status({ page_live: true, live_courses: 2 }), error: null });
  const owner = await o.run({ action: 'owner_profile_status', teacherId: teacher });
  assert.deepEqual([owner.status, owner.body.status.page_live, o.calls[0].args], [200, true, { p_actor_id: actor, p_teacher_id: teacher }]);
  for (const body of [{ action: 'owner_profile_status' }, { action: 'owner_profile_status', teacherId: 'not-a-uuid' }]) {
    const x = harness({ data: status(), error: null }); assert.equal((await x.run(body)).status, 400); assert.equal(x.calls.length, 0);
  }
  assert.equal((await harness({ data: { profile: {} }, error: null }).run({ action: 'profile_status' })).status, 503);
  const denied = await harness({ data: null, error: { code: '42501', message: 'content_review_access_required' } }).run({ action: 'profile_status' });
  assert.deepEqual([denied.status, denied.body.error], [403, 'profile_access_required']);
  const missing = await harness({ data: null, error: { code: '22023', message: 'teacher_not_found' } }).run({ action: 'owner_profile_status', teacherId: teacher });
  assert.deepEqual([missing.status, missing.body.error], [404, 'teacher_not_found']);
});
