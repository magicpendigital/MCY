import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { portraitConsentVersion, portraitMaxBytes, validPortraitUpload } from '../supabase/functions/_shared/teacherPortraitContract.ts';

// Wave B, slice B4: Edge actions for the teacher portrait. A fake rpc and a fake Storage; fixtures, not role or staging evidence.
const actor = '59400000-0000-4000-8000-000000000001';
const teacher = '59400000-0000-4000-8000-000000000002';
const pid = '59400000-0000-4000-8000-0000000000a1';
const path = `portraits/${actor}/${pid}`;
const tpath = `portraits/${teacher}/${pid}`;
const pub = 'a'.repeat(32) + '.jpg';
const snapshot = { display: { discover_order: [], policies: { show_teacher_names: true, ai_image_label: false }, editors_choice: [] }, display_version: 1, items: [], teachers: [] };

function harness(options = {}) {
  const calls = [], storage = [];
  const files = bucket => ({
    createSignedUploadUrl: async p => { storage.push(['upload_url', bucket, p]); return { data: { signedUrl: 'https://x.invalid/u', token: 'fictional-token', path: p }, error: null }; },
    createSignedUrls: async (paths, seconds) => { storage.push(['sign', bucket, paths, seconds]); return { data: [{ path: paths[0], signedUrl: 'https://x.invalid/s', error: null }], error: null }; },
    list: async (folder, opts) => { storage.push(['list', bucket, folder, opts.search]); return options.list ?? { data: [{ name: pid, metadata: { size: 80_000, mimetype: 'image/jpeg' } }], error: null }; },
    remove: async paths => { storage.push(['remove', bucket, paths]); return options.remove ?? { data: [], error: null }; },
    copy: async (from, to, opts) => { storage.push(['copy', bucket, from, to, opts.destinationBucket]); return options.copy ?? { data: {}, error: null }; },
    upload: async p => { storage.push(['upload', bucket, p]); return { data: {}, error: null }; },
  });
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => {
        calls.push({ name, args });
        if (name === 'mcy_content_snapshot' || name === 'mcy_teacher_snapshot_refresh') return { data: snapshot, error: null };
        if (name === 'mcy_portrait_cleanup_done') return { data: { removed: args.p_paths.length }, error: null };
        const out = typeof options.rpc === 'function' ? options.rpc(name, args) : options.rpc;
        return out ?? { data: { id: pid, path }, error: null };
      }, storage: { from: files } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, storage, names: () => calls.map(c => c.name), run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; } };
}

test('the file rules match the database', () => {
  assert.equal(validPortraitUpload('image/jpeg', 1), true);
  assert.equal(validPortraitUpload('image/jpeg', portraitMaxBytes), true);
  for (const [m, s] of [['image/png', 10], ['image/jpeg', 0], ['image/jpeg', portraitMaxBytes + 1], ['image/jpeg', 1.5], ['image/jpeg', '10']]) assert.equal(validPortraitUpload(m, s), false);
});

test('begin checks consent and size first, then signs a one-time upload into the private bucket only', async () => {
  for (const body of [{ action: 'portrait_begin', size: 10, consentVersion: 'old' }, { action: 'portrait_begin', size: portraitMaxBytes + 1, consentVersion: portraitConsentVersion },
    { action: 'portrait_begin', size: 10, consentVersion: portraitConsentVersion, teacherId: teacher }]) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const h = harness();
  const r = await h.run({ action: 'portrait_begin', size: 90_000, consentVersion: portraitConsentVersion });
  assert.deepEqual([r.status, r.body], [200, { id: pid, path, token: 'fictional-token', bucket: 'teacher-private' }]);
  assert.deepEqual(h.calls[0], { name: 'mcy_teacher_portrait_begin', args: { p_actor_id: actor, p_size: 90_000, p_consent_version: portraitConsentVersion } });
  assert.deepEqual(h.storage, [['upload_url', 'teacher-private', path]]);
  for (const bad of [tpath, '../teacher-public/x', `certificates/${actor}/${pid}`]) {
    const b = harness({ rpc: { data: { id: pid, path: bad }, error: null } });
    assert.equal((await b.run({ action: 'portrait_begin', size: 1, consentVersion: portraitConsentVersion })).status, 503, bad);
    assert.equal(b.storage.length, 0, 'an unexpected path is never signed');
  }
  const limit = harness({ rpc: { data: null, error: { code: 'PT429', message: 'portrait_limit_reached' } } });
  assert.deepEqual((await limit.run({ action: 'portrait_begin', size: 1, consentVersion: portraitConsentVersion })), { status: 429, body: { error: 'portrait_limit_reached' } });
});

