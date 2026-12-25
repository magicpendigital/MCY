import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { allowedInviteOrigin, createInviteOpenHandler, INVITE_OPEN_MAX_BYTES, validInviteOpen } from '../supabase/functions/_shared/inviteOpen.ts';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';
import { INVITE_OPEN_COUNT_ENABLED, recordInviteOpen } from '../src/share/inviteOpen.ts';
import { inviteOpenBody } from '../src/share/inviteLink.ts';

// X2b (plan 2026-11-30-x2-invite-open-count): the one public Edge path. A fake rpc; fixtures, not staging evidence.
const APP = 'https://motchutyoga.magicpendigital.com';

function harness(rpcResult) {
  const calls = [];
  const handler = createInviteOpenHandler({
    server: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return rpcResult ?? { data: { recorded: true }, error: null }; } }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const run = async ({ body = { topic: 'co-vai', kind: 's4', code: 'ab12cd34' }, origin = APP, method = 'POST', type = 'application/json', raw } = {}) => {
    const headers = { ...(origin ? { origin } : {}), ...(type ? { 'content-type': type } : {}) };
    const init = { method, headers };
    if (method === 'POST') init.body = raw ?? JSON.stringify(body);
    const response = await handler(new Request('https://edge.invalid/functions/v1/invite-open', init));
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  return { calls, run };
}

// E4 (8/12) added mcy-feedback, which verifies an optional token itself; P1-1 (18/12) added mcy-measure (anonymous measurement, Owner exception pending in
// plans/active/2026-12-18-anonymous-measurement-p1-1.md section 13). The list stays exact, so a fourth public function fails here.
// reading-web (plans/active/2026-12-25-bai-doc-web.md): GET only, no input, returns only what the public lesson pages show.
test('config: invite-open, mcy-feedback, mcy-measure and reading-web are the only functions without gateway JWT, and learner-practice keeps it', async () => {
  const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');
  const sections = config.split(/(?=^\[)/m).filter(section => section.trimStart().startsWith('[functions.'));
  const open = sections.filter(section => /^verify_jwt\s*=\s*false\s*$/m.test(section)).map(section => section.trim().split(']')[0]);
  assert.deepEqual(open, ['[functions.invite-open', '[functions.mcy-feedback', '[functions.mcy-measure', '[functions.reading-web']);
  assert.ok(sections.some(section => section.trimStart().startsWith('[functions.learner-practice]') && /^verify_jwt\s*=\s*true\s*$/m.test(section)));
});

test('origins: the app, its Vercel Previews, Android, iOS and local development only', () => {
  for (const origin of [APP, 'https://mcy-git-main-magicpens-projects.vercel.app', 'https://mcy-abc123-magicpens-projects.vercel.app',
    'https://localhost', 'capacitor://localhost', 'http://localhost:5174', 'http://127.0.0.1:4173']) assert.equal(allowedInviteOrigin(origin), true, origin);
  for (const origin of [null, '', 'null', 'https://evil.test', 'https://mcy-x.vercel.app.evil.test', 'https://notmcy.vercel.app', 'https://mcy-six.vercel.app', 'https://mcy.vercel.app', 'http://motchutyoga.magicpendigital.com',
    'https://motchutyoga.magicpendigital.com.evil.test', 'http://localhost.evil.test', 'https://nilaza.vercel.app']) assert.equal(allowedInviteOrigin(origin), false, String(origin));
});

test('shape: exactly topic, kind and code with known values', () => {
  assert.equal(validInviteOpen({ topic: 'lung', kind: 's1', code: '0a1b2c3d' }), true);
  for (const bad of [null, [], 'x', {}, { topic: 'lung', kind: 's1' }, { topic: 'lung', kind: 's1', code: '0a1b2c3d', userId: 'u' },
    { topic: 'cổ', kind: 's1', code: '0a1b2c3d' }, { topic: 'lung', kind: 's2', code: '0a1b2c3d' }, { topic: 'lung', kind: 's1', code: '0A1B2C3D' },
    { topic: 'lung', kind: 's1', code: '0a1b2c3' }, { topic: 'lung', kind: 's1', code: 12345678 }]) assert.equal(validInviteOpen(bad), false, JSON.stringify(bad));
});

test('a valid opening calls the service-only RPC once and answers 202 without saying whether it was written', async () => {
  const h = harness({ data: { recorded: false, reason: 'recent' }, error: null });
  const r = await h.run();
  assert.deepEqual([r.status, r.body], [202, { ok: true }]);
  assert.deepEqual(h.calls, [{ name: 'mcy_record_invite_open', args: { p_topic: 'co-vai', p_kind: 's4', p_code: 'ab12cd34' } }]);
  assert.equal(r.headers.get('access-control-allow-origin'), APP);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('everything else is refused before the database', async () => {
  const cases = [
    [{ origin: null }, 403], [{ origin: 'https://evil.test' }, 403], [{ method: 'GET' }, 405], [{ type: 'text/plain' }, 415], [{ type: null }, 415],
    [{ raw: '{"topic":' }, 400], [{ body: { topic: 'lung', kind: 's1', code: 'zz' } }, 400], [{ body: { topic: 'lung', kind: 's1', code: 'ab12cd34', ip: '1.2.3.4' } }, 400],
    [{ raw: JSON.stringify({ topic: 'lung', kind: 's1', code: 'ab12cd34', pad: 'x'.repeat(INVITE_OPEN_MAX_BYTES) }) }, 413],
  ];
  for (const [options, status] of cases) {
    const h = harness();
    const r = await h.run(options);
    assert.equal(r.status, status, JSON.stringify(options));
    assert.equal(h.calls.length, 0, JSON.stringify(options));
  }
  const denied = await harness().run({ origin: 'https://evil.test' });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('preflight answers only app origins; database errors map to stable codes', async () => {
  const pre = await harness().run({ method: 'OPTIONS' });
  assert.deepEqual([pre.status, pre.headers.get('access-control-allow-methods'), pre.headers.get('access-control-allow-headers')], [204, 'POST, OPTIONS', 'content-type']);
  assert.equal((await harness().run({ method: 'OPTIONS', origin: 'https://evil.test' })).status, 403);
  assert.deepEqual((await harness({ data: null, error: { code: '22023', message: 'invalid_invite_open' } }).run()).body, { error: 'invalid_request' });
  const down = await harness({ data: null, error: { code: 'XX000', message: 'boom' } }).run();
  assert.deepEqual([down.status, down.body], [503, { error: 'unavailable' }]);
});

test('client: sends once per device and code, nothing without kind/code, never throws', async () => {
  assert.equal(INVITE_OPEN_COUNT_ENABLED, true);
  assert.equal(inviteOpenBody({ regionId: 'back', kind: null, code: null }), null);
  assert.deepEqual(inviteOpenBody({ regionId: 'back', kind: 's1', code: 'ab12cd34' }), { topic: 'lung', kind: 's1', code: 'ab12cd34' });
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const sent = [];
  const fetcher = async (url, init) => { sent.push({ url, init }); return {}; };
  const open = invite => inviteOpenBody(invite);
  const invite = { regionId: 'neck-shoulders', kind: 's4', code: 'ab12cd34' };
  const endpoint = 'https://x.supabase.co/functions/v1/invite-open';
  assert.equal(recordInviteOpen(open(invite), endpoint, storage, fetcher), true);
  assert.equal(recordInviteOpen(open(invite), endpoint, storage, fetcher), false);
  assert.equal(recordInviteOpen(open({ ...invite, code: 'zz99yy88' }), endpoint, storage, fetcher), true);
  assert.equal(recordInviteOpen(open({ regionId: 'back', kind: null, code: null }), endpoint, storage, fetcher), false);
  assert.equal(recordInviteOpen(open(invite), null, storage, fetcher), false);
  assert.equal(sent.length, 2);
  assert.deepEqual(JSON.parse(sent[0].init.body), { topic: 'co-vai', kind: 's4', code: 'ab12cd34' });
  assert.deepEqual([sent[0].url, sent[0].init.method, sent[0].init.credentials, sent[0].init.keepalive, Object.keys(sent[0].init.headers)], [endpoint, 'POST', 'omit', undefined, ['Content-Type']]);
  // A failing network or broken storage never reaches the caller.
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(recordInviteOpen(open({ ...invite, code: 'qq11ww22' }), endpoint, broken, async () => { throw new Error('offline'); }), true);
  assert.equal(recordInviteOpen(open({ ...invite, code: 'qq11ww33' }), endpoint, null, () => { throw new Error('sync'); }), false);
});
