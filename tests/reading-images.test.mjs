// Images in a teacher's reading lesson (board BD-6, plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, PR B): the server cleaning of
// an uploaded JPEG, the upload and view actions, the payload rules, the publication and the public web page. Offline with fictional data;
// the database side is tests/teacher-reading-images-rehearsal.cjs (PGlite).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { cleanJpeg } from '../supabase/functions/_shared/readingImageFile.ts';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { readingEditProblem, validNewReadingUnit, validReadingUnit } from '../supabase/functions/_shared/contentWorkspaceContract.ts';
import { databaseReadingUnits } from '../supabase/functions/_shared/readingUnitSource.ts';
import { evaluateUnit, projectUnit, syncPublication, MANIFEST_PATH, PUBLISHED_BUCKET, UPLOAD_BUCKET } from '../supabase/functions/_shared/readingPublication.ts';
import { handleContentReview } from '../supabase/functions/_shared/contentReview.ts';
import { createReadingWebHandler } from '../supabase/functions/_shared/readingWeb.ts';
import { createReadingPages } from '../api/bai-doc.js';

const actor = '55000000-0000-4000-8000-000000000001';
const imageId = '77000000-0000-4000-8000-000000000001';
const path = `reading/${actor}/${imageId}`;
const mediaId = `up-${imageId.replaceAll('-', '')}`;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// A small fictional JPEG: only the structure the cleaner reads, not a decodable picture.
const segment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255]), Buffer.from(data)]);
const jfif = segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'binary'));
const exif = segment(0xe1, Buffer.from('Exif\0\0GPS 10.77N 106.70E', 'binary'));
const comment = segment(0xfe, Buffer.from('Secret camera note'));
const table = segment(0xdb, Buffer.alloc(65, 1));
const frame = (width, height) => segment(0xc0, Buffer.from([8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]));
const scan = Buffer.concat([segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])]);
const SOI = Buffer.from([0xff, 0xd8]), EOI = Buffer.from([0xff, 0xd9]);
const jpeg = ({ width = 1600, height = 900, extra = [] } = {}) => Buffer.concat([SOI, jfif, ...extra, table, frame(width, height), scan, EOI]);
const dirty = Buffer.concat([jpeg({ extra: [exif, comment] }), Buffer.from('trailing-thumbnail')]);
const clean = jpeg();

test('cleaning drops capture data, comments and anything after the end; it measures the frame', () => {
  const out = cleanJpeg(new Uint8Array(dirty));
  assert.deepEqual([out.width, out.height], [1600, 900]);
  assert.deepEqual(Buffer.from(out.bytes), clean);
  for (const word of ['Exif', 'GPS', 'Secret', 'trailing']) assert.equal(Buffer.from(out.bytes).includes(word), false, word);
  assert.deepEqual(Buffer.from(cleanJpeg(out.bytes).bytes), clean, 'cleaning twice changes nothing');
  // Restart markers and stuffed bytes belong to the picture data.
  assert.equal(Buffer.from(out.bytes).includes(Buffer.from([0xff, 0xd0, 0x56])), true);
});

test('anything that is not one complete JPEG is refused', () => {
  const bad = {
    png: Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), empty: Buffer.alloc(0), truncated: clean.subarray(0, clean.length - 2),
    noFrame: Buffer.concat([SOI, jfif, table, scan, EOI]), noScan: Buffer.concat([SOI, jfif, frame(10, 10), EOI]), twoFrames: jpeg({ extra: [frame(10, 10)] }),
    zeroSize: jpeg({ width: 0 }), lengthPastEnd: Buffer.concat([SOI, Buffer.from([0xff, 0xe1, 0xff, 0xff, 1, 2])]), secondImage: Buffer.concat([SOI, SOI, jfif, EOI]),
  };
  for (const [name, bytes] of Object.entries(bad)) assert.equal(cleanJpeg(new Uint8Array(bytes)), null, name);
});

