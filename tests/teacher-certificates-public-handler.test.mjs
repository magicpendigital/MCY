import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { buildManifest } from '../supabase/functions/_shared/contentPublication.ts';
import {
  certificatePublicBucket, certificatePublicConsentVersion, certificatePublicName, certificateRedactedPath, matchesFileSignature, readPublicItems,
} from '../supabase/functions/_shared/teacherCertificateContract.ts';

// Slice C2 (Owner 2/12): Edge actions that show a yoga certificate on the teacher page. A fake rpc and a fake Storage built from the
// signatures in the C1 migration; fixtures, not role or staging evidence. NOTHING here ran against Supabase, and the migration is
// not applied (legal question Q2 is open).
const teacher = '59200000-0000-4000-8000-000000000001';
const owner = '59200000-0000-4000-8000-000000000002';
const otherTeacher = '59200000-0000-4000-8000-000000000003';
const cert = '59200000-0000-4000-8000-0000000000c1';
const redName = 'r-59200000-0000-4000-8000-0000000000d1';
const origPath = `certificates/${teacher}/${cert}`;
const redPath = `certificates/${teacher}/${redName}`;
const pub = 'a'.repeat(32) + '.jpg', pubPdf = 'b'.repeat(32) + '.pdf';
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);
const pdf = new TextEncoder().encode('%PDF-1.7\n%fictional');
const migration = fs.readFileSync(new URL('../supabase/migrations/20261202163418_teacher_certificates_public.sql', import.meta.url), 'utf8');
// The consent string moved to 2026-12-03 in a later migration that patches the C1 function (Owner 3/12).
const versionMigration = fs.readFileSync(new URL('../supabase/migrations/20261203062431_teacher_consent_versions_1203.sql', import.meta.url), 'utf8');
const newRpcs = ['mcy_teacher_certificate_public_read', 'mcy_teacher_certificate_public_set', 'mcy_teacher_certificate_redacted_begin', 'mcy_teacher_certificate_redacted_finish',
  'mcy_owner_teacher_certificate_public_read', 'mcy_owner_teacher_certificate_public_decide', 'mcy_certificate_public_plan', 'mcy_certificate_public_published',
  'mcy_certificate_public_redacted_open', 'mcy_certificate_public_cleanup_claim', 'mcy_certificate_public_cleanup_done'];
// Parameter names of the 11 RPCs exactly as the migration declares them: an argument the Edge function sends must exist there.
const params = Object.fromEntries(newRpcs.map(name => {
  const m = migration.match(new RegExp(`create function public\\.${name}\\(([^)]*)\\)`));
  assert.ok(m, `${name} is declared in the migration`);
  return [name, m[1].split(',').map(p => p.trim().split(/\s+/)[0]).sort()];
}));

const item = (over = {}) => ({ certificate_id: cert, state: 'off', show: false, source: 'original', blocked: false, block_note: '', consent_version: null, consented_at: null,
  redacted: { ready: false, mime: null, size_bytes: null }, line: { title: 'RYT 200', issuer: 'Fictional School', year: 2020, month_seen: '2026-12', verify_url: null, kind: 'image' }, ...over });
const plan = (over = {}) => ({ action: 'copy', state: 'copying', from_path: origPath, public_path: pub, mime: 'image/jpeg', kind: 'image', ...over });
const leakyCertificate = { title: 'RYT 200', issuer: 'Fictional School', year: 2020, month_seen: '2026-12', file: pub, kind: 'image', verify_url: 'https://school.example/check/1',
  object_path: origPath, from_path: origPath, redacted_path: redPath, owner_note: 'secret-owner-note', block_note: 'secret-block-note', email: 'teacher@example.invalid', teacher_id: teacher };
