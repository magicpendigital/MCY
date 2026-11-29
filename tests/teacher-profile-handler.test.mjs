import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { emptyProfile, flaggedWords, normalizeProfile, validProfile, expertiseOptions } from '../supabase/functions/_shared/teacherProfileContract.ts';

// Wave B, slice B1: Edge actions for the teacher profile. A fake rpc; fixtures, not role or staging evidence.
const actor = '59000000-0000-4000-8000-000000000001';
const teacher = '59000000-0000-4000-8000-000000000002';
const profile = (over = {}) => ({ displayName: 'Fictional Teacher', tagline: 'Gentle yoga.', story: 'Story.\nMore.', style: '', suitedFor: '', cautions: 'Stop if it hurts.',
  yearsTeaching: 6, languages: ['vi'], expertise: ['hatha'], introVideoId: null, socialLinks: [], ...over });

function harness(options = {}) {
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: options.identity === false ? null : { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); const out = typeof options.rpc === 'function' ? options.rpc(name, args) : options.rpc; return out ?? { data: { revision: 1 }, error: null }; } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, run: async (body, token = true) => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer fictional-only' } : {}) }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; } };
}

test('the contract matches the database rules and the Owner-approved chip list', () => {
  assert.deepEqual(expertiseOptions.map(o => o.label), ['Hatha', 'Yoga nhẹ', 'Yin', 'Cho người ngồi văn phòng', 'Thở', 'Thiền ngắn']);
  assert.equal(validProfile(profile(), true), true);
  assert.equal(validProfile(emptyProfile(), false), true);
  assert.equal(validProfile(emptyProfile(), true), false);
  for (const bad of [{ ...profile(), extra: 1 }, profile({ story: '<i>x</i>' }), profile({ tagline: 'a\nb' }), profile({ expertise: ['therapy'] }), profile({ languages: [] }),
    profile({ yearsTeaching: 61 }), profile({ introVideoId: 'abc' }), profile({ socialLinks: ['http://x.test'] }), profile({ displayName: ' x' })]) {
    assert.equal(validProfile(bad, true), false, JSON.stringify(bad));
  }
  const n = normalizeProfile({ ...profile(), displayName: '  Name   Two ', story: ' a \r\n\r\n\r\n b ', expertise: ['yin', 'hatha'], languages: ['en', 'vi'] });
  assert.deepEqual([n.displayName, n.story, n.expertise, n.languages], ['Name Two', 'a\n\nb', ['hatha', 'yin'], ['vi', 'en']]);
  assert.deepEqual(Object.keys(n), Object.keys(profile()));
  assert.deepEqual(flaggedWords(profile({ story: 'Yoga giúp chữa đau lưng, cam kết hiệu quả.', tagline: 'Trình độ cao' })), ['chữa', 'cam kết']);
  assert.deepEqual(flaggedWords(profile({ story: 'Điều trị' })), ['trị']);
  assert.deepEqual(flaggedWords(profile()), []);
});

test('the actor comes from the token, unknown keys are refused, and nothing reaches the database without identity', async () => {
  const none = harness({ identity: false });
  assert.equal((await none.run({ action: 'profile_read' })).status, 401);
  assert.equal(none.calls.length, 0);
  const h = harness({ rpc: { data: { draft: null, versions: [] }, error: null } });
  const r = await h.run({ action: 'profile_read' });
  assert.deepEqual([r.status, h.calls[0].name, h.calls[0].args], [200, 'mcy_teacher_profile_read', { p_actor_id: actor }]);
  for (const body of [{ action: 'profile_read', actorId: teacher }, { action: 'owner_profiles_pending', teacherId: teacher }]) {
    const x = harness(); assert.equal((await x.run(body)).status, 400); assert.equal(x.calls.length, 0);
  }
});

