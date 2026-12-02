import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { certificateConsentVersion, validCertificate, validUpload } from '../supabase/functions/_shared/teacherCertificateContract.ts';

// Wave B, slice B2: Edge actions for yoga certificates. A fake rpc and a fake Storage; fixtures, not role or staging evidence.
const actor = '59100000-0000-4000-8000-000000000001';
const teacher = '59100000-0000-4000-8000-000000000002';
const cert = '59100000-0000-4000-8000-0000000000c1';
const path = `certificates/${actor}/${cert}`;
const fields = (over = {}) => ({ title: 'RYT 200', issuer: 'Fictional School', issuedYear: 2020, verifyUrl: '', ...over });

function harness(options = {}) {
  const calls = [], storage = [];
  const files = {
    createSignedUploadUrl: async p => { storage.push(['upload_url', p]); return options.uploadUrl ?? { data: { signedUrl: 'https://x.invalid/u', token: 'fictional-token', path: p }, error: null }; },
    createSignedUrls: async (paths, seconds) => { storage.push(['sign', paths, seconds]); return { data: [{ path: paths[0], signedUrl: 'https://x.invalid/s', error: null }], error: null }; },
    list: async (folder, opts) => { storage.push(['list', folder, opts.search]); return options.list ?? { data: [{ name: cert, metadata: { size: 2048, mimetype: 'image/jpeg' } }], error: null }; },
    remove: async paths => { storage.push(['remove', paths]); return options.remove ?? { data: [], error: null }; },
  };
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); const out = typeof options.rpc === 'function' ? options.rpc(name, args) : options.rpc; return out ?? { data: { id: cert, path }, error: null }; },
        storage: { from: bucket => { storage.push(['bucket', bucket]); return files; } } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, storage, run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; } };
}

test('the field rules match the database', () => {
  const now = new Date('2026-11-29T00:00:00Z');
  assert.equal(validCertificate(fields(), now), true);
  assert.equal(validCertificate(fields({ verifyUrl: 'https://example.test/check?id=1' }), now), true);
  for (const bad of [fields({ title: '' }), fields({ title: ' x' }), fields({ issuer: '<b>' }), fields({ issuedYear: 1949 }), fields({ issuedYear: 2027 }),
    fields({ issuedYear: '2020' }), fields({ verifyUrl: 'http://example.test' }), fields({ verifyUrl: 'javascript:x' }), { ...fields(), extra: 1 }, null]) {
    assert.equal(validCertificate(bad, now), false, JSON.stringify(bad));
  }
  assert.equal(validUpload('application/pdf', 10 * 1024 * 1024), true);
  for (const [m, s] of [['image/gif', 1], ['image/png', 0], ['image/png', 10 * 1024 * 1024 + 1], ['image/png', 1.5]]) assert.equal(validUpload(m, s), false);
});

test('begin checks consent and fields first, reserves the row, then signs a one-time upload into the private bucket', async () => {
  for (const body of [{ action: 'certificate_begin', fields: fields(), mime: 'image/jpeg', size: 10, consentVersion: 'old' },
    { action: 'certificate_begin', fields: fields({ title: '' }), mime: 'image/jpeg', size: 10, consentVersion: certificateConsentVersion },
    { action: 'certificate_begin', fields: fields(), mime: 'image/gif', size: 10, consentVersion: certificateConsentVersion },
    { action: 'certificate_begin', fields: fields(), mime: 'image/jpeg', size: 10, consentVersion: certificateConsentVersion, teacherId: teacher }]) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const h = harness();
  const r = await h.run({ action: 'certificate_begin', fields: fields(), mime: 'image/png', size: 4096, consentVersion: certificateConsentVersion });
  assert.deepEqual([r.status, r.body], [200, { id: cert, path, token: 'fictional-token', bucket: 'teacher-private' }]);
  assert.deepEqual(h.calls[0], { name: 'mcy_teacher_certificate_begin', args: { p_actor_id: actor, p_title: 'RYT 200', p_issuer: 'Fictional School', p_issued_year: 2020,
    p_verify_url: '', p_mime: 'image/png', p_size: 4096, p_consent_version: certificateConsentVersion } });
  assert.deepEqual(h.storage.filter(s => s[0] !== 'bucket'), [['upload_url', path]]);
  assert.ok(h.storage.every(s => s[0] !== 'bucket' || s[1] === 'teacher-private'));
  const bad = harness({ rpc: { data: { id: cert, path: '../public/x' }, error: null } });
  assert.equal((await bad.run({ action: 'certificate_begin', fields: fields(), mime: 'image/png', size: 1, consentVersion: certificateConsentVersion })).status, 503);
  assert.equal(bad.storage.filter(s => s[0] === 'upload_url').length, 0, 'an unexpected path is never signed');
});

test('finish trusts the size and type Storage recorded, not the client, and removes a file that breaks the rules', async () => {
  const h = harness({ rpc: { data: { id: cert, status: 'pending', unchanged: false }, error: null } });
  const r = await h.run({ action: 'certificate_finish', certificateId: cert });
  assert.equal(r.status, 200);
  assert.deepEqual(h.storage.find(s => s[0] === 'list'), ['list', `certificates/${actor}`, cert]);
  assert.deepEqual(h.calls[0].args, { p_actor_id: actor, p_id: cert, p_size: 2048, p_mime: 'image/jpeg' });
  const missing = harness({ list: { data: [], error: null } });
  assert.deepEqual([(await missing.run({ action: 'certificate_finish', certificateId: cert })).body, missing.calls.length], [{ error: 'upload_missing' }, 0]);
  const big = harness({ list: { data: [{ name: cert, metadata: { size: 11 * 1024 * 1024, mimetype: 'image/jpeg' } }], error: null } });
  assert.equal((await big.run({ action: 'certificate_finish', certificateId: cert })).body.error, 'upload_mismatch');
  assert.deepEqual(big.storage.find(s => s[0] === 'remove'), ['remove', [path]]);
  assert.equal(big.calls.length, 0);
  assert.equal((await harness().run({ action: 'certificate_finish', certificateId: 'nope' })).status, 400);
});