const snapshot = (certificates = [leakyCertificate], show = true) => ({
  display: { discover_order: ['video_groups'], policies: { show_teacher_names: show, ai_image_label: true }, editors_choice: [] }, display_version: 1,
  items: [{ item_id: 'video-t', kind: 'video_lesson', seq: 1, content_hash: 'a'.repeat(64), title: 'Fictional lesson', author_kind: 'teacher', origin: 'authored', author_label: 'Fictional Teacher', author_ref: 't-aaaaaaaaaaaa',
    payload: { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional summary', durationLabel: '0:43', orientation: 'portrait' } },
  { item_id: 'group-t', kind: 'course_group', seq: 1, content_hash: 'b'.repeat(64), title: 'Fictional group', author_kind: 'teacher', origin: 'authored', author_label: 'Fictional Teacher', author_ref: 't-aaaaaaaaaaaa',
    payload: { summary: 'Fictional group summary', lessonIds: ['video-t'] } }],
  teachers: [{ ref: 't-aaaaaaaaaaaa', name: 'Fictional Teacher', tagline: 'Fictional calm practice', story: '', style: '', suited_for: '', cautions: '', years_teaching: 6, languages: ['vi'], expertise: ['gentle'],
    intro_video_id: null, portrait: null, verified: true, verified_month: '2026-12', certificates }],
});
const defaults = {
  mcy_teacher_certificate_public_read: () => ({ data: { items: [item()] }, error: null }),
  mcy_teacher_certificate_public_set: () => ({ data: { certificate_id: cert, state: 'copying', snapshot_changed: false }, error: null }),
  mcy_teacher_certificate_redacted_begin: () => ({ data: { certificate_id: cert, path: redPath, snapshot_changed: false }, error: null }),
  mcy_teacher_certificate_redacted_finish: () => ({ data: { certificate_id: cert, unchanged: false }, error: null }),
  mcy_owner_teacher_certificate_public_read: () => ({ data: { teacher_id: teacher, items: [item()] }, error: null }),
  mcy_owner_teacher_certificate_public_decide: () => ({ data: { certificate_id: cert, state: 'blocked', snapshot_changed: true }, error: null }),
  mcy_certificate_public_plan: () => ({ data: plan(), error: null }),
  mcy_certificate_public_published: () => ({ data: { certificate_id: cert, state: 'shown', snapshot_changed: true }, error: null }),
  mcy_certificate_public_redacted_open: () => ({ data: { certificate_id: cert, path: redPath, mime: 'image/jpeg' }, error: null }),
  mcy_certificate_public_cleanup_claim: () => ({ data: { paths: [] }, error: null }),
  mcy_certificate_public_cleanup_done: args => ({ data: { removed: args.p_paths.length }, error: null }),
  mcy_teacher_snapshot_refresh: () => ({ data: snapshot(), error: null }),
  mcy_content_snapshot: () => ({ data: snapshot(), error: null }),
  mcy_teacher_certificate_delete: () => ({ data: { id: cert, path: origPath, badge: { on: false } }, error: null }),
  mcy_storage_cleanup_done: () => ({ data: { removed: 1 }, error: null }),
  mcy_owner_teacher_certificate_decide: () => ({ data: { id: cert, status: 'accepted', badge: { on: true } }, error: null }),
};

function harness(options = {}) {
  const actor = options.actor ?? teacher, calls = [], log = [], uploads = [], ops = [], sigErrors = [];
  const files = bucket => ({
    createSignedUploadUrl: async p => { ops.push(['upload_url', bucket, p]); return { data: { signedUrl: 'https://x.invalid/u', token: 'fictional-token', path: p }, error: null }; },
    createSignedUrls: async (paths, seconds) => { ops.push(['sign', bucket, paths, seconds]); return options.sign ?? { data: [{ path: paths[0], signedUrl: 'https://x.invalid/s', error: null }], error: null }; },
    list: async (folder, opts) => { ops.push(['list', bucket, folder, opts.search]); return options.list ?? { data: [{ name: redName, metadata: { size: 2048, mimetype: 'image/jpeg' } }], error: null }; },
    remove: async paths => { log.push(`storage:remove:${bucket}`); ops.push(['remove', bucket, paths]); return options.remove ?? { data: [], error: null }; },
    copy: async (from, to, opts) => { log.push(`storage:copy:${bucket}`); ops.push(['copy', bucket, from, to, opts?.destinationBucket]); return options.copy ?? { data: {}, error: null }; },
    download: async p => { log.push(`storage:download:${bucket}`); ops.push(['download', bucket, p]); return options.download ?? { data: new Blob([options.head ?? jpeg]), error: null }; },
    upload: async (p, body) => { log.push(`storage:write:${bucket}`); ops.push(['write', bucket, p]); uploads.push(JSON.parse(body)); return { data: {}, error: null }; },
  });
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => {
        calls.push({ name, args }); log.push(`rpc:${name}`);
        if (params[name] && JSON.stringify(Object.keys(args).sort()) !== JSON.stringify(params[name])) sigErrors.push(`${name}(${Object.keys(args)}) does not match the migration (${params[name]})`);
        const given = options.rpc?.[name];
        const out = typeof given === 'function' ? given(args) : given;
        return out ?? (defaults[name] ?? (() => ({ data: {}, error: null })))(args);
      }, storage: { from: bucket => files(bucket) } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, log, uploads, ops, sigErrors, names: () => calls.map(c => c.name), run: async body => {
    const r = await handler(new Request('https://edge.invalid', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) }));
    assert.deepEqual(sigErrors, []);
    return { status: r.status, body: await r.json() };
  } };
}
const shownManifest = uploads => uploads.find(u => u.teachers)?.teachers[0];

test('the contract matches the C1 migration: consent wording, bucket and all eleven RPC signatures', () => {
  assert.equal(certificatePublicConsentVersion, 'teacher-certificate-public-2026-12-03');
  assert.ok(migration.includes("p_consent_version is distinct from 'teacher-certificate-public-2026-12-02'"));
  assert.ok(versionMigration.includes(`'${certificatePublicConsentVersion}'`));
  assert.ok(migration.includes(`'${certificatePublicBucket}'`));
  assert.equal(newRpcs.length, 11);
  assert.deepEqual(params.mcy_certificate_public_cleanup_done, ['p_actor_id', 'p_paths']);
  assert.ok(certificatePublicName.test(pub) && certificatePublicName.test(pubPdf));
  for (const bad of ['a'.repeat(31) + '.jpg', 'A'.repeat(32) + '.jpg', 'a'.repeat(32) + '.gif', `certificates/${teacher}/${cert}`, '../' + pub, pub + '/x']) assert.equal(certificatePublicName.test(bad), false, bad);
  assert.ok(certificateRedactedPath.test(redPath) && !certificateRedactedPath.test(origPath));
});

