import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  isMeasureEvent, MEASURE_EVENT_ATTRIBUTE, MEASURE_EVENT_NAMES, MEASURE_LESSON_SOURCES, MEASURE_LIMITS, MEASURE_PLATFORMS,
  MEASURE_SHARE_KINDS, parseMeasureRequest,
} from '../supabase/functions/_shared/measureContract.ts';
import { allowedMeasureOrigin, createMeasureHandler } from '../supabase/functions/_shared/measureSubmit.ts';
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from '../supabase/functions/_shared/boundedRequest.ts';

// P1-1 anonymous consented measurement (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md): the public Edge path with a fake rpc.
// Fixtures, not staging evidence. The migration side is tests/measure-rehearsal.cjs.
const APP = 'https://motchutyoga.magicpendigital.com';
const INSTALL = '3f2b8c1e-5a4d-4e7f-9b10-6c2d8e4a1f07';
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = (events, extra = {}) => ({ v: 1, action: 'events', install_id: INSTALL, consent_version: 'measurement-review-0.1', platform: 'android', app_version: '1.0.8', events, ...extra });
const ok = { data: { collecting: true, accepted: 2, duplicates: 0 }, error: null };

function harness(rpcResult) {
  const calls = [];
  const handler = createMeasureHandler({
    server: () => ({ rpc: async (name, args) => { calls.push({ name, args }); if (rpcResult instanceof Error) throw rpcResult; return rpcResult ?? ok; } }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const readHeaders = [];
  const run = async ({ body = base([{ id: uuid(1), name: 'app_open' }, { id: uuid(2), name: 'lesson_start', source: 'chut' }]), origin = APP, method = 'POST', type = 'application/json', raw, extraHeaders = {} } = {}) => {
    const headers = { ...(origin ? { origin } : {}), ...(type ? { 'content-type': type } : {}), ...extraHeaders };
    const init = { method, headers };
    if (method === 'POST') init.body = raw ?? JSON.stringify(body);
    const request = new Request('https://edge.invalid/functions/v1/mcy-measure', init);
    const real = request.headers;
    Object.defineProperty(request, 'headers', { value: new Proxy(real, { get: (target, prop) => {
      const value = Reflect.get(target, prop, target);
      if (prop === 'get') return key => { readHeaders.push(String(key).toLowerCase()); return target.get(key); };
      return typeof value === 'function' ? value.bind(target) : value;
    } }) });
    const response = await handler(request);
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  return { calls, run, readHeaders };
}

test('config: mcy-measure is public (no gateway JWT) and is listed beside the other two public functions', async () => {
  const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');
  assert.match(config, /^\[functions\.mcy-measure\]\s*\nverify_jwt = false$/m);
});

test('origins: the same app origins as invite-open, nothing else', () => {
  for (const origin of [APP, 'https://mcy-git-main-magicpens-projects.vercel.app', 'https://localhost', 'capacitor://localhost', 'http://localhost:5174']) assert.equal(allowedMeasureOrigin(origin), true, origin);
  for (const origin of [null, '', 'null', 'https://evil.test', 'http://motchutyoga.magicpendigital.com', 'https://motchutyoga.magicpendigital.com.evil.test']) assert.equal(allowedMeasureOrigin(origin), false, String(origin));
});

test('contract: the closed event list, the one attribute per event and the allowed values', () => {
  assert.deepEqual([...MEASURE_EVENT_NAMES], ['app_open', 'lesson_start', 'lesson_complete', 'programme_day_done', 'checkin_open', 'checkin_save', 'share_tap']);
  assert.deepEqual(MEASURE_EVENT_ATTRIBUTE, { app_open: null, lesson_start: 'source', lesson_complete: 'source', programme_day_done: 'day', checkin_open: null, checkin_save: null, share_tap: 'kind' });
  assert.deepEqual([...MEASURE_PLATFORMS], ['web', 'android', 'ios']);
  assert.deepEqual([...MEASURE_LESSON_SOURCES], ['today', 'explore', 'chut', 'course', 'programme', 'invite_link']);
  assert.deepEqual([...MEASURE_SHARE_KINDS], ['card', 'invite']);
  for (const [name, attribute] of Object.entries(MEASURE_EVENT_ATTRIBUTE)) {
    const value = { source: 'today', day: 3, kind: 'card' }[attribute];
    const event = attribute ? { id: uuid(1), name, [attribute]: value } : { id: uuid(1), name };
    assert.equal(isMeasureEvent(event), true, name);
    assert.equal(isMeasureEvent({ ...event, extra: 1 }), false, `${name} + extra key`);
    if (attribute) assert.equal(isMeasureEvent({ id: uuid(1), name }), false, `${name} without ${attribute}`);
    else for (const key of ['source', 'day', 'kind']) assert.equal(isMeasureEvent({ ...event, [key]: key === 'day' ? 1 : 'today' }), false, `${name} + ${key}`);
  }
});

test('shape: every attribute outside the list is refused, whole request, before the database', async () => {
  const good = [{ id: uuid(1), name: 'app_open' }];
  const cases = [
    base([{ id: uuid(1), name: 'screen_view' }]),
    base([{ id: uuid(1), name: 'lesson_start', source: 'chut', lesson_id: 'back-1' }]),
    base([{ id: uuid(1), name: 'lesson_start', source: 'back-pain' }]),
    base([{ id: uuid(1), name: 'lesson_start' }]),
    base([{ id: uuid(1), name: 'lesson_complete', source: 'x'.repeat(40) }]),
    base([{ id: uuid(1), name: 'programme_day_done', day: 0 }]), base([{ id: uuid(1), name: 'programme_day_done', day: 8 }]),
    base([{ id: uuid(1), name: 'programme_day_done', day: 2.5 }]), base([{ id: uuid(1), name: 'programme_day_done', day: '2' }]),
    base([{ id: uuid(1), name: 'share_tap', kind: 'zalo' }]),
    base([{ id: uuid(1), name: 'checkin_save', region: 'neck-shoulders' }]), base([{ id: uuid(1), name: 'checkin_save', rating: 'better' }]),
    base([{ id: uuid(1), name: 'app_open', ts: '2026-12-18T01:02:03Z' }]),
    base([{ id: 'not-a-uuid', name: 'app_open' }]), base([{ name: 'app_open' }]),
    base([{ id: uuid(1), name: 'app_open' }, { id: uuid(1), name: 'checkin_open' }]),
    base([]), base(Array.from({ length: MEASURE_LIMITS.maxEventsPerRequest + 1 }, (_, i) => ({ id: uuid(100 + i), name: 'app_open' }))),
    base(good, { user_id: 'u' }), base(good, { email: 'a@example.test' }), base(good, { ip: '203.0.113.9' }), base(good, { locale: 'vi' }),
    base(good, { platform: 'windows' }), base(good, { app_version: '1.0' }), base(good, { app_version: '1.0.8-beta' }), base(good, { app_version: 'x'.repeat(30) }),
    base(good, { install_id: 'abc' }), base(good, { install_id: INSTALL.toUpperCase() }), base(good, { consent_version: 'Ok' }), base(good, { consent_version: 'a b c' }),
    { ...base(good), v: 2 }, { ...base(good), action: 'delete' },
    { v: 1, action: 'forget', install_id: INSTALL, consent_version: 'measurement-review-0.1' }, { v: 1, action: 'forget' },
    { v: 1, action: 'events', install_id: INSTALL }, [], null, 'x', 7,
  ];
  for (const body of cases) {
    const h = harness();
    const r = await h.run({ body });
    assert.deepEqual([r.status, r.body], [400, { error: 'invalid_request' }], JSON.stringify(body).slice(0, 160));
    assert.equal(h.calls.length, 0, JSON.stringify(body).slice(0, 160));
  }
  assert.equal(parseMeasureRequest(base(good)) !== null, true);
  // The largest valid request stays inside the body limit; a key missing the "events" array is not enough.
  const largest = base(Array.from({ length: MEASURE_LIMITS.maxEventsPerRequest }, (_, i) => ({ id: uuid(300 + i), name: 'lesson_complete', source: 'invite_link' })));
  assert.ok(Buffer.byteLength(JSON.stringify(largest)) < MEASURE_LIMITS.maxRequestBytes);
  assert.equal((await harness().run({ body: largest })).status, 200);
});

test('a valid request calls the service-only RPC once with exactly the closed fields and answers counts only', async () => {
  const h = harness({ data: { collecting: true, accepted: 1, duplicates: 1, internal: 'x' }, error: null });
  const r = await h.run();
  assert.deepEqual([r.status, r.body], [200, { ok: true, collecting: true, accepted: 1, duplicates: 1 }]);
  assert.deepEqual(h.calls, [{ name: 'mcy_measure_ingest', args: {
    p_install_id: INSTALL, p_consent_version: 'measurement-review-0.1', p_platform: 'android', p_app_version: '1.0.8',
    p_events: [{ id: uuid(1), name: 'app_open' }, { id: uuid(2), name: 'lesson_start', source: 'chut' }],
  } }]);
  assert.equal(r.headers.get('access-control-allow-origin'), APP);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('access-control-allow-headers'), 'content-type');
});

test('forget calls the forget RPC with the id only and always answers ok (it never says whether the install existed)', async () => {
  const h = harness({ data: { deleted_events: 0, deleted_install: false }, error: null });
  const r = await h.run({ body: { v: 1, action: 'forget', install_id: INSTALL } });
  assert.deepEqual([r.status, r.body], [200, { ok: true }]);
  assert.deepEqual(h.calls, [{ name: 'mcy_measure_forget', args: { p_install_id: INSTALL } }]);
  const down = await harness({ data: null, error: { code: 'XX000', message: 'boom' } }).run({ body: { v: 1, action: 'forget', install_id: INSTALL } });
  assert.deepEqual([down.status, down.body], [503, { error: 'unavailable' }]);
});

test('the server switch off is a 200 that tells the client to stop, with no counts', async () => {
  const r = await harness({ data: { collecting: false, reason: 'off' }, error: null }).run();
  assert.deepEqual([r.status, r.body], [200, { ok: true, collecting: false }]);
});

test('database errors map to stable codes and never echo details', async () => {
  const cases = [
    [{ code: '22023', message: 'invalid_measure_event' }, 400, 'invalid_request'],
    [{ code: 'PT409', message: 'consent_version_not_accepted' }, 409, 'consent_version_not_accepted'],
    [{ code: 'PT409', message: 'something_else' }, 503, 'unavailable'],
    [{ code: 'PT429', message: 'measure_install_daily_cap' }, 429, 'rate_limited'],
    [{ code: 'PT429', message: 'measure_daily_cap' }, 429, 'rate_limited'],
    [{ code: '42501', message: 'permission denied for table mcy_measure_events at 10.0.0.1' }, 503, 'unavailable'],
    [{ code: 'XX000', message: 'boom' }, 503, 'unavailable'],
  ];
  for (const [error, status, code] of cases) {
    const r = await harness({ data: null, error }).run();
    assert.deepEqual([r.status, r.body], [status, { error: code }], JSON.stringify(error));
  }
  assert.deepEqual((await harness(new Error('network')).run()).body, { error: 'unavailable' });
  assert.deepEqual((await harness({ data: 'oops', error: null }).run()).body, { error: 'unavailable' });
  assert.deepEqual((await harness({ data: null, error: null }).run()).body, { error: 'unavailable' });
});

test('everything else is refused before the database', async () => {
  const cases = [
    [{ origin: null }, 403], [{ origin: 'https://evil.test' }, 403], [{ method: 'GET' }, 405], [{ type: 'text/plain' }, 415], [{ type: null }, 415],
    [{ raw: '{"v":' }, 400], [{ raw: '' }, 400],
    [{ raw: JSON.stringify(base([{ id: uuid(1), name: 'app_open' }], { pad: 'x'.repeat(MEASURE_LIMITS.maxRequestBytes) })) }, 413],
  ];
  for (const [options, status] of cases) {
    const h = harness();
    const r = await h.run(options);
    assert.equal(r.status, status, JSON.stringify(options));
    assert.equal(h.calls.length, 0, JSON.stringify(options));
  }
  assert.equal((await harness().run({ origin: 'https://evil.test' })).headers.get('access-control-allow-origin'), null);
  const pre = await harness().run({ method: 'OPTIONS' });
  assert.deepEqual([pre.status, pre.headers.get('access-control-allow-methods'), pre.headers.get('access-control-allow-headers')], [204, 'POST, OPTIONS', 'content-type']);
  assert.equal((await harness().run({ method: 'OPTIONS', origin: 'https://evil.test' })).status, 403);
});

test('anonymity: the handler reads only Origin, Content-Type and the body length, never a token, cookie or address, and logs nothing', async () => {
  const logged = [];
  const originals = {};
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) { originals[level] = console[level]; console[level] = (...args) => logged.push([level, args]); }
  try {
    const h = harness();
    const identifying = { authorization: 'Bearer eyJ.fake.token', cookie: 'sb=abc', 'x-forwarded-for': '203.0.113.9', 'cf-connecting-ip': '203.0.113.9', 'user-agent': 'Mozilla/5.0 (fictional)', apikey: 'sb_publishable_fake' };
    const r = await h.run({ extraHeaders: identifying });
    assert.equal(r.status, 200);
    assert.deepEqual(h.calls.length, 1);
    assert.doesNotMatch(JSON.stringify(h.calls), /Bearer|203\.0\.113|Mozilla|sb=abc|sb_publishable/);
    for (const name of h.readHeaders) assert.ok(['origin', 'content-type', 'content-length'].includes(name), `read header ${name}`);
    // Failures log nothing either.
    await harness({ data: null, error: { code: 'XX000', message: 'boom' } }).run({ extraHeaders: identifying });
    await harness(new Error('network')).run();
    await harness().run({ raw: '{"v":' });
    assert.deepEqual(logged, []);
  } finally {
    for (const [level, fn] of Object.entries(originals)) console[level] = fn;
  }
});

test('source hygiene: the contract carries nothing iOS 15.0 lacks and the handler files read no identifying header or IP', async () => {
  const contract = await readFile(new URL('../supabase/functions/_shared/measureContract.ts', import.meta.url), 'utf8');
  const code = contract.split('\n').filter(line => !/^\s*\/\//.test(line)).join('\n');
  assert.doesNotMatch(code, /\(\?<[!=]|\.at\(|structuredClone|randomUUID|findLast|toSorted|AbortSignal\.timeout|static\s*\{/);
  assert.doesNotMatch(code, /^import\s/m, 'the contract has no imports (Deno, Vite and Node load it)');
  for (const file of ['measureSubmit.ts', '../mcy-measure/index.ts']) {
    const source = (await readFile(new URL(`../supabase/functions/_shared/${file}`, import.meta.url), 'utf8')).split('\n').filter(line => !/^\s*\/\//.test(line)).join('\n');
    assert.doesNotMatch(source, /authorization|x-forwarded-for|cf-connecting-ip|x-real-ip|user-agent|cookie|getUser\(|console\./i, file);
  }
});

test('contract numbers match the migration the database enforces', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261218090000_anonymous_measurement.sql', import.meta.url), 'utf8');
  const lists = {
    names: [...MEASURE_EVENT_NAMES], platforms: [...MEASURE_PLATFORMS], sources: [...MEASURE_LESSON_SOURCES], kinds: [...MEASURE_SHARE_KINDS],
  };
  for (const [what, list] of Object.entries(lists)) {
    const literal = `(${list.map(item => `'${item}'`).join(', ')})`;
    assert.ok(sql.includes(literal), `migration lacks the ${what} list ${literal}`);
  }
  for (const [label, pattern] of [
    ['per install per day', new RegExp(`v_install_cap constant integer := ${MEASURE_LIMITS.perInstallPerDay};`)],
    ['events per day', new RegExp(`v_events_cap constant integer := ${MEASURE_LIMITS.eventsPerDayTotal};`)],
    ['new installs per day', new RegExp(`v_installs_cap constant integer := ${MEASURE_LIMITS.newInstallsPerDay};`)],
    ['events per request', new RegExp(`v_len not between 1 and ${MEASURE_LIMITS.maxEventsPerRequest} then`)],
    ['retention', new RegExp(`v_retention constant integer := ${MEASURE_LIMITS.retentionDays};`)],
    ['daily cap check (events)', new RegExp(`scope = 'events' then ${MEASURE_LIMITS.eventsPerDayTotal} else ${MEASURE_LIMITS.newInstallsPerDay} end`)],
  ]) assert.match(sql, pattern, label);
});

// Deadlock rule (40P01 must never reach a caller). A single PGlite connection cannot produce a real deadlock, so tests/measure-rehearsal.cjs
// cannot catch one; this reads the migration and pins the one lock order instead: (1) per-install advisory lock, (2) purge advisory lock,
// (3) row locks. Every function that deletes events or installs must take the purge lock before its first delete, and nothing may take a
// per-install lock after the purge lock. Real concurrency (two connections) is CHƯA KIỂM until the staging apply.
test('lock order: every deleter takes the purge lock before it deletes, and the per-install lock always comes first', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261218090000_anonymous_measurement.sql', import.meta.url), 'utf8');
  const body = name => {
    const start = sql.search(new RegExp(`create function ${name.replace('.', '\\.')}\\(`));
    assert.ok(start >= 0, `${name} exists`);
    const end = sql.indexOf('end $$;', start);
    return sql.slice(start, end).split('\n').filter(line => !/^\s*--/.test(line)).join('\n');
  };
  const keyLock = /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('mcy\.measure:'/;
  const purgeLock = /pg_advisory_xact_lock\((?:v_purge_lock|pg_catalog\.hashtextextended\('mcy\.measure\.purge', 0\))\)/;
  const firstDelete = /\bdelete from private\.mcy_measure_(?:events|installs)/;

  const ingest = body('public.mcy_measure_ingest');
  assert.ok(ingest.search(keyLock) >= 0 && ingest.search(keyLock) < ingest.indexOf('mcy_measure_purge_expired('), 'ingest: key lock before the capped purge');
  const rotationDelete = ingest.search(firstDelete);
  assert.ok(rotationDelete > ingest.search(keyLock), 'ingest: the rotation delete comes after the key lock');
  assert.ok(ingest.search(purgeLock) > ingest.search(keyLock) && ingest.search(purgeLock) < rotationDelete, 'ingest: the rotation delete holds the purge lock');
  assert.equal(ingest.match(/delete from private\.mcy_measure_installs/g).length, 1, 'ingest deletes installs only in the rotation branch');

  const forget = body('public.mcy_measure_forget');
  assert.ok(forget.search(keyLock) >= 0 && forget.search(keyLock) < forget.search(purgeLock) && forget.search(purgeLock) < forget.search(firstDelete), 'forget: key lock, purge lock, delete');

  const purgeAll = body('public.mcy_owner_measure_purge_all');
  assert.ok(purgeAll.search(purgeLock) >= 0 && purgeAll.search(purgeLock) < purgeAll.search(firstDelete), 'purge_all: purge lock before the first delete');
  assert.doesNotMatch(purgeAll, keyLock, 'purge_all takes no per-install lock after the purge lock');
  assert.doesNotMatch(purgeAll, /delete from private\.mcy_measure_events/, 'purge_all lets the cascade remove events with their install (install row first)');

  const purge = body('private.mcy_measure_purge_expired');
  assert.match(purge, /pg_(?:try_)?advisory_xact_lock\(v_lock\)/);
  assert.ok(purge.search(/pg_try_advisory_xact_lock\(v_lock\)/) < purge.search(firstDelete), 'purge: lock before delete');
  assert.doesNotMatch(purge, keyLock, 'purge takes no per-install lock');
  assert.match(sql, /v_lock constant bigint := pg_catalog\.hashtextextended\('mcy\.measure\.purge', 0\);/);

  // No other function may delete events or installs: a new deleter must be added to the order above on purpose.
  const deleters = [...sql.matchAll(/create function ([a-z_.]+)\(/g)].map(m => m[1]).filter(name => firstDelete.test(body(name)));
  assert.deepEqual(deleters.sort(), ['private.mcy_measure_purge_expired', 'public.mcy_measure_forget', 'public.mcy_measure_ingest', 'public.mcy_owner_measure_purge_all']);
  // The summary read purges everything through the same function, which waits for the purge lock and holds no per-install lock.
  assert.match(body('public.mcy_owner_measure_summary'), /mcy_measure_purge_expired\(null\)/);
});