test('save and submit validate before the database and pass the expected revision', async () => {
  for (const body of [{ action: 'profile_save', payload: profile({ story: '<b>' }), expectedRevision: 0 }, { action: 'profile_save', payload: profile(), expectedRevision: -1 },
    { action: 'profile_save', payload: profile() }, { action: 'profile_submit', expectedRevision: 0 }, { action: 'profile_submit', expectedRevision: '2' }]) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const s = harness();
  const saved = await s.run({ action: 'profile_save', payload: emptyProfile(), expectedRevision: 0 });
  assert.deepEqual([saved.status, s.calls[0].name, s.calls[0].args.p_expected_revision, s.calls[0].args.p_payload.languages], [200, 'mcy_teacher_profile_save', 0, ['vi']]);
  const u = harness({ rpc: { data: { seq: 2, unchanged: false }, error: null } });
  const sub = await u.run({ action: 'profile_submit', expectedRevision: 3 });
  assert.deepEqual([sub.status, sub.body.receipt.seq, sub.body.published, u.calls[0].args], [200, 2, false, { p_actor_id: actor, p_expected_revision: 3 }]);
});

test('Owner actions check the teacher id, the decision and the note before calling the database', async () => {
  const bad = [{ action: 'owner_profile_read', teacherId: 'not-a-uuid' }, { action: 'owner_profile_decide', teacherId: teacher, seq: 1, decision: 'superseded' },
    { action: 'owner_profile_decide', teacherId: teacher, seq: 0, decision: 'approved' }, { action: 'owner_profile_decide', teacherId: teacher, seq: 1, decision: 'changes_requested' },
    { action: 'owner_profile_decide', teacherId: teacher, seq: 1, decision: 'changes_requested', note: '   ' }, { action: 'owner_profile_decide', teacherId: teacher, seq: 1, decision: 'approved', note: 'x'.repeat(1001) },
    { action: 'owner_internal_save', teacherId: teacher, ownerNote: 'x', inviteReason: '<b>', expectedRevision: 0 },
    { action: 'owner_internal_save', teacherId: teacher, ownerNote: 'x'.repeat(2001), inviteReason: '', expectedRevision: 0 }, { action: 'owner_internal_save', teacherId: teacher, ownerNote: '', inviteReason: '' }];
  for (const body of bad) { const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0); }
  const d = harness({ rpc: { data: { seq: 2, decision: 'approved' }, error: null } });
  const r = await d.run({ action: 'owner_profile_decide', teacherId: teacher, seq: 2, decision: 'approved' });
  assert.deepEqual([r.status, d.calls[0].name, d.calls[0].args], [200, 'mcy_owner_teacher_profile_decide', { p_actor_id: actor, p_teacher_id: teacher, p_seq: 2, p_decision: 'approved', p_note: null }]);
  const i = harness();
  await i.run({ action: 'owner_internal_save', teacherId: teacher, ownerNote: 'Fictional note', inviteReason: '', expectedRevision: 0 });
  assert.deepEqual(i.calls[0].args, { p_actor_id: actor, p_teacher_id: teacher, p_owner_note: 'Fictional note', p_invite_reason: '', p_expected_revision: 0 });
  const p = harness({ rpc: { data: { items: [{ teacher_id: teacher, seq: 1 }] }, error: null } });
  assert.deepEqual((await p.run({ action: 'owner_profiles_pending' })).body.items, [{ teacher_id: teacher, seq: 1 }]);
});

test('database refusals map to stable codes and never echo details', async () => {
  const cases = [[{ code: 'PT409', message: 'profile_conflict' }, 409, 'profile_conflict'], [{ code: 'PT429', message: 'profile_limit_reached' }, 429, 'profile_limit_reached'],
    [{ code: '42501', message: 'owner_access_required' }, 403, 'owner_access_required'], [{ code: '42501', message: 'active_teacher_required' }, 403, 'active_teacher_required'],
    [{ code: '42501', message: 'secret detail' }, 403, 'profile_access_required'], [{ code: '22023', message: 'profile_unchanged' }, 400, 'profile_unchanged'],
    [{ code: '22023', message: 'teacher_not_found' }, 404, 'teacher_not_found'], [{ code: '22023', message: 'other detail' }, 400, 'invalid_profile'],
    [{ code: 'XX000', message: 'connection lost at host' }, 503, 'profile_result_uncertain']];
  for (const [error, status, code] of cases) {
    const h = harness({ rpc: { data: null, error } });
    const r = await h.run({ action: 'profile_submit', expectedRevision: 1 });
    assert.deepEqual([r.status, r.body], [status, { error: code }]);
  }
});