test('a file is only public when its first bytes agree with its type', () => {
  assert.equal(matchesFileSignature('image/jpeg', jpeg), true);
  assert.equal(matchesFileSignature('application/pdf', pdf), true);
  assert.equal(matchesFileSignature('image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), true);
  for (const [mime, head] of [['application/pdf', jpeg], ['image/jpeg', pdf], ['image/png', jpeg], ['image/gif', jpeg], ['image/jpeg', new Uint8Array(0)], ['application/pdf', new TextEncoder().encode('<html>%PDF-')]]) {
    assert.equal(matchesFileSignature(mime, head), false, mime);
  }
});

test('the list is rebuilt key by key: extra keys are dropped, a wrong shape makes the whole list unusable', () => {
  const [one] = readPublicItems([{ ...item(), object_path: origPath, email: 'teacher@example.invalid', line: { ...item().line, file_path: origPath } }]);
  assert.deepEqual(Object.keys(one).sort(), ['block_note', 'blocked', 'certificate_id', 'consent_version', 'consented_at', 'line', 'redacted', 'show', 'source', 'state']);
  assert.deepEqual(Object.keys(one.line).sort(), ['issuer', 'kind', 'month_seen', 'title', 'verify_url', 'year']);
  assert.ok(!JSON.stringify(one).includes(origPath) && !JSON.stringify(one).includes('example.invalid'));
  for (const bad of [null, {}, [{ ...item(), state: 'secret' }], [{ ...item(), certificate_id: 'x' }], [{ ...item(), line: undefined }], [{ ...item(), show: 'yes' }], [{ ...item(), source: 'elsewhere' }], [{ ...item(), line: { ...item().line, kind: 'html' } }]]) {
    assert.equal(readPublicItems(bad), null, JSON.stringify(bad));
  }
});

// ---- the learner snapshot -------------------------------------------------------------------------------------------------------
test('the snapshot lists only the whitelisted certificate keys: no private path, Owner note, email or account id', () => {
  const m = buildManifest(snapshot(), new Date('2026-12-02T00:00:00Z'));
  assert.deepEqual(Object.keys(m.teachers[0].certificates[0]).sort(), ['file', 'issuer', 'kind', 'month_seen', 'title', 'verify_url', 'year']);
  const text = JSON.stringify(m);
  for (const secret of [origPath, redPath, 'certificates/', 'secret-owner-note', 'secret-block-note', 'example.invalid', teacher, 'object_path', 'from_path']) assert.equal(text.includes(secret), false, secret);
  assert.equal(m.teachers[0].certificates[0].file, pub);
});

test('a certificate entry that fails a check is dropped alone; the page, the other entries and the limit of five stay', () => {
  const ok = (n, over = {}) => ({ title: 'RYT ' + n, issuer: 'Fictional School', year: 2020, month_seen: '2026-12', file: String(n).repeat(32).slice(0, 32).replace(/[^0-9a-f]/g, 'c') + '.jpg', kind: 'image', ...over });
  const bad = [ok(1, { file: origPath }), ok(2, { file: 'certificates/x/y.jpg' }), ok(3, { file: '../' + pub }), ok(4, { kind: 'pdf' }), ok(5, { title: '<b>x</b>' }), ok(6, { issuer: '' }), ok(7, { year: 1949 }),
    ok(8, { year: 2027 }), ok(9, { month_seen: '12/2026' }), ok(1, { verify_url: 'http://school.example' }), ok(2, { verify_url: 'javascript:alert(1)' }), ok(3, { title: 'x\u0007y' }), ok(4, { title: ' padded' }), null, 'text', []];
  const good = [ok(0, { file: 'd'.repeat(32) + '.jpg' }), ok(0, { file: 'e'.repeat(32) + '.pdf', kind: 'pdf' }), ok(0, { file: 'f'.repeat(32) + '.png' })];
  const m = buildManifest(snapshot([...bad, ...good, good[0]]), new Date('2026-12-02T00:00:00Z'));
  assert.deepEqual(m.teachers[0].certificates.map(c => c.file), ['d'.repeat(32) + '.jpg', 'e'.repeat(32) + '.pdf', 'f'.repeat(32) + '.png'], 'no duplicates, nothing bad');
  const six = Array.from({ length: 8 }, (_, i) => ok(i, { file: String(i).repeat(32) + '.jpg' }));
  assert.equal(buildManifest(snapshot(six), new Date('2026-12-02T00:00:00Z')).teachers[0].certificates.length, 5);
  assert.equal('certificates' in buildManifest(snapshot(bad), new Date('2026-12-02T00:00:00Z')).teachers[0], false, 'nothing valid means no field');
  assert.equal('certificates' in buildManifest(snapshot([]), new Date('2026-12-02T00:00:00Z')).teachers[0], false);
});

test('with "show teacher names" off the snapshot has no teacher page at all, so no certificates and no other teacher field', () => {
  const m = buildManifest(snapshot([leakyCertificate], false), new Date('2026-12-02T00:00:00Z'));
  assert.equal('teachers' in m, false);
  const text = JSON.stringify(m);
  for (const t of ['certificates', pub, 'RYT 200', 'Fictional School', 'Fictional calm practice', 't-aaaaaaaaaaaa']) assert.equal(text.includes(t), false, t);
  assert.equal(m.lessons[0].byline, null);
});

// ---- teacher: choose to show ----------------------------------------------------------------------------------------------------
test('set refuses a bad request before any database call: consent, source, ids, extra keys, the actor in the body', async () => {
  const bodies = [
    { action: 'certificate_public_set', certificateId: cert, show: true, source: 'original' },
    { action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: 'teacher-certificate-2026-11-29' },
    { action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: 'teacher-certificate-public-2026-12-01' },
    { action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: 'teacher-certificate-public-2026-12-02' },
    { action: 'certificate_public_set', certificateId: cert, show: true, source: 'elsewhere', consentVersion: certificatePublicConsentVersion },
    { action: 'certificate_public_set', certificateId: cert, show: true, consentVersion: certificatePublicConsentVersion },
    { action: 'certificate_public_set', certificateId: cert, show: 'true', source: 'original', consentVersion: certificatePublicConsentVersion },
    { action: 'certificate_public_set', certificateId: cert, source: 'original', consentVersion: certificatePublicConsentVersion },
    { action: 'certificate_public_set', certificateId: cert, show: false, consentVersion: certificatePublicConsentVersion },
    { action: 'certificate_public_set', certificateId: 'nope', show: false },
    { action: 'certificate_public_set', show: false },
    { action: 'certificate_public_set', certificateId: cert, show: false, actorId: owner },
    { action: 'certificate_public_set', certificateId: cert, show: false, teacherId: otherTeacher },
    { action: 'certificate_public_read', teacherId: otherTeacher },
  ];
  for (const body of bodies) { const h = harness(); const r = await h.run(body); assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0, JSON.stringify(body)); }
  const wrong = await harness().run(bodies[1]);
  assert.deepEqual(wrong.body, { error: 'consent_required' });
});

test('ticking an accepted certificate copies the chosen file to a random public name, records it, then rebuilds the learner snapshot', async () => {
  const h = harness();
  const r = await h.run({ action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: certificatePublicConsentVersion });
  assert.equal(r.status, 200);
  assert.deepEqual(h.calls[0], { name: 'mcy_teacher_certificate_public_set', args: { p_actor_id: teacher, p_certificate_id: cert, p_show: true, p_source: 'original', p_consent_version: certificatePublicConsentVersion } });
  assert.deepEqual(h.log.slice(0, 7), ['rpc:mcy_teacher_certificate_public_set', 'rpc:mcy_certificate_public_plan', 'storage:download:teacher-private', 'storage:copy:teacher-private',
    'rpc:mcy_certificate_public_published', 'rpc:mcy_teacher_snapshot_refresh', 'storage:write:content-published']);
  assert.deepEqual(h.ops.find(o => o[0] === 'copy'), ['copy', 'teacher-private', origPath, pub, 'teacher-certificates-public'], 'private bucket to the public bucket only');
  assert.deepEqual(h.calls[2], { name: 'mcy_certificate_public_published', args: { p_actor_id: teacher, p_certificate_id: cert, p_public_path: pub } });
  assert.deepEqual(r.body.copy, { published: true, state: 'shown', snapshotSynced: true });
  assert.equal(r.body.receipt.snapshotChanged, false);
  const page = shownManifest(h.uploads);
  assert.deepEqual(page.certificates.map(c => c.file), [pub]);
  const text = JSON.stringify(h.uploads);
  for (const secret of [origPath, redPath, 'secret-owner-note', 'secret-block-note', 'example.invalid', teacher]) assert.equal(text.includes(secret), false, secret);
});

test('nothing is copied unless the database says "copy": waiting for the Owner, a block and a page that is not shown all stop at the plan', async () => {
  for (const state of ['waiting_owner', 'blocked', 'profile_not_shown']) {
    const h = harness({ rpc: { mcy_teacher_certificate_public_set: { data: { certificate_id: cert, state, snapshot_changed: false }, error: null } } });
    const r = await h.run({ action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: certificatePublicConsentVersion });
    assert.equal(r.status, 200);
    assert.equal(h.ops.some(o => o[0] === 'copy' || o[0] === 'download'), false, state);
    assert.equal(h.names().includes('mcy_certificate_public_plan'), false, state);
    assert.equal(r.body.receipt.state, state);
  }
  const none = harness({ rpc: { mcy_certificate_public_plan: { data: { action: 'none', state: 'blocked' }, error: null } } });
  const r = await none.run({ action: 'certificate_public_retry', certificateId: cert });
  assert.deepEqual([r.status, r.body, none.ops.some(o => o[0] === 'copy')], [200, { copy: { published: false, state: 'blocked' } }, false]);
});

test('unticking rebuilds the learner snapshot first and only then removes the public file, and confirms the removal', async () => {
  const h = harness({ rpc: { mcy_teacher_certificate_public_set: { data: { certificate_id: cert, state: 'off', snapshot_changed: true }, error: null },
    mcy_certificate_public_cleanup_claim: { data: { paths: [pub, 'certificates/x/y', '../evil.jpg'] }, error: null } } });
  const r = await h.run({ action: 'certificate_public_set', certificateId: cert, show: false });
  assert.deepEqual(h.calls[0].args, { p_actor_id: teacher, p_certificate_id: cert, p_show: false, p_source: null, p_consent_version: null });
  assert.equal(r.body.snapshotSynced, true);
  assert.ok(h.log.indexOf('rpc:mcy_teacher_snapshot_refresh') < h.log.indexOf('storage:remove:teacher-certificates-public'), 'learners stop seeing it before the file goes');
  assert.deepEqual(h.ops.find(o => o[0] === 'remove'), ['remove', 'teacher-certificates-public', [pub]], 'only a well-formed public name is removed');
  assert.deepEqual(h.calls.at(-1), { name: 'mcy_certificate_public_cleanup_done', args: { p_actor_id: teacher, p_paths: [pub] } });
  assert.equal(r.body.publicFilesRemoved, 1);
});

test('a file that is not what it claims, a bad plan or a failing copy never becomes public', async () => {
  const set = { action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: certificatePublicConsentVersion };
  // A PDF-typed file that is really something else.
  const fake = harness({ head: jpeg, rpc: { mcy_certificate_public_plan: { data: plan({ public_path: pubPdf, mime: 'application/pdf', kind: 'pdf' }), error: null } } });
  const f = await fake.run(set);
  assert.deepEqual([f.body.copy, fake.ops.some(o => o[0] === 'copy'), fake.names().includes('mcy_certificate_public_published')], [{ published: false, state: 'copying', reason: 'certificate_file_invalid' }, false, false]);
  const real = harness({ head: pdf, rpc: { mcy_certificate_public_plan: { data: plan({ public_path: pubPdf, mime: 'application/pdf', kind: 'pdf', from_path: redPath }), error: null } } });
  assert.equal((await real.run(set)).body.copy.published, true, 'a real PDF is accepted');
  // A plan that points outside the teacher's own private folder, to a non-random name or to a mismatching type.
  for (const odd of [{ from_path: `certificates/${otherTeacher}/${cert}` }, { from_path: 'certificates/../' + cert }, { from_path: 'portraits/' + teacher + '/' + cert }, { public_path: origPath },
    { public_path: 'x.jpg' }, { public_path: pubPdf }, { mime: 'text/html' }]) {
    const h = harness({ rpc: { mcy_certificate_public_plan: { data: plan(odd), error: null } } });
    const r = await h.run(set);
    assert.equal(r.body.copy.published, false, JSON.stringify(odd));
    assert.equal(h.ops.some(o => o[0] === 'copy'), false, JSON.stringify(odd));
  }
  const failing = harness({ copy: { data: null, error: { message: 'storage down' } } });
  assert.deepEqual([(await failing.run(set)).body.copy, failing.names().includes('mcy_certificate_public_published')], [{ published: false, state: 'copying', reason: 'copy_failed' }, false]);
  const exists = harness({ copy: { data: null, error: { message: 'The resource already exists', statusCode: '409' } } });
  assert.equal((await exists.run(set)).body.copy.published, true, 'a copy that already exists counts as done');
  const noStorage = harness({ download: { data: null, error: { message: 'down' } } });
  assert.equal((await noStorage.run(set)).body.copy.reason, 'certificate_storage_unavailable', 'a file whose bytes cannot be read is never copied');
});

test('a copy retired while it was made (PT409) is removed again and never reaches the snapshot', async () => {
  const h = harness({ rpc: { mcy_certificate_public_published: { data: null, error: { code: 'PT409', message: 'certificate_conflict' } } } });
  const r = await h.run({ action: 'certificate_public_set', certificateId: cert, show: true, source: 'original', consentVersion: certificatePublicConsentVersion });
  assert.deepEqual(r.body.copy, { published: false, reason: 'withdrawn' });
  assert.deepEqual(h.ops.filter(o => o[0] === 'remove').map(o => [o[1], o[2]]), [['teacher-certificates-public', [pub]]]);
  assert.ok(h.calls.some(c => c.name === 'mcy_certificate_public_cleanup_done' && c.args.p_paths[0] === pub));
  assert.equal(h.uploads.length, 0, 'the snapshot was not rebuilt with it');
});

// ---- teacher: the covered copy --------------------------------------------------------------------------------------------------
test('begin reserves a covered copy, then signs a one-time upload for exactly the reserved path in the private bucket', async () => {
  for (const body of [{ mime: 'image/gif', size: 10 }, { mime: 'image/png', size: 0 }, { mime: 'image/png', size: 10 * 1024 * 1024 + 1 }, { mime: 'image/png', size: 1.5 }, { mime: 'image/png', size: 10, teacherId: otherTeacher }]) {
    const h = harness(); const r = await h.run({ action: 'certificate_redacted_begin', certificateId: cert, ...body });
    assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const h = harness();
  const r = await h.run({ action: 'certificate_redacted_begin', certificateId: cert, mime: 'application/pdf', size: 4096 });
  assert.deepEqual([r.status, r.body], [200, { certificateId: cert, path: redPath, token: 'fictional-token', bucket: 'teacher-private' }]);
  assert.deepEqual(h.calls[0].args, { p_actor_id: teacher, p_certificate_id: cert, p_mime: 'application/pdf', p_size: 4096 });
  assert.deepEqual(h.ops.filter(o => o[0] === 'upload_url'), [['upload_url', 'teacher-private', redPath]]);
  for (const odd of [`certificates/${otherTeacher}/${redName}`, origPath, '../public/x', 'portraits/x']) {
    const bad = harness({ rpc: { mcy_teacher_certificate_redacted_begin: { data: { certificate_id: cert, path: odd }, error: null } } });
    assert.equal((await bad.run({ action: 'certificate_redacted_begin', certificateId: cert, mime: 'image/png', size: 1 })).status, 503, odd);
    assert.equal(bad.ops.some(o => o[0] === 'upload_url'), false, 'an unexpected path is never signed');
  }
  const limited = harness({ rpc: { mcy_teacher_certificate_redacted_begin: { data: null, error: { code: 'PT429', message: 'certificate_limit_reached' } } } });
  assert.deepEqual((await limited.run({ action: 'certificate_redacted_begin', certificateId: cert, mime: 'image/png', size: 1 })).body, { error: 'certificate_limit_reached' });
});

test('replacing the covered file that learners see rebuilds the snapshot first, then removes the old public file, then signs the upload', async () => {
  const h = harness({ rpc: { mcy_teacher_certificate_redacted_begin: { data: { certificate_id: cert, path: redPath, snapshot_changed: true }, error: null },
    mcy_certificate_public_cleanup_claim: { data: { paths: [pub] }, error: null } } });
  const r = await h.run({ action: 'certificate_redacted_begin', certificateId: cert, mime: 'image/png', size: 100 });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.snapshotChanged, r.body.snapshotSynced, r.body.publicFilesRemoved, r.body.path, r.body.token], [true, true, 1, redPath, 'fictional-token']);
  const order = h.log.filter(x => x === 'rpc:mcy_teacher_certificate_redacted_begin' || x === 'rpc:mcy_teacher_snapshot_refresh' || x === 'storage:remove:teacher-certificates-public');
  assert.deepEqual(order, ['rpc:mcy_teacher_certificate_redacted_begin', 'rpc:mcy_teacher_snapshot_refresh', 'rpc:mcy_teacher_snapshot_refresh', 'storage:remove:teacher-certificates-public'], 'learners stop seeing the old file before it is removed');
  assert.deepEqual(h.ops.find(o => o[0] === 'remove'), ['remove', 'teacher-certificates-public', [pub]]);
  assert.deepEqual(h.ops.filter(o => o[0] === 'upload_url'), [['upload_url', 'teacher-private', redPath]]);
  assert.equal(h.uploads.length, 1, 'the snapshot was rebuilt once');
  // Not changed: no rebuild, no sweep, no extra fields.
  const quiet = harness();
  const q = await quiet.run({ action: 'certificate_redacted_begin', certificateId: cert, mime: 'image/png', size: 100 });
  assert.deepEqual([quiet.names(), 'snapshotChanged' in q.body, quiet.uploads.length], [['mcy_teacher_certificate_redacted_begin'], false, 0]);
});

