import assert from 'node:assert/strict';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { inspectJpeg, validReadingImages, withImages, withoutTeacherImages, teacherImageEntries, imageEntry, readingImageLimits, validReadingImageUpload } from '../supabase/functions/_shared/readingImageContract.ts';
import { readingEditProblem } from '../supabase/functions/_shared/contentWorkspaceContract.ts';
import { syncPublication, projectUnit, imagePath, MANIFEST_PATH, PUBLISHED_BUCKET, TEACHER_BUCKET, PREVIEW_BUCKET } from '../supabase/functions/_shared/readingPublication.ts';

// Pictures inside a teacher's reading lesson (board BD-6): the file rules, the Edge actions with a fake rpc and a fake Storage, the save
// that builds picture entries from database facts, and the publisher. Fixtures, not role or staging evidence.
const actor = '5b000000-0000-4000-8000-000000000001';
const pid = '5b000000-0000-4000-8000-0000000000a1';
const pid2 = '5b000000-0000-4000-8000-0000000000a2';
const path = `reading-images/${actor}/${pid}`;
const path2 = `reading-images/${actor}/${pid2}`;
const name = 'c'.repeat(64);
const name2 = 'd'.repeat(64);
const alt = 'Giảng viên ngồi thẳng lưng trên thảm.';

// A minimal JPEG: SOI, optional segments, a frame header of the given size, a scan, EOI.
function jpeg({ width = 1200, height = 800, extra = [], sof = 0xc0, end = true } = {}) {
  const seg = (m, body) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const bytes = [0xff, 0xd8, ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), ...extra,
    ...seg(sof, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 1, 2, 3, 0xff, 0x00, 4];
  if (end) bytes.push(0xff, 0xd9);
  return new Uint8Array(bytes);
}

test('inspectJpeg reads the real size and refuses metadata, comments, truncation and huge sizes', () => {
  assert.deepEqual(inspectJpeg(jpeg()), { ok: true, width: 1200, height: 800 });
  assert.deepEqual(inspectJpeg(jpeg({ width: 640, height: 4000, sof: 0xc2 })), { ok: true, width: 640, height: 4000 }, 'progressive');
  const exif = [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0];
  assert.deepEqual(inspectJpeg(jpeg({ extra: exif })), { ok: false, reason: 'has_metadata' });
  assert.deepEqual(inspectJpeg(jpeg({ extra: [0xff, 0xed, 0, 4, 1, 2] })), { ok: false, reason: 'has_metadata' }, 'IPTC');
  assert.deepEqual(inspectJpeg(jpeg({ extra: [0xff, 0xfe, 0, 4, 65, 66] })), { ok: false, reason: 'has_metadata' }, 'comment');
  assert.deepEqual(inspectJpeg(jpeg({ extra: [0xff, 0xe2, 0, 4, 1, 2] })), { ok: true, width: 1200, height: 800 }, 'a colour profile is allowed');
  assert.equal(inspectJpeg(jpeg({ end: false })).reason, 'truncated');
  assert.equal(inspectJpeg(jpeg({ width: 4001 })).reason, 'bad_size');
  assert.equal(inspectJpeg(jpeg({ width: 0 })).reason, 'bad_size');
  assert.equal(inspectJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])).reason, 'not_jpeg');
  assert.equal(inspectJpeg(new Uint8Array([0xff, 0xd8])).reason, 'not_jpeg');
  assert.equal(inspectJpeg(jpeg().slice(0, 30)).reason, 'truncated');
  assert.equal(validReadingImageUpload(readingImageLimits.maxBytes), true);
  for (const size of [0, readingImageLimits.maxBytes + 1, 1.5, '10', null]) assert.equal(validReadingImageUpload(size), false);
});