test('finish trusts what Storage recorded, removes a file that breaks the rules, and removes a withdrawn file', async () => {
  const old = `portraits/${actor}/59400000-0000-4000-8000-0000000000a0`;
  const h = harness({ rpc: { data: { id: pid, status: 'pending', unchanged: false, superseded: [old, tpath] }, error: null } });
  const r = await h.run({ action: 'portrait_finish', portraitId: pid });
  assert.deepEqual([r.status, r.body], [200, { receipt: { id: pid, status: 'pending', unchanged: false } }]);
  assert.deepEqual(h.calls[0].args, { p_actor_id: actor, p_id: pid, p_size: 80_000, p_mime: 'image/jpeg' });
  assert.deepEqual(h.storage.filter(s => s[0] === 'remove'), [['remove', 'teacher-private', [old]]], 'only the actor\'s own withdrawn file');
  assert.deepEqual(h.calls[1], { name: 'mcy_portrait_cleanup_done', args: { p_actor_id: actor, p_bucket: 'teacher-private', p_paths: [old] } });
  for (const meta of [{ size: portraitMaxBytes + 1, mimetype: 'image/jpeg' }, { size: 100, mimetype: 'image/png' }]) {
    const b = harness({ list: { data: [{ name: pid, metadata: meta }], error: null } });
    assert.equal((await b.run({ action: 'portrait_finish', portraitId: pid })).body.error, 'upload_mismatch');
    assert.deepEqual(b.storage.find(s => s[0] === 'remove'), ['remove', 'teacher-private', [path]]);
    assert.equal(b.calls.length, 0);
  }
  const missing = harness({ list: { data: [], error: null } });
  assert.deepEqual([(await missing.run({ action: 'portrait_finish', portraitId: pid })).body, missing.calls.length], [{ error: 'upload_missing' }, 0]);
});

test('approve copies the file to its random public name, confirms the copy, then rebuilds the snapshot', async () => {
  const h = harness({ rpc: name => name === 'mcy_owner_teacher_portrait_decide' ? { data: { id: pid, status: 'approved', path: tpath, public_path: pub }, error: null }
    : { data: { id: pid, public_path: pub, replaced: 0 }, error: null } });
  const r = await h.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'approved', note: '' });
  assert.deepEqual([r.status, r.body], [200, { receipt: { id: pid, status: 'approved' }, published: true, snapshotSynced: true }]);
  assert.deepEqual(h.names(), ['mcy_owner_teacher_portrait_decide', 'mcy_owner_teacher_portrait_published', 'mcy_content_snapshot', 'mcy_content_snapshot']); // K1: second read verifies the write
  assert.deepEqual(h.storage.filter(s => s[0] !== 'upload'), [['copy', 'teacher-private', tpath, pub, 'teacher-public']]);
  // A copy that already exists counts as done; any other copy failure leaves the portrait unpublished and the snapshot untouched.
  const again = harness({ copy: { data: null, error: { message: 'The resource already exists', statusCode: '409' } },
    rpc: name => name === 'mcy_owner_teacher_portrait_decide' ? { data: { id: pid, status: 'approved', path: tpath, public_path: pub }, error: null } : { data: { id: pid }, error: null } });
  assert.equal((await again.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'approved' })).body.published, true);
  const fail = harness({ copy: { data: null, error: { message: 'boom', statusCode: '500' } },
    rpc: { data: { id: pid, status: 'approved', path: tpath, public_path: pub }, error: null } });
  const f = await fail.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'approved' });
  assert.deepEqual([f.status, f.body.published, fail.names()], [200, false, ['mcy_owner_teacher_portrait_decide']]);
});

test('publish retries only an approved, unconfirmed portrait', async () => {
  const h = harness({ rpc: name => name === 'mcy_owner_teacher_portrait_unpublished' ? { data: { id: pid, path: tpath, public_path: pub }, error: null } : { data: { id: pid }, error: null } });
  const r = await h.run({ action: 'owner_portrait_publish', teacherId: teacher, portraitId: pid });
  assert.deepEqual([r.status, r.body.published, h.names()], [200, true, ['mcy_owner_teacher_portrait_unpublished', 'mcy_owner_teacher_portrait_published', 'mcy_content_snapshot', 'mcy_content_snapshot']]);
  const done = harness({ rpc: { data: null, error: { code: 'PT409', message: 'portrait_conflict' } } });
  assert.deepEqual(await done.run({ action: 'owner_portrait_publish', teacherId: teacher, portraitId: pid }), { status: 409, body: { error: 'portrait_conflict' } });
  assert.equal(done.storage.length, 0);
});