test('finish trusts the size and type Storage recorded, removes a file that breaks the rules and checks the registered path', async () => {
  const body = { action: 'certificate_redacted_finish', certificateId: cert, path: redPath };
  const h = harness();
  const r = await h.run(body);
  assert.deepEqual([r.status, r.body], [200, { receipt: { certificateId: cert, unchanged: false } }]);
  assert.deepEqual(h.ops.find(o => o[0] === 'list'), ['list', 'teacher-private', `certificates/${teacher}`, redName]);
  assert.deepEqual(h.calls[0].args, { p_actor_id: teacher, p_certificate_id: cert, p_size: 2048, p_mime: 'image/jpeg' });
  for (const odd of [undefined, origPath, `certificates/${otherTeacher}/${redName}`, '../x', 5]) {
    const bad = harness(); assert.equal((await bad.run({ ...body, path: odd })).status, 400, String(odd)); assert.equal(bad.calls.length, 0);
  }
  const missing = harness({ list: { data: [], error: null } });
  assert.deepEqual([(await missing.run(body)).body, missing.calls.length], [{ error: 'upload_missing' }, 0]);
  const big = harness({ list: { data: [{ name: redName, metadata: { size: 11 * 1024 * 1024, mimetype: 'image/jpeg' } }], error: null } });
  assert.equal((await big.run(body)).body.error, 'upload_mismatch');
  assert.deepEqual(big.ops.find(o => o[0] === 'remove'), ['remove', 'teacher-private', [redPath]]);
  assert.equal(big.calls.length, 0);
  const wrongType = harness({ list: { data: [{ name: redName, metadata: { size: 5, mimetype: 'text/html' } }], error: null } });
  assert.equal((await wrongType.run(body)).status, 400);
  const other = harness({ rpc: { mcy_certificate_public_redacted_open: { data: { certificate_id: cert, path: `certificates/${teacher}/r-59200000-0000-4000-8000-0000000000d2`, mime: 'image/jpeg' }, error: null } } });
  assert.deepEqual([(await other.run(body)).status, (await other.run(body)).body], [409, { error: 'certificate_conflict' }], 'the finished file is not the registered one');
});