// ---- Edge actions ----
function harness({ rpc = {}, files = {}, removeError = false } = {}) {
  const calls = [], stored = new Map(Object.entries(files));
  const bucket = name => ({
    createSignedUploadUrl: async p => { calls.push(['sign-upload', name, p]); return { data: { token: 'one-time' }, error: null }; },
    createSignedUrls: async (paths, seconds) => { calls.push(['sign', name, seconds, ...paths]); return { data: paths.map(p => ({ path: p, signedUrl: `https://files.invalid/${p}?t=1`, error: null })), error: null }; },
    download: async p => { calls.push(['download', name, p]); const bytes = stored.get(p); return bytes ? { data: { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }, error: null } : { data: null, error: { message: 'Object not found' } }; },
    upload: async (p, body, options) => { calls.push(['upload', name, p, options.contentType]); stored.set(p, Buffer.from(body)); return { data: {}, error: null }; },
    remove: async paths => { calls.push(['remove', name, ...paths]); if (removeError) return { data: null, error: { message: 'boom' } }; for (const p of paths) stored.delete(p); return { data: [], error: null }; },
  });
  const server = {
    storage: { from: bucket },
    rpc: async (name, args) => { calls.push(['rpc', name, args]); const answer = typeof rpc[name] === 'function' ? rpc[name](args) : rpc[name]; return answer ?? { data: null, error: { code: 'XX000', message: 'unexpected' } }; },
  };
  const handler = createOwnerControlPlaneHandler({
    env: key => key === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: actor, email_confirmed_at: '2026-10-01' } }, error: null }) } }, server }),
    readModels: async () => { throw new Error('no provider'); }, readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  const run = async body => { const r = await handler(new Request('https://edge.invalid', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer fictional-only' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
  return { run, calls, stored, server, rpcNames: () => calls.filter(c => c[0] === 'rpc').map(c => c[1]) };
}
const ok = data => ({ data, error: null });
const refusal = (code, message) => ({ data: null, error: { code, message } });
const nothingQueued = ok({ paths: [] });

test('begin: size first, then the database decides, then a one-time upload address', async () => {
  const h = harness({ rpc: { mcy_reading_image_sweep: nothingQueued, mcy_reading_image_begin: ok({ id: imageId, path }) } });
  const r = await h.run({ action: 'reading_image_begin', size: 1000 });
  assert.deepEqual([r.status, r.body], [200, { id: imageId, path, token: 'one-time', bucket: UPLOAD_BUCKET }]);
  assert.deepEqual(h.calls.find(c => c[1] === 'mcy_reading_image_begin')[2], { p_actor_id: actor, p_size: 1000 });
  for (const [body, error] of [[{ size: 409601 }, 'reading_image_too_large'], [{ size: 0 }, 'invalid_image'], [{ size: '5' }, 'invalid_image'], [{ size: 5, path }, 'invalid_request']]) {
    const bad = harness();
    const out = await bad.run({ action: 'reading_image_begin', ...body });
    assert.deepEqual([out.status, out.body.error], [400, error], JSON.stringify(body));
    assert.equal(bad.calls.length, 0);
  }
  for (const [answer, status, error] of [[refusal('42501', 'reading_images_disabled'), 403, 'reading_images_disabled'], [refusal('PT429', 'x'), 429, 'reading_image_limit_reached'], [refusal('42501', 'private detail'), 403, 'content_access_required'], [ok({ id: imageId, path: `reading/${imageId}/${imageId}` }), 503, 'content_result_uncertain']]) {
    const out = await harness({ rpc: { mcy_reading_image_sweep: nothingQueued, mcy_reading_image_begin: answer } }).run({ action: 'reading_image_begin', size: 10 });
    assert.deepEqual([out.status, out.body.error], [status, error]);
  }
});

test('finish: the server reads the file, strips it, stores the clean bytes and records their hash and size', async () => {
  const h = harness({ files: { [path]: dirty }, rpc: { mcy_reading_image_path: ok({ path, status: 'uploading' }), mcy_reading_image_ready: args => ok({ id: args.p_id, path }) } });
  const r = await h.run({ action: 'reading_image_finish', imageId });
  assert.deepEqual([r.status, r.body.image], [200, { id: mediaId, path, sha256: sha256(clean), mime: 'image/jpeg', width: 1600, height: 900 }]);
  assert.deepEqual(h.stored.get(path), clean);
  assert.deepEqual(h.calls.find(c => c[1] === 'mcy_reading_image_ready')[2], { p_actor_id: actor, p_id: imageId, p_size: clean.length, p_sha256: sha256(clean), p_width: 1600, p_height: 900 });
  // An already clean file is not written again.
  const same = harness({ files: { [path]: clean }, rpc: { mcy_reading_image_path: ok({ path }), mcy_reading_image_ready: ok({}) } });
  await same.run({ action: 'reading_image_finish', imageId });
  assert.equal(same.calls.some(c => c[0] === 'upload'), false);
});

test('finish: a wrong, too large or missing file never becomes usable', async () => {
  for (const [bytes, error] of [[Buffer.from('%PDF-1.7 not a picture'), 'invalid_image'], [jpeg({ width: 4001 }), 'invalid_image'], [Buffer.concat([clean, Buffer.alloc(409600)]), 'reading_image_too_large']]) {
    const h = harness({ files: { [path]: bytes }, rpc: { mcy_reading_image_path: ok({ path }), mcy_reading_image_reject: ok(null), mcy_reading_image_sweep: ok({ paths: [path] }), mcy_reading_image_sweep_done: ok(null) } });
    const r = await h.run({ action: 'reading_image_finish', imageId });
    assert.deepEqual([r.status, r.body.error], [400, error]);
    assert.equal(h.rpcNames().includes('mcy_reading_image_ready'), false);
    assert.equal(h.stored.has(path), false, 'the rejected file is removed');
  }
  const gone = await harness({ rpc: { mcy_reading_image_path: ok({ path }) } }).run({ action: 'reading_image_finish', imageId });
  assert.deepEqual([gone.status, gone.body.error], [400, 'upload_missing']);
  // A path outside the actor's folder is never read, whatever the database says.
  const other = harness({ rpc: { mcy_reading_image_path: ok({ path: `reading/${imageId}/${imageId}` }) } });
  assert.equal((await other.run({ action: 'reading_image_finish', imageId })).status, 503);
  assert.equal(other.calls.some(c => c[0] === 'download'), false);
});

const step = (n, patch = {}) => ({ id: `s${n}`, order: n, title: `Bước mẫu ${n}`, body: 'Ngồi vững và thở bình thường.', ...patch });
const upload = (patch = {}) => ({ id: mediaId, stepId: 's1', status: 'draft_present', source: 'upload', path, sha256: sha256(clean), mime: 'image/jpeg', width: 1600, height: 900,
  alt: 'Người ngồi thẳng trên ghế, hai chân chạm sàn', caption: '', kind: 'photo', rights: true, ...patch });
const lesson = (media = [upload()], steps = [step(1, { mediaIds: media.filter(m => m.stepId === 's1').map(m => m.id) }), step(2)]) => ({
  unitId: 'reading-0123456789abcdef', revision: 'r1', locale: 'vi-VN', title: 'Bài mẫu có hình', stopGuidance: ['Đau hoặc choáng thì dừng.'], steps, media,
});

test('view: the version read proves access; only that version\'s uploaded files are signed, for five minutes', async () => {
  const h = harness({ rpc: { mcy_content_read_version: ok({ item_id: 'reading-x', seq: 2, payload: lesson() }) } });
  const r = await h.run({ action: 'reading_image_urls', itemId: 'reading-x', seq: 2 });
  assert.deepEqual([r.status, r.body], [200, { urls: { [mediaId]: `https://files.invalid/${path}?t=1` }, expiresIn: 300 }]);
  assert.deepEqual(h.calls.at(-1), ['sign', UPLOAD_BUCKET, 300, path]);
  const denied = harness({ rpc: { mcy_content_read_version: refusal('42501', 'x') } });
  assert.equal((await denied.run({ action: 'reading_image_urls', itemId: 'reading-x', seq: 2 })).status, 403);
  assert.equal(denied.calls.some(c => c[0] === 'sign'), false);
});

test('the queue is cleared only when storage confirmed the removal, and after a discard', async () => {
  const rpc = { mcy_content_discard_draft: ok({ discarded: true }), mcy_reading_image_sweep: ok({ paths: [path, 'certificates/other'] }), mcy_reading_image_sweep_done: ok(null) };
  const h = harness({ rpc, files: { [path]: clean } });
  await h.run({ action: 'discard_draft', itemId: 'reading-0123456789abcdef', expectedSeq: 1 });
  assert.deepEqual(h.calls.filter(c => c[0] === 'remove'), [['remove', UPLOAD_BUCKET, path]], 'only reading paths are removed');
  assert.deepEqual(h.calls.find(c => c[1] === 'mcy_reading_image_sweep_done')[2], { p_actor_id: actor, p_paths: [path] });
  const failing = harness({ rpc, removeError: true });
  await failing.run({ action: 'discard_draft', itemId: 'reading-0123456789abcdef', expectedSeq: 1 });
  assert.equal(failing.rpcNames().includes('mcy_reading_image_sweep_done'), false);
});

test('the add-image switch reaches the teacher screen', async () => {
  for (const [state, images] of [[ok({ allowed: true }), true], [ok({ allowed: false }), false], [refusal('42883', 'no such function'), false]]) {
    const r = await harness({ rpc: { mcy_reading_create_state: ok({ allowed: true }), mcy_reading_image_state: state } }).run({ action: 'reading_new_state' });
    assert.deepEqual([r.status, r.body], [200, { allowed: true, images }]);
  }
});

test('payload rules: each upload sits in exactly one step, at most 4 a step and 12 a lesson', () => {
  assert.equal(validReadingUnit(lesson()), true);
  assert.equal(validReadingUnit(lesson([upload({ alt: '', kind: '', rights: false })])), true, 'a draft may still be incomplete');
  const many = n => Array.from({ length: n }, (_, i) => upload({ id: `up-${String(i).padStart(32, '0')}`, stepId: `s${1 + Math.floor(i / 4)}` }));
  const spread = media => [1, 2, 3, 4].map(n => step(n, { mediaIds: media.filter(m => m.stepId === `s${n}`).map(m => m.id) }));
  assert.equal(validReadingUnit(lesson(many(12), spread(many(12)))), true);
  assert.equal(validReadingUnit(lesson(many(13), spread(many(13)))), false);
  const five = Array.from({ length: 5 }, (_, i) => upload({ id: `up-${String(i).padStart(32, '0')}` }));
  assert.equal(validReadingUnit(lesson(five)), false);
  const bad = [lesson([upload({ alt: 'Xem tại https://x.test nhé bạn' })]), lesson([upload({ caption: '<b>x</b>' })]), lesson([upload({ path: 'certificates/a/b' })]), lesson([upload({ mime: 'image/png' })]),
    lesson([upload({ kind: 'screenshot' })]), lesson([upload({ extra: 1 })]), lesson([upload()], [step(1), step(2)]), lesson([upload()], [step(1), step(2, { mediaIds: [mediaId] })]), lesson([], [step(1, { mediaIds: [mediaId] })])];
  for (const [index, payload] of bad.entries()) assert.equal(validReadingUnit(payload), false, String(index));
  const fresh = lesson(); delete fresh.unitId; delete fresh.revision; delete fresh.locale;
  assert.equal(validNewReadingUnit(fresh), true);
  assert.equal(validNewReadingUnit({ ...fresh, media: [{ id: 'library-image', status: 'draft_present' }] }), false);
});

test('a teacher\'s lesson may change its images; a library lesson may not gain any', () => {
  const before = lesson(), without = lesson([]);
  assert.equal(readingEditProblem(without, before), null);
  assert.equal(readingEditProblem(before, without), null);
  const library = { ...lesson([]), productionStatus: 'draft' };
  assert.equal(readingEditProblem(library, { ...lesson(), productionStatus: 'draft' }), 'media_locked');
  assert.equal(readingEditProblem(before, { ...before, media: [{ id: 'x', status: 'draft_present' }] }), 'media_locked');
});

// ---- publication ----
const version = 'd'.repeat(64);
const databaseUnit = payload => databaseReadingUnits([{ item_id: 'reading-0123456789abcdef', seq: 1, content_hash: version, title: payload.title, payload }])[0];
const second = 'e1'.repeat(16);
const secondBytes = jpeg({ width: 800, height: 800 });
const secondPath = `reading/${actor}/${second.slice(0, 8)}-${second.slice(8, 12)}-4000-8000-${second.slice(20)}`;
const both = () => {
  const media = [upload(), upload({ id: `up-${second}`, stepId: 's2', path: secondPath, sha256: sha256(secondBytes), width: 800, height: 800, kind: 'ai', caption: 'Tư thế nghỉ.' })];
  return lesson(media, [step(1, { mediaIds: [mediaId] }), step(2, { mediaIds: [`up-${second}`] })]);
};
const snapshot = (visible = true) => ({ role: 'owner', default_text_only_allowed: false, approved: [{ candidate_id: 'reading-0123456789abcdef', content_version: version, reviewed_at: '2026-12-28T01:00:00.000Z' }],
  rows: [{ candidate_id: 'reading-0123456789abcdef', content_version: version, visible, text_only_allowed: null, updated_at: '2026-12-28T02:00:00.000Z' }] });

test('approved uploads are published as their own list; only AI ones are labelled', () => {
  const unit = databaseUnit(both());
  const projection = projectUnit(unit);
  assert.equal(projection.ok, true);
  assert.deepEqual(projection.unit.steps.map(s => [s.images, s.uploads]), [
    [[], [{ sha256: sha256(clean), width: 1600, height: 900, alt: upload().alt }]],
    [[], [{ sha256: sha256(secondBytes), width: 800, height: 800, alt: upload().alt, caption: 'Tư thế nghỉ.', ai: true }]],
  ]);
  assert.equal(JSON.stringify(projection.unit).includes('reading/'), false, 'no private path reaches a learner');
  assert.equal(evaluateUnit(unit, snapshot()).reason, 'ok');
  // One step without a picture follows the same text-only rule as any lesson.
  assert.equal(evaluateUnit(databaseUnit(lesson()), snapshot()).reason, 'needs_images');
  for (const patch of [{ alt: 'Ngắn' }, { kind: '' }, { rights: false }]) {
    assert.deepEqual(projectUnit(databaseUnit(lesson([upload(patch)]))), { ok: false, reason: 'media_unverified' }, JSON.stringify(patch));
  }
});

function publicationStorage(files) {
  const buckets = { 'reading-preview': new Map(), [PUBLISHED_BUCKET]: new Map(), [UPLOAD_BUCKET]: new Map(Object.entries(files)) };
  const log = [];
  return { buckets, log, storage: { from: bucket => ({
    copy: async () => ({ data: null, error: { message: 'not used for uploads' } }),
    upload: async (p, body, options) => { log.push(['upload', bucket, p, options.contentType, options.cacheControl]); buckets[bucket].set(p, typeof body === 'string' ? body : Buffer.from(body)); return { data: {}, error: null }; },
    download: async p => { const v = buckets[bucket].get(p); return v === undefined ? { data: null, error: { statusCode: '404', message: 'Object not found' } } : { data: { text: async () => String(v), arrayBuffer: async () => v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) }, error: null }; },
    remove: async paths => { log.push(['remove', bucket, ...paths]); for (const p of paths) buckets[bucket].delete(p); return { data: [], error: null }; },
  }) } };
}

test('publishing copies each approved file under its own hash, and switching off removes it', async () => {
  const unit = databaseUnit(both());
  const f = publicationStorage({ [path]: clean, [secondPath]: secondBytes });
  const on = await syncPublication(f.storage, [unit], snapshot());
  assert.deepEqual(on.shown, ['reading-0123456789abcdef']);
  const jpgs = [`${sha256(clean)}.jpg`, `${sha256(secondBytes)}.jpg`];
  for (const name of jpgs) assert.deepEqual(f.log.find(l => l[2] === name), ['upload', PUBLISHED_BUCKET, name, 'image/jpeg', '300']);
  assert.equal(f.log.at(-1)[2], MANIFEST_PATH, 'the list is written last');
  const manifest = JSON.parse(f.buckets[PUBLISHED_BUCKET].get(MANIFEST_PATH));
  assert.deepEqual([manifest.units[0].imageHashes, manifest.units[0].uploadHashes, manifest.units[0].uploadCover], [[], [sha256(clean), sha256(secondBytes)], { sha256: sha256(clean) }]);
  // `images` is what an older app reads: it cannot show uploads, so it must not promise them.
  assert.deepEqual([manifest.units[0].images, manifest.units[0].coverage], ['none', 'complete']);
  const off = await syncPublication(f.storage, [unit], snapshot(false));
  assert.deepEqual(off.shown, []);
  for (const name of jpgs) assert.equal(f.buckets[PUBLISHED_BUCKET].has(name), false, name);
  assert.equal(f.buckets[UPLOAD_BUCKET].size, 2, 'the private originals stay');
});

test('a file that is missing or does not match its approved hash is never published', async () => {
  for (const files of [{ [path]: clean }, { [path]: clean, [secondPath]: jpeg({ width: 799, height: 800 }) }]) {
    const f = publicationStorage(files);
    const result = await syncPublication(f.storage, [databaseUnit(both())], snapshot());
    assert.deepEqual([result.shown, result.held], [[], [{ id: 'reading-0123456789abcdef', reason: 'media_copy_failed' }]]);
    assert.deepEqual(JSON.parse(f.buckets[PUBLISHED_BUCKET].get(MANIFEST_PATH)).units, []);
    // The picture that did go out before the failure is taken back: no list names it, so nothing would ever remove it later.
    assert.deepEqual([...f.buckets[PUBLISHED_BUCKET].keys()].filter(name => name.endsWith('.jpg')), []);
  }
});

test('the Owner preview signs uploads from the private bucket, not the library preview', async () => {
  const payload = both();
  const signed = [];
  const server = {
    rpc: async name => name === 'mcy_reading_unit_versions' ? ok([{ item_id: 'reading-0123456789abcdef', seq: 1, content_hash: version, title: payload.title, payload }])
      : ok({ can_assign: true, items: [{ candidate_id: 'reading-0123456789abcdef', content_version: version, state: { decision: 'pending', revision: 0 } }] }),
    storage: { from: bucket => ({ createSignedUrls: async (paths, seconds) => { signed.push([bucket, seconds, paths]); return { data: paths.map(p => ({ path: p, signedUrl: `https://files.invalid/${p}`, error: null })), error: null }; } }) },
  };
  const result = await handleContentReview({ action: 'read_reading_preview', candidateId: 'reading-0123456789abcdef' }, actor, server);
  assert.equal(result.status, 200);
  assert.deepEqual(signed, [[UPLOAD_BUCKET, 300, [path, secondPath]]]);
  assert.deepEqual(Object.keys(result.body.mediaUrls), [mediaId, `up-${second}`]);
});

// ---- web ----
test('the public page shows the uploads with their description; the AI label only on AI pictures', async () => {
  const unit = databaseUnit(both());
  const f = publicationStorage({ [path]: clean, [secondPath]: secondBytes });
  await syncPublication(f.storage, [unit], snapshot());
  const published = f.buckets[PUBLISHED_BUCKET];
  const list = createReadingWebHandler({ server: () => ({ rpc: async () => ok([{ candidate_id: unit.id, content_version: version, author_name: 'Giảng viên Mẫu', reviewed_at: '2026-12-28T01:00:00.000Z' }]),
    storage: { from: () => ({ download: async p => ({ data: { text: async () => published.get(p) }, error: null }) }) } }) });
  const listed = await (await list(new Request('https://edge.invalid/reading-web'))).json();
  assert.deepEqual([listed.units[0].image, listed.units[0].upload, listed.units[0].images], [null, { sha256: sha256(clean), ai: false }, 'complete']);
  const pages = createReadingPages({ env: () => ({ VITE_SUPABASE_URL: 'https://data.invalid' }), fetcher: async url => {
    const value = url.endsWith('/functions/v1/reading-web') ? JSON.stringify(listed) : published.get(url.split('/reading-published/')[1]);
    return new Response(value ?? '', { status: value ? 200 : 404 });
  } });
  const index = await (await pages(new Request('https://site.invalid/bai-doc'))).text();
  assert.ok(index.includes(`/reading-published/${sha256(clean)}.jpg`));
  assert.equal(index.includes('class="ai"'), false, 'a photo thumbnail carries no AI label');
  const page = await (await pages(new Request(`https://site.invalid/bai-doc/${unit.id}`))).text();
  for (const name of [sha256(clean), sha256(secondBytes)]) assert.ok(page.includes(`/reading-published/${name}.jpg`));
  assert.equal(page.includes('.webp"'), false);
  const labelled = page.split('<figure>').slice(1).map(part => part.split('</figure>')[0]).map(part => [part.includes(sha256(secondBytes)), part.includes('<span class="ai">AI</span>'), part.includes('Hình minh họa tạo bằng AI.')]);
  assert.ok(labelled.length >= 2);
  for (const [isAi, tag, sentence] of labelled) assert.deepEqual([tag, sentence], [isAi, isAi]);
  assert.equal(page.includes('HÌNH AI'), false);
});
