// E4 user feedback (plan plans/active/2026-12-08-feedback-backend-1b.md): the public Edge handler `mcy-feedback`, the Owner actions in
// owner-control-plane and the typed client. Fake auth and rpc, fictional data; fixtures, not staging evidence (the database side is
// tests/feedback-rehearsal.cjs).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';
import {
  cleanFeedbackText, countFeedbackChars, FEEDBACK_COPY_DRAFT_VI, FEEDBACK_LIMITS, FEEDBACK_STRIPPED_RANGES, FEEDBACK_SUBMIT_ERRORS, readFeedbackPage,
} from '../supabase/functions/_shared/feedbackContract.ts';
import {
  clientAddressKey, createFeedbackHandler, digestIp, feedbackSubmitFailure, forwardedClientEntry,
} from '../supabase/functions/_shared/feedbackSubmit.ts';
import { feedbackOwnerFailure, handleFeedbackOwner } from '../supabase/functions/_shared/feedbackOwner.ts';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import {
  buildFeedbackSubmission, feedbackMessageDraftVi, newFeedbackRequestId, ownerFeedbackDeleteBody, ownerFeedbackGetBody, ownerFeedbackListBody,
  ownerFeedbackUpdateBody, readOwnerFeedbackDeleted, readOwnerFeedbackError, readOwnerFeedbackItem, submitFeedback,
} from '../src/backend/feedbackClient.ts';

const APP = 'https://motchutyoga.magicpendigital.com';
const LEARNER = '11111111-1111-4111-8111-111111111111';
const OWNER = '22222222-2222-4222-8222-222222222222';
const REQ = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const FID = 'f0000000-0000-4000-8000-000000000001';
const receipt = { id: FID, created_at: '2026-12-08T03:00:00+00:00', duplicate: false, contact_stored: false, context_stored: false };
const item = { id: FID, kind: 'bug', body: 'Video dừng', status: 'new', owner_note: null, revision: 1, created_at: '2026-12-08T03:00:00+00:00',
  updated_at: '2026-12-08T03:00:00+00:00', from_account: true, contact_email: null, screen_hint: 'practice.player', app_version: '1.0.0', locale: 'vi-VN' };
const page = { items: [item], total: 1, page: 1, page_size: 25, status_counts: { new: 1, triaged: 0, done: 0 }, purged: 0 };
const submission = { requestId: REQ, kind: 'idea', body: 'Thêm bài ngắn 5 phút', includeContext: false, allowContact: false };