test('open signs for five minutes only after the database allows it; delete removes the file and clears the queue', async () => {
  const o = harness({ rpc: { data: { id: cert, path, mime: 'application/pdf' }, error: null } });
  const r = await o.run({ action: 'certificate_open', certificateId: cert });
  assert.deepEqual([r.status, r.body.expiresIn, r.body.mime, o.storage.find(s => s[0] === 'sign')], [200, 300, 'application/pdf', ['sign', [path], 300]]);
  const denied = harness({ rpc: { data: null, error: { code: '22023', message: 'certificate_not_found' } } });
  assert.deepEqual([(await denied.run({ action: 'certificate_open', certificateId: cert })).status, denied.storage.filter(s => s[0] === 'sign').length], [404, 0]);

  const d = harness({ rpc: name => name === 'mcy_teacher_certificate_delete' ? { data: { id: cert, path, badge: { on: false } }, error: null } : { data: { removed: 1 }, error: null } });
  const gone = await d.run({ action: 'certificate_delete', certificateId: cert });
  assert.deepEqual([gone.status, gone.body.receipt.fileRemoved, d.calls.map(c => c.name)], [200, true,
    // Slice C2: the delete is now preceded by the public-choice read and followed by the public-file sweep (this fake answers every rpc alike, so the read is "unknown" and the snapshot is rebuilt).
    ['mcy_teacher_certificate_public_read', 'mcy_teacher_certificate_delete', 'mcy_storage_cleanup_done', 'mcy_teacher_snapshot_refresh', 'mcy_certificate_public_cleanup_claim']]);
  // Slice B3: a badge that turned off republishes through the teacher's refresh; the fake Storage has no upload, so it reports false.
  assert.deepEqual([d.calls[3].args, gone.body.snapshotSynced], [{ p_actor_id: actor }, false]);
  const stuck = harness({ remove: { data: null, error: { message: 'down' } }, rpc: { data: { id: cert, path }, error: null } });
  const later = await stuck.run({ action: 'certificate_delete', certificateId: cert });
  assert.deepEqual([later.status, later.body.receipt.fileRemoved, stuck.calls.filter(c => c.name === 'mcy_storage_cleanup_done').length], [200, false, 0], 'the file stays queued when Storage fails (never confirmed)');
});

test('Owner decisions validate the note; the pending list also sweeps queued files', async () => {
  const bad = [{ action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'accepted' },
    { action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'not_accepted', note: ' ' },
    { action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'deleted', note: 'x' },
    { action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'accepted', note: '<b>' },
    { action: 'owner_certificate_decide', teacherId: 'x', certificateId: cert, decision: 'accepted', note: 'ok' }];
  for (const body of bad) { const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0); }
  const d = harness({ rpc: { data: { id: cert, status: 'accepted', badge: { on: true } }, error: null } });
  await d.run({ action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'accepted', note: '  Checked the registry. ' });
  assert.deepEqual(d.calls[0].args, { p_actor_id: actor, p_teacher_id: teacher, p_id: cert, p_decision: 'accepted', p_note: 'Checked the registry.' });

  const p = harness({ rpc: name => name === 'mcy_owner_teacher_certificates_pending' ? { data: { items: [{ teacher_id: teacher, count: 2 }] }, error: null }
    : name === 'mcy_owner_storage_cleanup_claim' ? { data: { paths: [path, '../evil'] }, error: null } : { data: { removed: 1 }, error: null } });
  const r = await p.run({ action: 'owner_certificates_pending' });
  assert.deepEqual(r.body.items, [{ teacher_id: teacher, count: 2 }]);
  assert.deepEqual(p.storage.find(s => s[0] === 'remove'), ['remove', [path]], 'only well-formed queued paths are removed');
  assert.deepEqual(p.calls.at(-1), { name: 'mcy_storage_cleanup_done', args: { p_actor_id: actor, p_paths: [path] } });
});

test('database refusals map to stable codes and never echo details', async () => {
  const cases = [[{ code: 'PT409', message: 'certificate_conflict' }, 409, 'certificate_conflict'], [{ code: 'PT429', message: 'x' }, 429, 'certificate_limit_reached'],
    [{ code: '42501', message: 'active_teacher_required' }, 403, 'active_teacher_required'], [{ code: '42501', message: 'content_review_access_required' }, 403, 'certificate_access_required'],
    [{ code: '22023', message: 'certificate_not_found' }, 404, 'certificate_not_found'], [{ code: '22023', message: 'secret' }, 400, 'invalid_certificate'],
    [{ code: 'XX000', message: 'connection lost at host' }, 503, 'certificate_result_uncertain']];
  for (const [error, status, code] of cases) {
    const h = harness({ rpc: { data: null, error } });
    const r = await h.run({ action: 'certificates_read' });
    assert.deepEqual([r.status, r.body], [status, { error: code }]);
  }
});