const wanted = (patch = {}) => ({ imageId: pid, stepId: 's1', alt, kind: 'photo', rights: true, ...patch });
test('the picture list is strict: ids, alt, kind, rights, per-step and per-lesson limits', () => {
  assert.equal(validReadingImages([]), true);
  assert.equal(validReadingImages([wanted(), wanted({ imageId: pid2, caption: 'Chú thích ngắn' })]), true);
  for (const bad of [wanted({ imageId: 'x' }), wanted({ stepId: 'Bad Id' }), wanted({ alt: 'ngắn' }), wanted({ alt: 'x'.repeat(601) }), wanted({ alt: '<b>Ngồi thẳng lưng</b>' }),
    wanted({ caption: 'Xem https://example.com' }), wanted({ kind: 'stock' }), wanted({ rights: false }), wanted({ rights: undefined }), wanted({ extra: 1 }), wanted({ caption: 'x'.repeat(401) })]) {
    assert.equal(validReadingImages([bad]), false, JSON.stringify(bad));
  }
  assert.equal(validReadingImages([wanted(), wanted()]), false, 'the same picture twice');
  const id = n => `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  assert.equal(validReadingImages(Array.from({ length: 5 }, (_, n) => wanted({ imageId: id(n) }))), false, 'five in one step');
  assert.equal(validReadingImages(Array.from({ length: 4 }, (_, n) => wanted({ imageId: id(n) }))), true);
  assert.equal(validReadingImages(Array.from({ length: 13 }, (_, n) => wanted({ imageId: id(n), stepId: `s${n}` }))), false, 'thirteen in one lesson');
  assert.equal(validReadingImages('x'), false);
});

const unit = (patch = {}) => ({ unitId: 'reading-abc', revision: 'r1', locale: 'vi-VN', title: 'Bài thử', stopGuidance: 'Dừng khi đau nhói.', media: [],
  steps: [{ id: 's1', order: 1, title: 'Bước một', body: 'Ngồi thẳng.' }, { id: 's2', order: 2, title: 'Bước hai', body: 'Thở chậm.' }], ...patch });
const file = (id, p, n, w = 1200, h = 800) => ({ id, path: p, public_name: n, width: w, height: h });

test('picture entries are built from database facts and the edit lock ignores them', () => {
  const e = imageEntry(wanted({ caption: ' Chú thích ', kind: 'ai' }), file(pid, path, name));
  assert.deepEqual(e, { id: `img-${pid}`, imageId: pid, stepId: 's1', status: 'draft_present', path, sha256: name, mime: 'image/jpeg', width: 1200, height: 800,
    alt, caption: 'Chú thích', kind: 'ai', synthetic: true, rights: 'teacher_confirmed' });
  assert.equal(imageEntry(wanted(), file(pid, path, name)).synthetic, false);
  const filled = withImages(unit(), [e, imageEntry(wanted({ imageId: pid2, stepId: 's2' }), file(pid2, path2, name2))]);
  assert.deepEqual(filled.steps.map(s => s.mediaIds), [[`img-${pid}`], [`img-${pid2}`]]);
  assert.equal(filled.media.length, 2);
  assert.equal(teacherImageEntries(filled).length, 2);
  assert.deepEqual(withoutTeacherImages(filled), unit(), 'the lesson without its pictures is the lesson as it was');
  assert.equal(readingEditProblem(withoutTeacherImages(filled), withoutTeacherImages(unit())), null);
  // Library media and its steps stay locked; a forged entry (imageId or an img- id) is not library media.
  const library = unit({ media: [{ id: 'cobra-1', stepId: 's1', status: 'draft_present' }], steps: [{ id: 's1', order: 1, title: 'a', body: 'b', mediaIds: ['cobra-1'] }] });
  const both = withImages(library, [e]);
  assert.deepEqual(both.steps[0].mediaIds, ['cobra-1', `img-${pid}`]);
  assert.equal(readingEditProblem(withoutTeacherImages(both), withoutTeacherImages(library)), null);
  assert.equal(readingEditProblem(library, { ...library, media: [] }), 'media_locked');
});

function harness(options = {}) {
  const calls = [], storage = [];
  const files = bucket => ({
    createSignedUploadUrl: async p => { storage.push(['upload_url', bucket, p]); return { data: { signedUrl: 'https://x.invalid/u', token: 'fictional-token', path: p }, error: null }; },
    createSignedUrls: async (paths, seconds) => { storage.push(['sign', bucket, paths, seconds]); return { data: [{ path: paths[0], signedUrl: 'https://x.invalid/s', error: null }], error: null }; },
    list: async (folder, opts) => { storage.push(['list', bucket, folder, opts.search]); return options.list ?? { data: [{ name: pid, metadata: { size: 120_000, mimetype: 'image/jpeg' } }], error: null }; },
    download: async p => { storage.push(['download', bucket, p]); const bytes = options.bytes ?? jpeg(); return { data: { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }, error: null }; },
    remove: async paths => { storage.push(['remove', bucket, paths]); return { data: [], error: null }; },
  });
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } },
      server: { rpc: async (name, args) => {
        calls.push({ name, args });
        if (name === 'mcy_reading_images_sweep') return { data: { removed: 0 }, error: null };
        if (name === 'mcy_reading_image_cleanup_claim') return { data: { items: options.queue ?? [] }, error: null };
        if (name === 'mcy_reading_image_cleanup_done') return { data: { removed: args.p_paths.length }, error: null };
        const out = typeof options.rpc === 'function' ? options.rpc(name, args) : options.rpc;
        return out ?? { data: { id: pid, path }, error: null };
      }, storage: { from: files } } }),
    readModels: async () => { throw new Error('must not call provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  return { calls, storage, names: () => calls.map(c => c.name), run: async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; } };
}

test('begin checks the request first, then signs a one-time upload into the private bucket only', async () => {
  for (const body of [{ action: 'reading_image_begin', itemId: 'Bad Id', size: 10 }, { action: 'reading_image_begin', itemId: 'reading-x', size: readingImageLimits.maxBytes + 1 },
    { action: 'reading_image_begin', itemId: 'reading-x', size: 10, teacherId: actor }, { action: 'reading_image_begin', size: 10 }]) {
    const h = harness(); assert.equal((await h.run(body)).status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0);
  }
  const h = harness();
  const r = await h.run({ action: 'reading_image_begin', itemId: 'reading-x', size: 90_000 });
  assert.deepEqual([r.status, r.body], [200, { id: pid, path, token: 'fictional-token', bucket: 'teacher-private' }]);
  assert.deepEqual(h.calls[0], { name: 'mcy_reading_image_begin', args: { p_actor_id: actor, p_item_id: 'reading-x', p_size: 90_000 } });
  assert.deepEqual(h.storage, [['upload_url', 'teacher-private', path]]);
  for (const bad of [`reading-images/5b000000-0000-4000-8000-0000000000ff/${pid}`, '../teacher-public/x', `portraits/${actor}/${pid}`]) {
    const b = harness({ rpc: { data: { id: pid, path: bad }, error: null } });
    assert.equal((await b.run({ action: 'reading_image_begin', itemId: 'reading-x', size: 1 })).status, 503, bad);
    assert.equal(b.storage.length, 0, 'an unexpected path is never signed');
  }
  for (const [error, status, code] of [[{ code: 'PT429', message: 'image_limit_reached' }, 429, 'image_limit_reached'], [{ code: '42501', message: 'content_review_access_required' }, 403, 'content_review_access_required'],
    [{ code: '42501', message: 'Private detail' }, 403, 'content_access_required'], [{ code: '22023', message: 'content_item_not_found' }, 404, 'content_item_not_found'], [{ code: 'XX000', message: 'secret' }, 503, 'image_result_uncertain']]) {
    const e = harness({ rpc: { data: null, error } }); const x = await e.run({ action: 'reading_image_begin', itemId: 'reading-x', size: 1 });
    assert.deepEqual([x.status, x.body.error], [status, code]); assert.equal(JSON.stringify(x.body).includes('Private'), false);
  }
});

test('finish reads type and size from Storage and the pixels from the file; a bad file is removed and never recorded', async () => {
  const h = harness({ rpc: { data: { id: pid, status: 'ready', width: 1200, height: 800, size_bytes: 120_000, unchanged: false }, error: null }, bytes: jpeg() });
  // The fake file has its real length, so the listed size must match it.
  const length = jpeg().length;
  const ok = harness({ list: { data: [{ name: pid, metadata: { size: length, mimetype: 'image/jpeg' } }], error: null }, rpc: { data: { id: pid, status: 'ready', width: 1200, height: 800, unchanged: false }, error: null } });
  const r = await ok.run({ action: 'reading_image_finish', imageId: pid });
  assert.deepEqual([r.status, r.body.receipt.status], [200, 'ready']);
  assert.deepEqual(ok.calls.map(c => c.name), ['mcy_reading_image_finish']);
  assert.deepEqual(ok.calls[0].args, { p_actor_id: actor, p_id: pid, p_size: length, p_mime: 'image/jpeg', p_width: 1200, p_height: 800 });
  assert.deepEqual(ok.storage.map(s => s[0]), ['list', 'download']);
  assert.equal((await h.run({ action: 'reading_image_finish', imageId: pid, extra: 1 })).status, 400);
  assert.equal((await h.run({ action: 'reading_image_finish', imageId: 'x' })).status, 400);
  const bad = async (options, status, error) => {
    const b = harness(options); const x = await b.run({ action: 'reading_image_finish', imageId: pid });
    assert.deepEqual([x.status, x.body.error], [status, error]);
    assert.equal(b.calls.length, 0, 'nothing is recorded');
    return b;
  };
  const exif = jpeg({ extra: [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0] });
  const meta = await bad({ bytes: exif, list: { data: [{ name: pid, metadata: { size: exif.length, mimetype: 'image/jpeg' } }], error: null } }, 400, 'image_has_metadata');
  assert.deepEqual(meta.storage.at(-1), ['remove', 'teacher-private', [path]]);
  const png = await bad({ list: { data: [{ name: pid, metadata: { size: 1000, mimetype: 'image/png' } }], error: null } }, 400, 'upload_mismatch');
  assert.deepEqual(png.storage.at(-1), ['remove', 'teacher-private', [path]]);
  await bad({ list: { data: [{ name: pid, metadata: { size: readingImageLimits.maxBytes + 1, mimetype: 'image/jpeg' } }], error: null } }, 400, 'upload_mismatch');
  await bad({ list: { data: [{ name: pid, metadata: { size: length + 5, mimetype: 'image/jpeg' } }], error: null } }, 400, 'upload_mismatch');
  await bad({ bytes: jpeg({ width: 5000 }), list: { data: [{ name: pid, metadata: { size: jpeg({ width: 5000 }).length, mimetype: 'image/jpeg' } }], error: null } }, 400, 'upload_mismatch');
  await bad({ list: { data: [], error: null } }, 400, 'upload_missing');
});

test('open signs a 5-minute link for one path from the database; read lists, and sweeps the removal queue best effort', async () => {
  const h = harness({ rpc: { data: { path }, error: null } });
  const r = await h.run({ action: 'reading_image_open', imageId: pid });
  assert.deepEqual([r.status, r.body], [200, { url: 'https://x.invalid/s', expiresIn: 300 }]);
  assert.deepEqual(h.storage, [['sign', 'teacher-private', [path], 300]]);
  const odd = harness({ rpc: { data: { path: '../x' }, error: null } });
  assert.equal((await odd.run({ action: 'reading_image_open', imageId: pid })).status, 503); assert.equal(odd.storage.length, 0);
  const denied = harness({ rpc: { data: null, error: { code: '42501', message: 'content_review_access_required' } } });
  assert.deepEqual((await denied.run({ action: 'reading_image_open', imageId: pid })).status, 403);

  const queue = [{ bucket: 'reading-images', path }, { bucket: 'reading-published', path: `${name}.jpg` }, { bucket: 'reading-images', path: '../evil' }, { bucket: 'reading-published', path: 'manifest.json' }];
  const list = harness({ queue, rpc: { data: { items: [{ id: pid, width: 1200, height: 800, size_bytes: 1, created_at: 'x' }] }, error: null } });
  const l = await list.run({ action: 'reading_images_read', itemId: 'reading-x' });
  assert.deepEqual([l.status, l.body.items.length], [200, 1]);
  assert.deepEqual(list.storage, [['remove', 'teacher-private', [path]], ['remove', 'reading-published', [`${name}.jpg`]]], 'only well-formed names are removed');
  assert.deepEqual(list.calls.filter(c => c.name === 'mcy_reading_image_cleanup_done').map(c => [c.args.p_bucket, c.args.p_paths]), [['reading-images', [path]], ['reading-published', [`${name}.jpg`]]]);
});

// --- save_content with pictures ---
const saveBody = (payload, patch = {}) => ({ action: 'save_content', kind: 'reading_unit', itemId: 'reading-abc', title: 'Bài thử', payload, expectedSeq: 1, ...patch });
const previousWith = (entries = []) => withImages(unit(), entries);
const rpcFor = (previous, found) => name => name === 'mcy_content_read_version' ? { data: { item_id: 'reading-abc', seq: 1, payload: previous }, error: null }
  : name === 'mcy_reading_images_resolve' ? { data: { items: found }, error: null } : name === 'mcy_content_save_version' ? { data: { item_id: 'reading-abc', seq: 2, status: 'draft' }, error: null } : undefined;
const saved = h => h.calls.find(c => c.name === 'mcy_content_save_version').args.p_payload;

test('a save names the pictures wanted; the server builds their entries from the database and refuses one that is not ready', async () => {
  const found = [{ id: pid, path, public_name: name, width: 1200, height: 800 }, { id: pid2, path: path2, public_name: name2, width: 800, height: 1200 }];
  const h = harness({ rpc: rpcFor(unit(), found) });
  const r = await h.run(saveBody(unit(), { images: [wanted(), wanted({ imageId: pid2, stepId: 's2', kind: 'drawing', caption: 'Nét vẽ tay' })] }));
  assert.equal(r.status, 200);
  assert.deepEqual(h.names(), ['mcy_content_read_version', 'mcy_reading_images_resolve', 'mcy_content_save_version']);
  assert.deepEqual(h.calls[1].args, { p_actor_id: actor, p_item_id: 'reading-abc', p_ids: [pid, pid2] });
  const out = saved(h);
  assert.deepEqual(out.media.map(m => [m.id, m.sha256, m.kind, m.synthetic, m.rights]), [[`img-${pid}`, name, 'photo', false, 'teacher_confirmed'], [`img-${pid2}`, name2, 'drawing', false, 'teacher_confirmed']]);
  assert.deepEqual(out.steps.map(s => s.mediaIds), [[`img-${pid}`], [`img-${pid2}`]]);
  assert.equal(out.media[1].caption, 'Nét vẽ tay'); assert.equal(out.media[0].width, 1200);

  // A picture the database does not return (not ready, someone else's, another lesson, expired) refuses the whole save.
  const missing = harness({ rpc: rpcFor(unit(), [found[0]]) });
  const m = await missing.run(saveBody(unit(), { images: [wanted(), wanted({ imageId: pid2, stepId: 's2' })] }));
  assert.deepEqual([m.status, m.body.error], [400, 'image_not_ready']); assert.equal(missing.names().includes('mcy_content_save_version'), false);
  // A step that does not exist, a malformed list, or pictures on another kind never reach the database.
  for (const body of [saveBody(unit(), { images: [wanted({ stepId: 's9' })] }), saveBody(unit(), { images: [wanted({ rights: false })] }), saveBody(unit(), { images: 'x' }),
    { ...saveBody({ youtubeId: 'AAAAAAAAAAA', summary: 'Fictional summary', durationLabel: '0:43', orientation: 'portrait' }, { kind: 'video_lesson', itemId: undefined, expectedSeq: 0, images: [wanted()] }) }]) {
    const x = harness({ rpc: rpcFor(unit(), found) }); const y = await x.run(body);
    assert.equal(y.status, 400, JSON.stringify(body).slice(0, 80)); assert.equal(x.calls.length, 0);
  }
  // An empty list removes the pictures; a save without the list keeps the pictures of the last version and drops those of a removed step.
  const before = previousWith([imageEntry(wanted(), file(pid, path, name)), imageEntry(wanted({ imageId: pid2, stepId: 's2' }), file(pid2, path2, name2))]);
  const cleared = harness({ rpc: rpcFor(before, []) });
  assert.equal((await cleared.run(saveBody(unit(), { images: [] }))).status, 200);
  assert.deepEqual([saved(cleared).media, cleared.names().includes('mcy_reading_images_resolve')], [[], false]);
  const kept = harness({ rpc: rpcFor(before, []) });
  assert.equal((await kept.run(saveBody(before))).status, 200);
  assert.deepEqual(saved(kept).media.map(m => m.id), [`img-${pid}`, `img-${pid2}`]);
  const oneStep = harness({ rpc: rpcFor(before, []) });
  const fewer = unit({ steps: [unit().steps[0]] });
  assert.equal((await oneStep.run(saveBody(fewer))).status, 200);
  assert.deepEqual(saved(oneStep).media.map(m => m.id), [`img-${pid}`]);
});

test('a request cannot smuggle a picture entry, and library media stays locked', async () => {
  const forged = { id: 'img-evil', imageId: pid, stepId: 's1', status: 'draft_present', path: `reading-images/${actor}/${pid2}`, sha256: 'e'.repeat(64), mime: 'image/jpeg', width: 10, height: 10, alt, kind: 'photo', synthetic: false, rights: 'teacher_confirmed' };
  const h = harness({ rpc: rpcFor(unit(), []) });
  const r = await h.run(saveBody(unit({ media: [forged], steps: [{ ...unit().steps[0], mediaIds: ['img-evil'] }, unit().steps[1]] })));
  assert.equal(r.status, 200);
  assert.deepEqual([saved(h).media, saved(h).steps[0].mediaIds], [[], undefined], 'the forged entry is dropped, not stored');
  // Library media of an old lesson cannot be changed through a picture list.
  const library = unit({ media: [{ id: 'cobra-1', stepId: 's1', status: 'draft_present' }], steps: [{ ...unit().steps[0], mediaIds: ['cobra-1'] }, unit().steps[1]] });
  const lock = harness({ rpc: rpcFor(library, []) });
  const tampered = unit();
  assert.deepEqual([(await lock.run(saveBody(tampered, { images: [] }))).status, lock.names().includes('mcy_content_save_version')], [400, false]);
  const fine = harness({ rpc: rpcFor(library, [{ id: pid, path, public_name: name, width: 1200, height: 800 }]) });
  assert.equal((await fine.run(saveBody(library, { images: [wanted()] }))).status, 200);
  assert.deepEqual([saved(fine).steps[0].mediaIds, saved(fine).media.map(m => m.id)], [['cobra-1', `img-${pid}`], ['cobra-1', `img-${pid}`]]);
  // The stored size still has to fit.
  const big = harness({ rpc: rpcFor(unit(), Array.from({ length: 12 }, (_, n) => ({ id: `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`, path: `reading-images/${actor}/5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`, public_name: String(n % 10).repeat(64), width: 1, height: 1 }))) });
  const many = Array.from({ length: 12 }, (_, n) => wanted({ imageId: `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`, stepId: n < 6 ? 's1' : 's2', alt: 'x'.repeat(600) }));
  const b = await big.run(saveBody(unit(), { images: many.map(i => ({ ...i, alt: 'Ảnh ' + 'ạ'.repeat(550) })) }));
  assert.deepEqual([b.status, b.body.error], [400, 'invalid_content'], 'six pictures in a step is more than the limit of four');
});

// --- publication ---
const approvedUnit = (entries, steps) => {
  const base = withImages(unit({ steps: steps ?? unit().steps }), entries);
  return { id: 'reading-abc', scope: 'learning_reading', version: 'a'.repeat(64), title: 'Bài thử', unit: base, seq: 2 };
};
function fakeStorage(options = {}) {
  const buckets = { [PREVIEW_BUCKET]: new Map(), [PUBLISHED_BUCKET]: new Map(), [TEACHER_BUCKET]: new Map([[path, 'img'], [path2, 'img']]) };
  const log = [];
  const storage = { from: bucket => ({
    copy: async (from, to, o) => { log.push(['copy', bucket, from, to, o?.destinationBucket]); if (options.copyError?.(from)) return { data: null, error: { message: 'boom', statusCode: '500' } };
      const src = buckets[bucket]; if (!src.has(from)) return { data: null, error: { message: 'Object not found', statusCode: '404' } }; buckets[o?.destinationBucket ?? bucket].set(to, 'img'); return { data: {}, error: null }; },
    upload: async (p, body) => { buckets[bucket].set(p, body); return { data: {}, error: null }; },
    download: async p => { const v = buckets[bucket].get(p); return v === undefined ? { data: null, error: { message: 'Object not found', statusCode: '404' } } : { data: { text: async () => v }, error: null }; },
    remove: async paths => { log.push(['remove', bucket, ...paths]); for (const p of paths) buckets[bucket].delete(p); return { data: [], error: null }; },
  }) };
  return { storage, buckets, log };
}
const T0 = '2026-12-28T01:00:00.000Z', T1 = '2026-12-28T02:00:00.000Z';
const snapFor = c => ({ role: 'owner', default_text_only_allowed: true, approved: [{ candidate_id: c.id, content_version: c.version, reviewed_at: T0 }],
  rows: [{ candidate_id: c.id, content_version: c.version, visible: true, text_only_allowed: null, updated_at: T1 }] });

test('a teacher picture is projected as a jpg with its kind, and an AI one keeps the label', () => {
  const c = approvedUnit([imageEntry(wanted({ caption: 'Chú thích' }), file(pid, path, name)), imageEntry(wanted({ imageId: pid2, stepId: 's2', kind: 'ai' }), file(pid2, path2, name2))]);
  const p = projectUnit(c);
  assert.equal(p.ok, true);
  assert.deepEqual(p.unit.steps[0].images, [{ sha256: name, width: 1200, height: 800, alt, caption: 'Chú thích.', ext: 'jpg', kind: 'photo' }]);
  assert.equal(p.unit.steps[1].images[0].kind, 'ai');
  assert.equal(JSON.stringify(p.unit).includes('reading-images'), false, 'no private path reaches learners');
  assert.equal(JSON.stringify(p.unit).includes(actor), false);
  // Entries that were not built by the server are held back.
  for (const mutate of [e => { e.rights = 'x'; }, e => { e.kind = 'stock'; }, e => { e.synthetic = true; }, e => { e.mime = 'image/png'; }, e => { e.path = '../x'; }, e => { e.alt = 'ngắn'; }, e => { e.sha256 = 'abc'; }, e => { delete e.imageId; }]) {
    const e = imageEntry(wanted(), file(pid, path, name)); mutate(e);
    const held = projectUnit(approvedUnit([e]));
    assert.deepEqual(held.ok, false, String(mutate)); assert.equal(held.reason, 'media_unverified');
  }
});

test('sync copies a teacher picture from the private bucket to its random public name; the manifest lists exact files; removal takes the jpg away', async () => {
  const c = approvedUnit([imageEntry(wanted(), file(pid, path, name))]);
  const f = fakeStorage();
  const r = await syncPublication(f.storage, [c], snapFor(c));
  assert.deepEqual([r.ok, r.shown], [true, ['reading-abc']]);
  assert.deepEqual(f.log.find(l => l[0] === 'copy'), ['copy', TEACHER_BUCKET, path, `${name}.jpg`, PUBLISHED_BUCKET]);
  assert.ok(f.buckets[PUBLISHED_BUCKET].has(`${name}.jpg`));
  const manifest = JSON.parse(f.buckets[PUBLISHED_BUCKET].get(MANIFEST_PATH));
  assert.deepEqual([manifest.units[0].imageHashes, manifest.units[0].imageFiles, manifest.units[0].images], [[name], [`${name}.jpg`], 'partial']);
  // again: already copied is fine
  assert.equal((await syncPublication(f.storage, [c], snapFor(c))).ok, true);
  // switched off: the old manifest lists the jpg, so it is removed
  const off = await syncPublication(f.storage, [c], { ...snapFor(c), rows: [] });
  assert.equal(off.ok, true);
  assert.equal(f.buckets[PUBLISHED_BUCKET].has(`${name}.jpg`), false);
  // an older manifest that listed hashes only still removes its webp files
  const old = fakeStorage();
  old.buckets[PUBLISHED_BUCKET].set(imagePath('b'.repeat(64)), 'img');
  old.buckets[PUBLISHED_BUCKET].set(MANIFEST_PATH, JSON.stringify({ v: 1, generatedAt: T0, units: [{ id: 'reading-old', version: 'b'.repeat(64), title: 'x', steps: 1, images: 'none', imageHashes: ['b'.repeat(64)], path: `units/reading-old/${'b'.repeat(64)}.json` }] }));
  await syncPublication(old.storage, [], snapFor(c));
  assert.equal(old.buckets[PUBLISHED_BUCKET].has(imagePath('b'.repeat(64))), false);
  // the private file is gone or the copy fails: the lesson is held, nothing half-published
  const gone = fakeStorage(); gone.buckets[TEACHER_BUCKET].delete(path);
  const g = await syncPublication(gone.storage, [c], snapFor(c));
  assert.deepEqual([g.shown, g.held], [[], [{ id: 'reading-abc', reason: 'media_copy_failed' }]]);
  const boom = fakeStorage({ copyError: () => true });
  assert.deepEqual((await syncPublication(boom.storage, [c], snapFor(c))).held, [{ id: 'reading-abc', reason: 'media_copy_failed' }]);
});