test('opening a covered copy signs five minutes, only for a covered path of the right owner', async () => {
  const t = harness();
  const r = await t.run({ action: 'certificate_redacted_open', certificateId: cert });
  assert.deepEqual([r.status, r.body], [200, { url: 'https://x.invalid/s', mime: 'image/jpeg', expiresIn: 300 }]);
  assert.deepEqual(t.ops.find(o => o[0] === 'sign'), ['sign', 'teacher-private', [redPath], 300]);
  const o = harness({ actor: owner });
  assert.equal((await o.run({ action: 'owner_certificate_redacted_open', certificateId: cert })).status, 200, 'the Owner opens any teacher\'s covered copy');
  for (const odd of [origPath, `certificates/${otherTeacher}/${redName}`, '../x']) {
    const bad = harness({ rpc: { mcy_certificate_public_redacted_open: { data: { certificate_id: cert, path: odd, mime: 'image/jpeg' }, error: null } } });
    assert.equal((await bad.run({ action: 'certificate_redacted_open', certificateId: cert })).status, 503, odd);
    assert.equal(bad.ops.some(x => x[0] === 'sign'), false);
  }
  const denied = harness({ rpc: { mcy_certificate_public_redacted_open: { data: null, error: { code: '22023', message: 'certificate_not_found' } } } });
  assert.deepEqual([(await denied.run({ action: 'certificate_redacted_open', certificateId: cert })).status, denied.ops.some(x => x[0] === 'sign')], [404, false]);
});