test('not approved needs a note; removed withdraws from the page first, then removes the public file', async () => {
  for (const body of [{ decision: 'not_approved', note: '' }, { decision: 'removed', note: ' ' }, { decision: 'approved', note: 'x'.repeat(501) }, { decision: 'maybe', note: 'x' },
    { decision: 'not_approved', note: '<b>' }]) {
    const h = harness(); assert.equal((await h.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, ...body })).body.error, 'invalid_decision'); assert.equal(h.calls.length, 0);
  }
  const no = harness({ rpc: { data: { id: pid, status: 'not_approved', path: tpath, public_path: null }, error: null } });
  const n = await no.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'not_approved', note: ' Ảnh hơi tối ' });
  assert.deepEqual([n.body, no.calls[0].args.p_note, no.storage.length], [{ receipt: { id: pid, status: 'not_approved' } }, 'Ảnh hơi tối', 0]);
  const rm = harness({ rpc: { data: { id: pid, status: 'removed', path: tpath, public_path: pub }, error: null } });
  const x = await rm.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'removed', note: 'Đổi ảnh khác' });
  assert.deepEqual(x.body, { receipt: { id: pid, status: 'removed', fileRemoved: true }, snapshotSynced: true });
  assert.deepEqual(rm.names(), ['mcy_owner_teacher_portrait_decide', 'mcy_content_snapshot', 'mcy_content_snapshot', 'mcy_portrait_cleanup_done']);
  assert.deepEqual(rm.storage.filter(s => s[0] === 'remove'), [['remove', 'teacher-public', [pub]]]);
  const self = harness({ rpc: { data: null, error: { code: '42501', message: 'self_review_not_allowed' } } });
  assert.deepEqual(await self.run({ action: 'owner_portrait_decide', teacherId: teacher, portraitId: pid, decision: 'approved' }), { status: 403, body: { error: 'self_review_not_allowed' } });
});

test('the teacher deleting a shown portrait takes it off the page, then removes both files', async () => {
  const h = harness({ rpc: { data: { id: pid, path, public_path: pub, was_shown: true }, error: null } });
  const r = await h.run({ action: 'portrait_delete', portraitId: pid });
  assert.deepEqual(r.body, { receipt: { id: pid, fileRemoved: true }, snapshotSynced: true });
  assert.deepEqual(h.names(), ['mcy_teacher_portrait_delete', 'mcy_teacher_snapshot_refresh', 'mcy_teacher_snapshot_refresh', 'mcy_portrait_cleanup_done', 'mcy_portrait_cleanup_done']);
  assert.deepEqual(h.storage.filter(s => s[0] === 'remove'), [['remove', 'teacher-private', [path]], ['remove', 'teacher-public', [pub]]]);
  const quiet = harness({ rpc: { data: { id: pid, path, public_path: null, was_shown: false }, error: null }, remove: { data: null, error: { message: 'down' } } });
  const q = await quiet.run({ action: 'portrait_delete', portraitId: pid });
  assert.deepEqual([q.body, quiet.names()], [{ receipt: { id: pid, fileRemoved: false } }, ['mcy_teacher_portrait_delete']], 'a failed removal stays queued');
});

test('open signs the private file for five minutes after the database allows it; the Owner visit sweeps the queue', async () => {
  const o = harness({ rpc: { data: { id: pid, path: tpath }, error: null } });
  const r = await o.run({ action: 'portrait_open', portraitId: pid });
  assert.deepEqual([r.body, o.storage], [{ url: 'https://x.invalid/s', expiresIn: 300 }, [['sign', 'teacher-private', [tpath], 300]]]);
  const denied = harness({ rpc: { data: null, error: { code: '22023', message: 'portrait_not_found' } } });
  assert.deepEqual([(await denied.run({ action: 'portrait_open', portraitId: pid })).status, denied.storage.length], [404, 0]);
  const p = harness({ rpc: name => name === 'mcy_owner_portrait_cleanup_claim'
    ? { data: { items: [{ bucket: 'teacher-private', path: tpath }, { bucket: 'teacher-public', path: pub }, { bucket: 'teacher-public', path: '../x' }, { bucket: 'content-published', path: 'manifest.json' }] }, error: null }
    : { data: { items: [{ teacher_id: teacher, id: pid }], unpublished: [] }, error: null } });
  const pend = await p.run({ action: 'owner_portraits_pending' });
  assert.deepEqual(pend.body, { items: [{ teacher_id: teacher, id: pid }], unpublished: [] });
  assert.deepEqual(p.storage.filter(s => s[0] === 'remove'), [['remove', 'teacher-private', [tpath]], ['remove', 'teacher-public', [pub]]]);
  const learner = harness({ rpc: { data: null, error: { code: '42501', message: 'content_review_access_required' } } });
  assert.deepEqual(await learner.run({ action: 'portrait_read' }), { status: 403, body: { error: 'content_review_access_required' } });
  assert.equal((await harness().run({ action: 'portrait_read', extra: 1 })).status, 400);
});