// users: token -> account id, or a full user object; an unknown token gets the auth server's 403 refusal (AuthApiError).
function harness({ rpc, users = { 'token.learner': LEARNER }, getUser } = {}) {
  const calls = [];
  const tokens = [];
  const handler = createFeedbackHandler({
    server: () => ({
      rpc: async (name, args) => { calls.push({ name, args }); return rpc ? rpc(name, args) : { data: receipt, error: null }; },
      auth: { getUser: async token => {
        tokens.push(token);
        if (getUser) return getUser(token);
        const user = users[token];
        if (!user) return { data: { user: null }, error: { name: 'AuthApiError', status: 403, message: 'invalid JWT' } };
        return { data: { user: typeof user === 'string' ? { id: user } : user }, error: null };
      } },
    }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const run = async ({ body = submission, origin = APP, method = 'POST', type = 'application/json', raw, authorization, ip = '203.0.113.5' } = {}) => {
    const headers = { ...(origin ? { origin } : {}), ...(type ? { 'content-type': type } : {}), ...(authorization !== undefined ? { authorization } : {}),
      ...(ip ? { 'x-forwarded-for': `${ip}, 10.0.0.1` } : {}) };
    const init = { method, headers };
    if (method === 'POST') init.body = raw ?? JSON.stringify(body);
    const response = await handler(new Request('https://edge.invalid/functions/v1/mcy-feedback', init));
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  return { calls, tokens, run };
}

test('contract: the cleaning matches the database rules and counts code points', () => {
  assert.equal(cleanFeedbackText('  \u0007Lỗi‮ ở\tmàn\r\nHôm nay​﻿ \n\n '), 'Lỗi ở màn\nHôm nay');
  assert.equal(cleanFeedbackText('Lè'), 'Lè', 'NFC');
  assert.equal(cleanFeedbackText('a\u0000b\u0085c'), 'abc');
  // Invisible format characters added after review (L4): soft hyphen, Arabic letter mark, line/paragraph separators, word joiner and
  // invisible operators.
  assert.equal(cleanFeedbackText('a\u00adb\u061cc\u2028d\u2029e\u2060f\u2061g\u2064h'), 'abcdefgh');
  assert.equal(cleanFeedbackText('\u2065\u206a'), '\u2065\u206a', 'the neighbours of the ranges stay');
  // Lone surrogates (L3) become U+FFFD; a valid pair stays; the result encodes as UTF-8 without loss.
  assert.equal(cleanFeedbackText('a\ud83d'), 'a\ufffd');
  assert.equal(cleanFeedbackText('\ude42b'), '\ufffdb');
  assert.equal(cleanFeedbackText('x\ude42\ud83d y'), 'x\ufffd\ufffd y');
  assert.equal(cleanFeedbackText('🙂\ud83d🙂'), '🙂\ufffd🙂');
  assert.equal(cleanFeedbackText('Lỗi 🙂'), 'Lỗi 🙂');
  const lone = cleanFeedbackText('\ud800􏰀');
  assert.equal(Buffer.from(lone, 'utf8').toString('utf8'), lone);
  assert.equal(countFeedbackChars('🙂'.repeat(3)), 3);
  assert.equal(FEEDBACK_COPY_DRAFT_VI.feedback_rate_limited, 'Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau.');
  for (const code of FEEDBACK_SUBMIT_ERRORS) assert.equal(typeof FEEDBACK_COPY_DRAFT_VI[code], 'string', code);
});

test('parity: the Edge and the database strip the same characters (all three SQL classes equal FEEDBACK_STRIPPED_RANGES)', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261208172917_user_feedback.sql', import.meta.url), 'utf8');
  const classes = [...sql.matchAll(/'(\[\\x01[^']*\])'/g)].map(m => m[1]);
  assert.equal(classes.length, 3, 'mcy_feedback_clean, the body check and the owner_note check');
  const expected = FEEDBACK_STRIPPED_RANGES.map(([from, to], i) => [i === 0 && from === 0 ? 1 : from, to]);
  for (const cls of classes) {
    // Escapes only: a literal invisible character in the file could not be reviewed.
    assert.equal(cls.replace(/\\x[0-9A-Fa-f]{2}|\\u[0-9A-Fa-f]{4}|-/g, ''), '[]', cls);
    const ranges = [];
    let pendingRange = false;
    for (const [token, x, u] of cls.matchAll(/\\x([0-9A-Fa-f]{2})|\\u([0-9A-Fa-f]{4})|-/g)) {
      if (token === '-') { pendingRange = true; continue; }
      const code = parseInt(x ?? u, 16);
      if (pendingRange) { ranges[ranges.length - 1][1] = code; pendingRange = false; } else ranges.push([code, code]);
    }
    assert.deepEqual(ranges, expected, cls);
  }
});

test('guest: sends the cleaned body and a digest of the first forwarded address, never the address', async () => {
  const { calls, tokens, run } = harness();
  const answer = await run({ body: { ...submission, body: '  Thêm bài ngắn\t5 phút‮ ' } });
  assert.deepEqual([answer.status, answer.body], [201, { ok: true, receipt }]);
  assert.equal(answer.headers.get('access-control-allow-origin'), APP);
  assert.equal(answer.headers.get('cache-control'), 'no-store');
  assert.deepEqual(tokens, []);
  assert.equal(calls.length, 1);
  const { name, args } = calls[0];
  assert.equal(name, 'mcy_feedback_submit');
  assert.deepEqual(args, {
    p_actor: null, p_request_id: REQ, p_kind: 'idea', p_body: 'Thêm bài ngắn 5 phút', p_include_context: false, p_screen_hint: null,
    p_app_version: null, p_locale: null, p_allow_contact: false,
    p_ip_digest: createHash('sha256').update('mcy-feedback-ip:203.0.113.5').digest('hex'),
  });
  assert.equal(JSON.stringify(args).includes('203.0.113.5'), false);
  assert.equal(await digestIp('203.0.113.5'), args.p_ip_digest);
});

test('guest without a usable address: the shared unknown bucket (null digest)', async () => {
  for (const ip of [null, 'unknown', '999.1.1.1', 'not an ip', '1.2.3.4.5']) {
    const { calls, run } = harness();
    assert.equal((await run({ ip })).status, 201, String(ip));
    assert.equal(calls[0].args.p_ip_digest, null, String(ip));
  }
  const key = xff => clientAddressKey(new Headers(xff === null ? {} : { 'x-forwarded-for': xff }));
  assert.equal(key(' 198.51.100.4 '), '198.51.100.4');
  assert.equal(clientAddressKey(new Headers({ 'x-real-ip': '198.51.100.4' })), null, 'only X-Forwarded-For is read');
  for (const bad of [null, '', 'unknown', ':::', '1::2::3', '2001:db8::1%eth0', 'g::1', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7', '12345::1',
    '::ffff:999.1.1.1', '[2001:db8::1]', '2001:db8::1/64']) {
    assert.equal(key(bad), null, String(bad));
  }
});

test('IPv6 callers are limited by their /64 prefix; IPv4 is unchanged; the forwarded entry is chosen in one function', async () => {
  const key = xff => clientAddressKey(new Headers({ 'x-forwarded-for': xff }));
  // One subscriber's /64: every interface id, any spelling, lands in one bucket.
  const same = ['2001:DB8:1:2::1, 10.0.0.1', '2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:0db8:0001:0002:0:0:0:ffff', '2001:db8:1:2::'];
  for (const xff of same) assert.equal(key(xff), '2001:db8:1:2::/64', xff);
  assert.equal(key('2001:db8:1:3::1'), '2001:db8:1:3::/64', 'the next /64 is another bucket');
  assert.equal(key('::1'), '0:0:0:0::/64');
  assert.equal(key('fe80::1:2:3:4'), 'fe80:0:0:0::/64');
  assert.equal(key('64:ff9b::192.0.2.33'), '64:ff9b:0:0::/64', 'a trailing dotted IPv4 is part of the interface id');
  assert.equal(key('::ffff:198.51.100.4'), '198.51.100.4', 'an IPv4-mapped address is the IPv4 caller');
  assert.equal(key('198.51.100.4'), '198.51.100.4');
  assert.equal(key('198.51.100.5'), '198.51.100.5', 'IPv4 is not grouped');
  // The handler digests the key, so two addresses of one /64 send the same digest and another /64 a different one.
  const digests = [];
  for (const ip of ['2001:db8:1:2::1', '2001:db8:1:2::ffff', '2001:db8:1:3::1']) {
    const { calls, run } = harness();
    assert.equal((await run({ ip })).status, 201);
    digests.push(calls[0].args.p_ip_digest);
    assert.equal(JSON.stringify(calls[0].args).includes('2001:db8'), false, 'no address in the call');
  }
  assert.equal(digests[0], digests[1]);
  assert.notEqual(digests[0], digests[2]);
  assert.equal(digests[0], await digestIp('2001:db8:1:2::/64'));
  // Today the first entry; E5 decides whether the platform-added entry must be read instead (plan section 11).
  assert.equal(forwardedClientEntry(' 203.0.113.9 , 198.51.100.1'), '203.0.113.9');
  assert.equal(forwardedClientEntry(''), '');
});

test('signed in: the actor comes from the verified token; context and contact are passed only as the switches say', async () => {
  const { calls, tokens, run } = harness({ rpc: () => ({ data: { ...receipt, contact_stored: true, context_stored: true }, error: null }) });
  const body = { ...submission, includeContext: true, context: { screen: 'today', appVersion: '1.0.0+42', locale: 'vi-VN' }, allowContact: true };
  const answer = await run({ body, authorization: 'Bearer token.learner' });
  assert.equal(answer.status, 201);
  assert.deepEqual(tokens, ['token.learner']);
  const args = calls[0].args;
  assert.deepEqual([args.p_actor, args.p_screen_hint, args.p_app_version, args.p_locale, args.p_allow_contact, args.p_ip_digest],
    [LEARNER, 'today', '1.0.0+42', 'vi-VN', true, null], 'accounts are limited per account; no address digest');
  // The body cannot name the account or the email.
  for (const extra of [{ userId: OWNER }, { email: 'x@example.test' }, { actor: OWNER }]) {
    assert.deepEqual((await run({ body: { ...body, ...extra }, authorization: 'Bearer token.learner' })).body, { error: 'invalid_request' });
  }
});

test('an invalid, expired or malformed token is refused, never treated as a guest', async () => {
  for (const authorization of ['Bearer token.expired', 'Bearer ', 'Basic abc', 'token.learner', '']) {
    const { calls, run } = harness();
    const answer = await run({ authorization });
    assert.deepEqual([answer.status, answer.body], [401, { error: 'authentication_invalid' }], JSON.stringify(authorization));
    assert.equal(calls.length, 0);
  }
  const { calls, run } = harness({ users: { 'token.odd': 'not-a-uuid' } });
  assert.equal((await run({ authorization: 'Bearer token.odd' })).status, 401);
  assert.equal(calls.length, 0);
  // Expired or refused by the auth server: any 4xx answer is 401.
  for (const status of [400, 401, 403, 404, 422]) {
    const refusedToken = harness({ getUser: () => ({ data: { user: null }, error: { name: 'AuthApiError', status, message: 'bad_jwt' } }) });
    assert.deepEqual((await refusedToken.run({ authorization: 'Bearer token.learner' })).body, { error: 'authentication_invalid' }, String(status));
  }
});

test('the auth server cannot be asked (network, 5xx, retryable fetch error, thrown): 503 retryable, never 401 and never a guest', async () => {
  const failures = [
    () => { throw new TypeError('fetch failed'); },
    () => Promise.reject(new Error('connection reset')),
    () => ({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' } }),
    () => ({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 502, message: 'bad gateway' } }),
    () => ({ data: { user: null }, error: { name: 'AuthApiError', status: 500, message: 'internal' } }),
    () => ({ data: { user: null }, error: { name: 'AuthUnknownError', message: 'unexpected answer' } }),
  ];
  for (const getUser of failures) {
    const { calls, run } = harness({ getUser });
    const answer = await run({ authorization: 'Bearer token.learner' });
    assert.deepEqual([answer.status, answer.body], [503, { error: 'unavailable' }], getUser.toString());
    assert.equal(calls.length, 0);
  }
  const sent = [];
  const retried = await submitFeedback({ endpoint: 'e', accessToken: 'tok', submission,
    fetcher: async () => { sent.push(1); return { status: 503, json: async () => ({ error: 'unavailable' }) }; } });
  assert.deepEqual(retried, { ok: false, error: 'unavailable', retryable: true }, 'the client offers a retry');
});

test('anonymous Supabase user: limited as a guest (address digest), keeps its user id, cannot leave a contact email', async () => {
  const ANON = '33333333-3333-4333-8333-333333333333';
  const { calls, run } = harness({ users: { 'token.anon': { id: ANON, is_anonymous: true } } });
  const answer = await run({ authorization: 'Bearer token.anon', ip: '2001:db8:9:9::5' });
  assert.equal(answer.status, 201);
  assert.deepEqual([calls[0].args.p_actor, calls[0].args.p_allow_contact, calls[0].args.p_ip_digest],
    [ANON, false, await digestIp('2001:db8:9:9::/64')]);
  const contact = await run({ authorization: 'Bearer token.anon', body: { ...submission, allowContact: true } });
  assert.deepEqual([contact.status, contact.body], [400, { error: 'contact_requires_account' }]);
  assert.equal(calls.length, 1, 'refused before the database');
  // A real account with is_anonymous false is an account: no digest.
  const real = harness({ users: { 'token.real': { id: LEARNER, is_anonymous: false } } });
  await real.run({ authorization: 'Bearer token.real' });
  assert.equal(real.calls[0].args.p_ip_digest, null);
});

test('strict shape: unknown fields, wrong types, context without its switch, guest contact', async () => {
  const { calls, run } = harness();
  const cases = [
    [{ ...submission, extra: 1 }, 'invalid_request'],
    [{ ...submission, kind: 'praise' }, 'invalid_request'],
    [{ ...submission, requestId: 'abc' }, 'invalid_request'],
    [{ ...submission, includeContext: 'yes' }, 'invalid_request'],
    [{ ...submission, allowContact: undefined }, 'invalid_request'],
    [{ ...submission, context: { screen: 'today' } }, 'invalid_request'],
    [{ ...submission, includeContext: true, context: { screen: 'today', ip: '1.2.3.4' } }, 'invalid_request'],
    [{ ...submission, includeContext: true, context: { screen: 'Màn hình' } }, 'invalid_request'],
    [{ ...submission, includeContext: true, context: ['today'] }, 'invalid_request'],
    [[submission], 'invalid_request'],
    [{ ...submission, body: 42 }, 'feedback_body_empty'],
    [{ ...submission, body: ' ​\t\n ' }, 'feedback_body_empty'],
    [{ ...submission, body: 'ệ'.repeat(1001) }, 'feedback_body_too_long'],
  ];
  for (const [body, error] of cases) assert.deepEqual((await run({ body })).body, { error }, JSON.stringify(body).slice(0, 80));
  assert.deepEqual((await run({ body: { ...submission, allowContact: true } })).body, { error: 'contact_requires_account' });
  assert.equal(calls.length, 0);
  assert.equal((await run({ body: { ...submission, body: 'ệ'.repeat(1000) } })).status, 201, '1000 characters pass');
  assert.equal((await run({ body: { ...submission, body: `${'🙂'.repeat(1000)}\u0001` } })).status, 201, '1000 code points after cleaning');
});

test('transport: origin, method, content type, oversize and broken JSON', async () => {
  const { calls, run } = harness();
  assert.deepEqual((await run({ origin: 'https://evil.example' })).body, { error: 'origin_not_allowed' });
  assert.equal((await run({ origin: 'https://evil.example' })).headers.get('access-control-allow-origin'), null);
  assert.equal((await run({ origin: null })).status, 403);
  const preflight = await run({ method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
  assert.equal((await run({ method: 'GET' })).status, 405);
  assert.equal((await run({ type: 'text/plain' })).status, 415);
  const big = await run({ raw: JSON.stringify({ ...submission, body: 'x'.repeat(FEEDBACK_LIMITS.submitMaxBytes) }) });
  assert.deepEqual([big.status, big.body], [413, { error: 'request_too_large' }]);
  assert.deepEqual((await run({ raw: '{"requestId":' })).body, { error: 'invalid_request' });
  assert.equal(calls.length, 0);
  // The largest valid body as the client writes it (JSON.stringify, 1000 four-byte characters and every context field) still fits.
  assert.ok(Buffer.byteLength(JSON.stringify({ ...submission, body: '🙂'.repeat(1000), includeContext: true,
    context: { screen: 's'.repeat(64), appVersion: 'v'.repeat(32), locale: 'vi-VN' } })) < FEEDBACK_LIMITS.submitMaxBytes);
});

test('database answers map to stable codes and never echo the database', async () => {
  const map = [
    [{ code: 'PT429', message: 'feedback_rate_limited' }, 429, 'feedback_rate_limited'],
    [{ code: 'PT429', message: 'feedback_guest_daily_cap' }, 429, 'feedback_rate_limited'],
    [{ code: 'PT429', message: 'feedback_account_daily_cap' }, 429, 'feedback_rate_limited'],
    [{ code: 'PT409', message: 'feedback_request_conflict' }, 409, 'feedback_request_conflict'],
    [{ code: '42501', message: 'account_blocked' }, 403, 'account_blocked'],
    [{ code: '42501', message: 'actor_required' }, 401, 'authentication_invalid'],
    [{ code: '22023', message: 'feedback_body_too_long' }, 400, 'feedback_body_too_long'],
    [{ code: '22023', message: 'something internal' }, 400, 'invalid_request'],
    [{ code: 'XX000', message: 'relation private.mcy_feedback does not exist' }, 503, 'unavailable'],
  ];
  for (const [error, status, code] of map) {
    assert.deepEqual(feedbackSubmitFailure(error), { status, error: code });
    const { run } = harness({ rpc: () => ({ data: null, error }) });
    const answer = await run();
    assert.deepEqual([answer.status, answer.body], [status, { error: code }]);
  }
  const odd = harness({ rpc: () => ({ data: { ...receipt, user_id: LEARNER, id: 'nope' }, error: null }) });
  assert.deepEqual((await odd.run()).body, { error: 'unavailable' });
  const thrown = harness({ rpc: () => { throw new Error('connection reset'); } });
  assert.deepEqual((await thrown.run()).body, { error: 'unavailable' });
  const repeat = harness({ rpc: () => ({ data: { ...receipt, duplicate: true }, error: null }) });
  const again = await repeat.run();
  assert.deepEqual([again.status, again.body.receipt.duplicate], [200, true]);
  // A receipt with extra database keys is narrowed to the contract.
  const extra = harness({ rpc: () => ({ data: { ...receipt, user_id: LEARNER }, error: null }) });
  assert.deepEqual((await extra.run()).body, { ok: true, receipt });
});

test('config: mcy-feedback is declared without gateway JWT, and the handler file exists', async () => {
  const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');
  assert.match(config, /^\[functions\.mcy-feedback\]\s*\nverify_jwt = false$/m);
  const entry = await readFile(new URL('../supabase/functions/mcy-feedback/index.ts', import.meta.url), 'utf8');
  assert.match(entry, /createFeedbackHandler/);
  assert.doesNotMatch(entry, /sb_secret_|eyJ[A-Za-z0-9_-]{10,}/, 'no key in code');
});

function ownerServer(rpc) {
  const calls = [];
  return { calls, server: { rpc: async (name, args) => { calls.push({ name, args }); return rpc(name, args); } } };
}

test('owner actions: list, get, update, delete call the Owner RPCs with the token actor and narrow the answers', async () => {
  const { calls, server } = ownerServer(name => ({
    data: name === 'mcy_owner_feedback_list' ? { ...page, extra: true } : name === 'mcy_owner_feedback_delete' ? { id: FID, deleted: true } : { ...item, user_id: LEARNER },
    error: null,
  }));
  const listed = await handleFeedbackOwner({ action: 'owner_feedback_list', kind: 'bug', status: 'new', page: 2 }, OWNER, server);
  assert.deepEqual(listed, { status: 200, body: page });
  assert.deepEqual(calls[0], { name: 'mcy_owner_feedback_list', args: { p_actor: OWNER, p_kind: 'bug', p_status: 'new', p_page: 2 } });
  assert.deepEqual((await handleFeedbackOwner({ action: 'owner_feedback_list' }, OWNER, server)).status, 200);
  assert.deepEqual(calls[1].args, { p_actor: OWNER, p_kind: null, p_status: null, p_page: 1 });
  const got = await handleFeedbackOwner({ action: 'owner_feedback_get', feedbackId: FID }, OWNER, server);
  assert.deepEqual(got, { status: 200, body: { item } }, 'no user id leaves');
  const saved = await handleFeedbackOwner({ action: 'owner_feedback_update', feedbackId: FID, status: 'triaged', ownerNote: 'Đã xem', expectedRevision: 1 }, OWNER, server);
  assert.equal(saved.status, 200);
  assert.deepEqual(calls[3].args, { p_actor: OWNER, p_feedback_id: FID, p_status: 'triaged', p_owner_note: 'Đã xem', p_expected_revision: 1 });
  assert.deepEqual(await handleFeedbackOwner({ action: 'owner_feedback_delete', feedbackId: FID, expectedRevision: 2 }, OWNER, server),
    { status: 200, body: { id: FID, deleted: true } });
  assert.equal(await handleFeedbackOwner({ action: 'read_ai' }, OWNER, server), null, 'other actions pass through');
});

test('owner actions: bad input is refused before any call; database errors map to stable codes', async () => {
  const { calls, server } = ownerServer(() => ({ data: null, error: null }));
  const bad = [
    [{ action: 'owner_feedback_list', kind: 'praise' }, 'invalid_filter'],
    [{ action: 'owner_feedback_list', page: 0 }, 'invalid_filter'],
    [{ action: 'owner_feedback_list', page: 1.5 }, 'invalid_filter'],
    [{ action: 'owner_feedback_list', actor: OWNER }, 'invalid_request'],
    [{ action: 'owner_feedback_get', feedbackId: 'x' }, 'invalid_request'],
    [{ action: 'owner_feedback_update', feedbackId: FID, status: 'closed', expectedRevision: 1 }, 'invalid_feedback_update'],
    [{ action: 'owner_feedback_update', feedbackId: FID, status: 'done', ownerNote: 5, expectedRevision: 1 }, 'invalid_feedback_update'],
    [{ action: 'owner_feedback_update', feedbackId: FID, status: 'done' }, 'invalid_request'],
    [{ action: 'owner_feedback_delete', feedbackId: FID, expectedRevision: 0 }, 'invalid_request'],
  ];
  for (const [payload, error] of bad) assert.deepEqual((await handleFeedbackOwner(payload, OWNER, server)).body, { error }, JSON.stringify(payload));
  assert.equal(calls.length, 0);
  const map = [
    [{ code: '42501', message: 'owner_required' }, 403, 'owner_access_required'],
    [{ code: '42501', message: 'account_blocked' }, 403, 'owner_access_required'],
    [{ code: 'PT409', message: 'feedback_changed' }, 409, 'feedback_changed'],
    [{ code: '22023', message: 'feedback_not_found' }, 404, 'feedback_not_found'],
    [{ code: '22023', message: 'owner_note_too_long' }, 400, 'owner_note_too_long'],
    [{ code: '22023', message: 'other' }, 400, 'invalid_request'],
    [{ code: '57014', message: 'canceling statement' }, 503, 'feedback_unavailable'],
  ];
  for (const [error, status, code] of map) {
    assert.deepEqual(feedbackOwnerFailure(error), { status, body: { error: code } });
    const failing = ownerServer(() => ({ data: null, error })).server;
    assert.deepEqual(await handleFeedbackOwner({ action: 'owner_feedback_get', feedbackId: FID }, OWNER, failing), { status, body: { error: code } });
  }
  const odd = ownerServer(() => ({ data: { ...page, page_size: 50 }, error: null })).server;
  assert.equal((await handleFeedbackOwner({ action: 'owner_feedback_list' }, OWNER, odd)).status, 503);
});

test('owner-control-plane dispatches the feedback actions with the verified token actor; teachers and reviewers get 403', async () => {
  const seen = [];
  const handler = createOwnerControlPlaneHandler({
    env: name => (name === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined),
    clients: () => ({
      user: { auth: { getUser: async token => ({ data: { user: { id: token === 'owner' ? OWNER : LEARNER, email_confirmed_at: '2026-12-01T00:00:00Z' } }, error: null }) } },
      server: { rpc: async (name, args) => { seen.push({ name, args }); return args.p_actor === OWNER ? { data: page, error: null } : { data: null, error: { code: '42501', message: 'owner_required' } }; } },
    }),
    readModels: async () => [],
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const call = async token => {
    const response = await handler(new Request('https://edge.invalid/functions/v1/owner-control-plane', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(ownerFeedbackListBody({ kind: 'idea' })),
    }));
    return { status: response.status, body: await response.json() };
  };
  assert.deepEqual(await call('owner'), { status: 200, body: page });
  assert.deepEqual(await call('teacher-or-reviewer'), { status: 403, body: { error: 'owner_access_required' } });
  assert.deepEqual(seen.map(s => [s.name, s.args.p_actor]), [['mcy_owner_feedback_list', OWNER], ['mcy_owner_feedback_list', LEARNER]]);
});

test('client: builds a clean submission, refuses guest contact, keeps only valid context fields', () => {
  const id = newFeedbackRequestId();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const built = buildFeedbackSubmission({ requestId: id, kind: 'bug', body: ' Lỗi‮ ', includeContext: true,
    context: { screen: 'today', appVersion: '<bad>', locale: 'vi-VN' }, allowContact: true, signedIn: true });
  assert.deepEqual(built, { ok: true, submission: { requestId: id, kind: 'bug', body: 'Lỗi', includeContext: true, allowContact: true,
    context: { screen: 'today', locale: 'vi-VN' } } });
  const off = buildFeedbackSubmission({ requestId: id, kind: 'idea', body: 'x', includeContext: false, context: { screen: 'today' }, allowContact: false, signedIn: false });
  assert.equal(off.ok && 'context' in off.submission, false, 'switch off: no context sent');
  assert.deepEqual(buildFeedbackSubmission({ requestId: id, kind: 'idea', body: 'x', includeContext: false, allowContact: true, signedIn: false }),
    { ok: false, error: 'contact_requires_account' });
  assert.deepEqual(buildFeedbackSubmission({ requestId: id, kind: 'idea', body: '​', includeContext: false, allowContact: false, signedIn: false }),
    { ok: false, error: 'feedback_body_empty' });
  assert.deepEqual(buildFeedbackSubmission({ requestId: id, kind: 'idea', body: 'a'.repeat(1001), includeContext: false, allowContact: false, signedIn: false }),
    { ok: false, error: 'feedback_body_too_long' });
  assert.deepEqual(buildFeedbackSubmission({ requestId: 'x', kind: 'idea', body: 'a', includeContext: false, allowContact: false, signedIn: false }),
    { ok: false, error: 'invalid_request' });
});

test('client: submit sends the token only when signed in, validates the answer, never throws', async () => {
  const sent = [];
  const fetcher = answer => async (url, init) => { sent.push({ url, init }); if (answer instanceof Error) throw answer; return { status: answer.status, json: async () => answer.body }; };
  const ok = await submitFeedback({ endpoint: 'https://edge.invalid/functions/v1/mcy-feedback', accessToken: 'tok', fetcher: fetcher({ status: 201, body: { ok: true, receipt } }), submission });
  assert.deepEqual(ok, { ok: true, receipt });
  assert.equal(sent[0].init.headers.Authorization, 'Bearer tok');
  assert.equal(sent[0].init.credentials, 'omit');
  assert.ok(sent[0].init.signal);
  assert.deepEqual(JSON.parse(sent[0].init.body), submission);
  await submitFeedback({ endpoint: 'https://edge.invalid/x', accessToken: null, fetcher: fetcher({ status: 201, body: { ok: true, receipt } }), submission });
  assert.equal('Authorization' in sent[1].init.headers, false, 'guest: no Authorization header');
  const limited = await submitFeedback({ endpoint: 'e', accessToken: null, fetcher: fetcher({ status: 429, body: { error: 'feedback_rate_limited' } }), submission });
  assert.deepEqual(limited, { ok: false, error: 'feedback_rate_limited', retryable: false });
  assert.equal(feedbackMessageDraftVi(limited), 'Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau.');
  assert.deepEqual(await submitFeedback({ endpoint: 'e', accessToken: null, fetcher: fetcher({ status: 500, body: { error: 'relation does not exist' } }), submission }),
    { ok: false, error: 'unavailable', retryable: true });
  assert.deepEqual(await submitFeedback({ endpoint: 'e', accessToken: null, fetcher: fetcher({ status: 201, body: { ok: true, receipt: { id: 'x' } } }), submission }),
    { ok: false, error: 'unavailable', retryable: true });
  assert.deepEqual(await submitFeedback({ endpoint: 'e', accessToken: null, fetcher: fetcher(new TypeError('offline')), submission }),
    { ok: false, error: 'network', retryable: true });
  assert.deepEqual(await submitFeedback({ endpoint: null, accessToken: null, fetcher: null, submission }), { ok: false, error: 'unavailable', retryable: false });
  // A request that never answers is cut by the timeout.
  const hanging = async (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  // Node 22 unrefs the AbortSignal.timeout timer, so a request that never answers would let the test process exit with
  // this promise still pending (cancelledByParent). Keep the loop alive until the timeout has fired; the assertion is unchanged.
  const keepAlive = setTimeout(() => undefined, 5000);
  try {
    assert.deepEqual(await submitFeedback({ endpoint: 'e', accessToken: null, fetcher: hanging, submission, timeoutMs: 20 }), { ok: false, error: 'network', retryable: true });
  } finally {
    clearTimeout(keepAlive);
  }
  assert.equal(feedbackMessageDraftVi({ ok: true, receipt: { ...receipt, duplicate: true } }), FEEDBACK_COPY_DRAFT_VI.duplicate);
});

test('client: Owner bodies and readers', () => {
  assert.deepEqual(ownerFeedbackListBody(), { action: 'owner_feedback_list', page: 1 });
  assert.deepEqual(ownerFeedbackListBody({ kind: 'bug', status: 'done', page: 3 }), { action: 'owner_feedback_list', page: 3, kind: 'bug', status: 'done' });
  assert.deepEqual(ownerFeedbackGetBody(FID), { action: 'owner_feedback_get', feedbackId: FID });
  assert.deepEqual(ownerFeedbackUpdateBody(FID, 'done', null, 2), { action: 'owner_feedback_update', feedbackId: FID, status: 'done', ownerNote: null, expectedRevision: 2 });
  assert.deepEqual(ownerFeedbackDeleteBody(FID, 2), { action: 'owner_feedback_delete', feedbackId: FID, expectedRevision: 2 });
  assert.deepEqual(readFeedbackPage(page), page);
  assert.equal(readFeedbackPage({ ...page, items: [{ ...item, kind: 'praise' }] }), null);
  assert.deepEqual(readOwnerFeedbackItem({ item }), item);
  assert.equal(readOwnerFeedbackItem({ item: { ...item, revision: 0 } }), null);
  assert.equal(readOwnerFeedbackDeleted({ id: FID, deleted: true }), FID);
  assert.equal(readOwnerFeedbackDeleted({ id: FID, deleted: false }), null);
  assert.equal(readOwnerFeedbackError({ error: 'feedback_changed' }), 'feedback_changed');
  assert.equal(readOwnerFeedbackError({ error: 'syntax error at or near' }), 'feedback_unavailable');
});

test('client source keeps the iOS 15 rules (ids and timeouts through src/compat)', async () => {
  for (const file of ['../src/backend/feedbackClient.ts', '../supabase/functions/_shared/feedbackContract.ts']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /randomUUID|AbortSignal\.timeout|structuredClone|\.at\(|findLast|toSorted|\(\?<[=!]/, file);
  }
});