// ---- Owner ----------------------------------------------------------------------------------------------------------------------
test('the Owner reads the exact public line and the teacher\'s choice, never a path', async () => {
  const h = harness({ actor: owner, rpc: { mcy_owner_teacher_certificate_public_read: { data: { teacher_id: teacher, items: [{ ...item({ state: 'waiting_owner', show: true, consent_version: certificatePublicConsentVersion }), object_path: origPath }] }, error: null } } });
  const r = await h.run({ action: 'owner_certificate_public_read', teacherId: teacher });
  assert.deepEqual(h.calls[0], { name: 'mcy_owner_teacher_certificate_public_read', args: { p_actor_id: owner, p_teacher_id: teacher } });
  assert.deepEqual([r.status, r.body.items[0].line, r.body.items[0].state, r.body.items[0].show], [200, item().line, 'waiting_owner', true]);
  assert.equal(JSON.stringify(r.body).includes(origPath), false);
  for (const body of [{ action: 'owner_certificate_public_read' }, { action: 'owner_certificate_public_read', teacherId: 'x' }]) { const bad = harness({ actor: owner }); assert.equal((await bad.run(body)).status, 400); assert.equal(bad.calls.length, 0); }
});

test('blocking and unblocking validate the note, rebuild the snapshot and, when allowed again, make the copy', async () => {
  const bad = [{ allow: false }, { allow: false, note: ' ' }, { allow: false, note: '<b>x</b>' }, { allow: false, note: 'x'.repeat(501) }, { allow: true, note: 'unneeded' }, { allow: 'no', note: 'x' }, { note: 'x' },
    { allow: false, note: 'ok', actorId: teacher }, { allow: false, note: 'ok', teacherId: 'x' }];
  for (const part of bad) { const h = harness({ actor: owner }); const r = await h.run({ action: 'owner_certificate_public_decide', teacherId: teacher, certificateId: cert, ...part }); assert.equal(r.status, 400, JSON.stringify(part)); assert.equal(h.calls.length, 0); }
  const block = harness({ actor: owner });
  const r = await block.run({ action: 'owner_certificate_public_decide', teacherId: teacher, certificateId: cert, allow: false, note: '  Wrong issuer name.  ' });
  assert.deepEqual(block.calls[0], { name: 'mcy_owner_teacher_certificate_public_decide', args: { p_actor_id: owner, p_teacher_id: teacher, p_certificate_id: cert, p_allow: false, p_note: 'Wrong issuer name.' } });
  assert.deepEqual([r.status, r.body.receipt, r.body.snapshotSynced], [200, { certificateId: cert, state: 'blocked', snapshotChanged: true }, true]);
  assert.equal(block.calls[1].name, 'mcy_content_snapshot', 'the Owner\'s snapshot, not the teacher\'s');
  assert.equal(block.names().includes('mcy_certificate_public_plan'), false);
  const allow = harness({ actor: owner, rpc: { mcy_owner_teacher_certificate_public_decide: { data: { certificate_id: cert, state: 'copying', snapshot_changed: false }, error: null } } });
  const a = await allow.run({ action: 'owner_certificate_public_decide', teacherId: teacher, certificateId: cert, allow: true });
  assert.deepEqual(allow.calls[0].args, { p_actor_id: owner, p_teacher_id: teacher, p_certificate_id: cert, p_allow: true, p_note: '' });
  assert.deepEqual([a.body.copy.published, allow.ops.find(o => o[0] === 'copy')], [true, ['copy', 'teacher-private', origPath, pub, 'teacher-certificates-public']]);
});

test('"accept but do not show" blocks first, then accepts; a failed block means no acceptance; a failed acceptance keeps the block', async () => {
  const decide = { action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'accepted', note: 'Checked the registry.', publicBlock: { note: 'Teacher asked to keep it private.' } };
  for (const bodyPart of [{ publicBlock: { note: '' } }, { publicBlock: { note: '<b>' } }, { publicBlock: { note: 'ok', allow: true } }, { publicBlock: 'yes' }, { publicBlock: null }, { decision: 'revoked', publicBlock: { note: 'x' } }, { decision: 'not_accepted', note: 'no', publicBlock: { note: 'x' } }]) {
    const h = harness({ actor: owner }); const r = await h.run({ ...decide, ...bodyPart }); assert.equal(r.status, 400, JSON.stringify(bodyPart)); assert.equal(h.calls.length, 0);
  }
  const h = harness({ actor: owner });
  const r = await h.run(decide);
  assert.equal(r.status, 200);
  assert.deepEqual(h.names().slice(0, 3), ['mcy_owner_teacher_certificate_public_decide', 'mcy_owner_teacher_certificate_decide', 'mcy_content_snapshot']);
  assert.deepEqual(h.calls[0].args, { p_actor_id: owner, p_teacher_id: teacher, p_certificate_id: cert, p_allow: false, p_note: 'Teacher asked to keep it private.' });
  assert.deepEqual(h.calls[1].args, { p_actor_id: owner, p_teacher_id: teacher, p_id: cert, p_decision: 'accepted', p_note: 'Checked the registry.' });
  assert.equal(h.names().includes('mcy_certificate_public_plan'), false, 'a blocked certificate is never planned for copying');
  assert.equal(r.body.publicBlocked, true);
  const refused = harness({ actor: owner, rpc: { mcy_owner_teacher_certificate_public_decide: { data: null, error: { code: '42501', message: 'owner_access_required' } } } });
  assert.deepEqual([(await refused.run(decide)).status, refused.names()], [403, ['mcy_owner_teacher_certificate_public_decide']]);
  const failed = harness({ actor: owner, rpc: { mcy_owner_teacher_certificate_decide: { data: null, error: { code: 'PT409', message: 'certificate_conflict' } } } });
  assert.deepEqual((await failed.run(decide)).body, { error: 'certificate_conflict', publicBlockApplied: true });
});

test('accepting a certificate the teacher already ticked makes its public copy; revoking removes it after the snapshot is rebuilt', async () => {
  const accept = { action: 'owner_certificate_decide', teacherId: teacher, certificateId: cert, decision: 'accepted', note: 'Checked the registry.' };
  const h = harness({ actor: owner });
  const r = await h.run(accept);
  assert.deepEqual(h.names().slice(0, 4), ['mcy_owner_teacher_certificate_decide', 'mcy_content_snapshot', 'mcy_content_snapshot', 'mcy_certificate_public_plan']);
  assert.equal(r.body.publicCopy.published, true);
  assert.deepEqual(h.ops.find(o => o[0] === 'copy'), ['copy', 'teacher-private', origPath, pub, 'teacher-certificates-public']);
  const waiting = harness({ actor: owner, rpc: { mcy_certificate_public_plan: { data: { action: 'none', state: 'off' }, error: null } } });
  assert.deepEqual([(await waiting.run(accept)).body.publicCopy, waiting.ops.some(o => o[0] === 'copy')], [{ published: false, state: 'off' }, false], 'not ticked: nothing is copied');
  const revoke = harness({ actor: owner, rpc: { mcy_certificate_public_cleanup_claim: { data: { paths: [pub] }, error: null } } });
  const v = await revoke.run({ ...accept, decision: 'revoked', note: '' });
  assert.deepEqual(revoke.names().slice(0, 2), ['mcy_owner_teacher_certificate_decide', 'mcy_content_snapshot']);
  assert.ok(revoke.log.indexOf('rpc:mcy_content_snapshot') < revoke.log.indexOf('storage:remove:teacher-certificates-public'));
  assert.equal(v.body.publicFilesRemoved, 1);
  assert.equal(revoke.names().includes('mcy_certificate_public_plan'), false);
  const notAccepted = harness({ actor: owner }); await notAccepted.run({ ...accept, decision: 'not_accepted', note: 'Unreadable.' });
  assert.equal(notAccepted.names().includes('mcy_certificate_public_plan'), false);
});

test('deleting a certificate that was shown rebuilds the snapshot and removes the public file; a private one with the badge still on costs no rebuild', async () => {
  const shown = harness({ rpc: { mcy_teacher_certificate_public_read: { data: { items: [item({ state: 'shown', show: true })] }, error: null },
    mcy_certificate_public_cleanup_claim: { data: { paths: [pub] }, error: null } } });
  const r = await shown.run({ action: 'certificate_delete', certificateId: cert });
  assert.deepEqual(shown.names().slice(0, 2), ['mcy_teacher_certificate_public_read', 'mcy_teacher_certificate_delete'], 'asked before deleting');
  assert.ok(shown.log.indexOf('rpc:mcy_teacher_snapshot_refresh') < shown.log.indexOf('storage:remove:teacher-certificates-public'));
  assert.deepEqual([r.status, r.body.snapshotSynced, r.body.publicFilesRemoved], [200, true, 1]);
  const priv = harness({ rpc: { mcy_teacher_certificate_delete: { data: { id: cert, path: origPath, badge: { on: true } }, error: null } } });
  const p = await priv.run({ action: 'certificate_delete', certificateId: cert });
  assert.deepEqual([p.status, 'snapshotSynced' in p.body, priv.names().includes('mcy_teacher_snapshot_refresh'), priv.names().includes('mcy_certificate_public_cleanup_claim')], [200, false, false, false]);
  const unknown = harness({ rpc: { mcy_teacher_certificate_public_read: { data: null, error: { message: 'down' } } } });
  const u = await unknown.run({ action: 'certificate_delete', certificateId: cert });
  assert.deepEqual([u.status, u.body.snapshotSynced], [200, true], 'when it cannot be known, rebuild anyway');
});

test('the removal queue: at most twenty well-formed public names per call, confirmed only after Storage removed them', async () => {
  const names = Array.from({ length: 25 }, (_, i) => i.toString(16).padStart(32, '0') + '.jpg');
  const h = harness({ rpc: { mcy_certificate_public_cleanup_claim: { data: { paths: names }, error: null } } });
  const r = await h.run({ action: 'certificate_public_cleanup' });
  assert.deepEqual(h.ops.find(o => o[0] === 'remove')[2], names.slice(0, 20));
  assert.deepEqual(h.calls.find(c => c.name === 'mcy_certificate_public_cleanup_done').args.p_paths.length, 20);
  assert.deepEqual([r.status, r.body.removed <= 100], [200, true]);
  const stuck = harness({ remove: { data: null, error: { message: 'down' } }, rpc: { mcy_certificate_public_cleanup_claim: { data: { paths: [pub] }, error: null } } });
  assert.deepEqual([(await stuck.run({ action: 'certificate_public_cleanup' })).status, stuck.names().includes('mcy_certificate_public_cleanup_done')], [200, false], 'a path stays queued when Storage fails');
  const mixed = harness({ rpc: { mcy_certificate_public_cleanup_claim: { data: { paths: ['certificates/x/y', '../evil.jpg', pub, 5, null] }, error: null } } });
  await mixed.run({ action: 'certificate_public_cleanup' });
  assert.deepEqual(mixed.ops.find(o => o[0] === 'remove')[2], [pub]);
  const none = harness({ rpc: { mcy_certificate_public_cleanup_claim: { data: { paths: [] }, error: null } } });
  await none.run({ action: 'certificate_public_cleanup' });
  assert.equal(none.ops.some(o => o[0] === 'remove'), false);
});

test('database refusals reach the caller as stable codes: wrong role, wrong consent, conflict, quota, unknown', async () => {
  const cases = [[{ code: '42501', message: 'active_teacher_required' }, 403, 'active_teacher_required'], [{ code: '42501', message: 'owner_access_required' }, 403, 'owner_access_required'],
    [{ code: '42501', message: 'self_review_not_allowed' }, 403, 'self_review_not_allowed'], [{ code: '42501', message: 'something internal at host db' }, 403, 'certificate_access_required'],
    [{ code: '22023', message: 'consent_required' }, 400, 'consent_required'], [{ code: '22023', message: 'redacted_file_required' }, 400, 'redacted_file_required'],
    [{ code: '22023', message: 'certificate_not_found' }, 404, 'certificate_not_found'], [{ code: '22023', message: 'secret detail' }, 400, 'invalid_certificate'],
    [{ code: 'PT409', message: 'x' }, 409, 'certificate_conflict'], [{ code: 'PT429', message: 'x' }, 429, 'certificate_limit_reached'],
    [{ code: 'XX000', message: 'connection lost at host' }, 503, 'certificate_result_uncertain']];
  for (const [error, status, code] of cases) {
    for (const [actor, body] of [[teacher, { action: 'certificate_public_read' }], [owner, { action: 'owner_certificate_public_read', teacherId: teacher }],
      [teacher, { action: 'certificate_public_set', certificateId: cert, show: false }], [owner, { action: 'owner_certificate_public_decide', teacherId: teacher, certificateId: cert, allow: true }]]) {
      const names = { certificate_public_read: 'mcy_teacher_certificate_public_read', owner_certificate_public_read: 'mcy_owner_teacher_certificate_public_read',
        certificate_public_set: 'mcy_teacher_certificate_public_set', owner_certificate_public_decide: 'mcy_owner_teacher_certificate_public_decide' };
      const h = harness({ actor, rpc: { [names[body.action]]: { data: null, error } } });
      const r = await h.run(body);
      assert.deepEqual([r.status, r.body], [status, { error: code }], body.action + JSON.stringify(error));
      assert.equal(h.ops.some(o => o[0] === 'copy' || o[0] === 'write'), false, 'a refusal changes nothing');
    }
  }
  // The role is decided by the database from the token's account: a learner or a teacher calling an Owner action gets the database's 42501.
  const learner = harness({ actor: otherTeacher, rpc: { mcy_owner_teacher_certificate_public_decide: { data: null, error: { code: '42501', message: 'owner_access_required' } } } });
  assert.deepEqual((await learner.run({ action: 'owner_certificate_public_decide', teacherId: teacher, certificateId: cert, allow: false, note: 'x' })).status, 403);
  assert.equal(learner.calls[0].args.p_actor_id, otherTeacher, 'the actor is the token\'s account, never the body');
});

test('the endpoint still demands a verified sign-in and the staging project before any certificate action', async () => {
  const handler = createOwnerControlPlaneHandler({ env: () => 'https://other.supabase.co', clients: () => { throw new Error('must not build clients'); }, readModels: async () => [], readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false });
  const anon = await handler(new Request('https://edge.invalid', { method: 'POST', body: '{}' }));
  assert.equal(anon.status, 401);
  const other = await handler(new Request('https://edge.invalid', { method: 'POST', headers: { authorization: 'Bearer x' }, body: JSON.stringify({ action: 'certificate_public_read' }) }));
  assert.equal(other.status, 404);
});
