import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  createMeasureClient, MEASURE_CONSENT_VERSION_CURRENT, MEASURE_ENABLED, MEASURE_STORAGE_KEY, measureAppVersion, readMeasureState,
} from '../src/measure/measureClient.ts';
import { MEASURE_LIMITS, parseMeasureRequest } from '../supabase/functions/_shared/measureContract.ts';

// P1-1 anonymous consented measurement, client side (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md, step B3).
// Fake storage and a fake fetch: these prove the client's gates, caps and forget path, not the live Edge or the database.
const ENDPOINT = 'https://mcy-playwright.invalid/functions/v1/mcy-measure';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: key => { data.delete(key); },
  };
}

/** A fake Edge: records every body; `answer(body, index)` decides the reply (default: accepted). */
function fakeEdge(answer) {
  const bodies = [];
  const inits = [];
  const fetcher = async (url, init) => {
    assert.equal(url, ENDPOINT);
    inits.push(init);
    const body = JSON.parse(init.body);
    bodies.push(body);
    const reply = answer ? await answer(body, bodies.length - 1) : null;
    if (reply instanceof Error) throw reply;
    const { status = 200, data } = reply ?? {};
    const json = data ?? (body.action === 'forget' ? { ok: true } : { ok: true, collecting: true, accepted: body.events.length, duplicates: 0 });
    return { status, json: async () => json };
  };
  return { fetcher, bodies, inits };
}

let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;

function make({ storage = memoryStorage(), edge = fakeEdge(), offerOpen = true, day = { value: '2027-01-10' }, appVersion = async () => '1.0.8' } = {}) {
  const client = createMeasureClient({
    storage, endpoint: ENDPOINT, fetcher: edge.fetcher, offerOpen, platform: 'android', appVersion, today: () => day.value, newId: uuid,
  });
  return { client, storage, edge, day };
}

const stored = storage => JSON.parse(storage.getItem(MEASURE_STORAGE_KEY) ?? 'null');

test('master switch is on, the consent text is versioned and marked as review text', async () => {
  assert.equal(MEASURE_ENABLED, true);
  assert.match(MEASURE_CONSENT_VERSION_CURRENT, /^measurement-review-/);
  const source = await readFile(new URL('../src/measure/measureClient.ts', import.meta.url), 'utf8');
  assert.match(source, /REVIEW TEXT/);
  assert.doesNotMatch(source, /crypto\.randomUUID|\(\?<[=!]/);
});

test('before any answer: nothing is stored, queued or sent', async () => {
  const { client, storage, edge } = make();
  assert.equal(client.canAsk(), true);
  assert.equal(client.track('lesson_start', { source: 'chut' }), false);
  await client.appOpen();
  await client.flush();
  assert.equal(edge.bodies.length, 0);
  assert.equal(storage.data.size, 0);
  assert.equal(client.view().status, 'off');
});

test('build gate R0 closed: no question, grant is inert, nothing stored or sent', async () => {
  const { client, storage, edge } = make({ offerOpen: false });
  assert.equal(client.canAsk(), false);
  assert.equal(client.view().offered, false);
  await client.grant();
  client.track('app_open');
  await client.appOpen();
  assert.equal(edge.bodies.length, 0);
  assert.equal(storage.data.size, 0);
});

test('declining stores only the answer: no id, no events, never asked again', async () => {
  const { client, storage, edge } = make();
  client.decline();
  const saved = stored(storage);
  assert.equal(saved.consent, 'declined');
  assert.equal(saved.installId, null);
  assert.deepEqual(saved.queue, []);
  assert.equal(client.canAsk(), false);
  assert.equal(client.track('app_open'), false);
  await client.appOpen();
  assert.equal(edge.bodies.length, 0);
});

test('agreeing: a random id, the current text version, today\'s app_open sent once in a strict request', async () => {
  const { client, storage, edge } = make();
  await client.grant();
  assert.equal(edge.bodies.length, 1);
  const body = edge.bodies[0];
  assert.ok(parseMeasureRequest(body), 'the server contract accepts the request');
  assert.equal(body.consent_version, MEASURE_CONSENT_VERSION_CURRENT);
  assert.equal(body.platform, 'android');
  assert.equal(body.app_version, '1.0.8');
  assert.deepEqual(body.events.map(event => event.name), ['app_open']);
  const init = edge.inits[0];
  assert.equal(init.credentials, 'omit');
  assert.equal(init.headers.Authorization, undefined);
  assert.equal(stored(storage).installId, body.install_id);
  assert.equal(client.view().status, 'on');
  assert.equal(client.view().lastSentDay, '2027-01-10');
  // A second app open the same day sends no second app_open.
  await client.appOpen();
  assert.equal(edge.bodies.length, 1);
});

test('only the closed event set passes: no lesson ids, regions, health data or extra keys', async () => {
  const { client } = make();
  await client.grant();
  assert.equal(client.track('lesson_start', { source: 'chut' }), true);
  assert.equal(client.track('lesson_start', { source: 'neck' }), false);
  assert.equal(client.track('lesson_start'), false);
  assert.equal(client.track('lesson_start', { source: 'chut', lessonId: 'abc' }), false);
  assert.equal(client.track('checkin_save', { region: 'neck' }), false);
  assert.equal(client.track('programme_day_done', { day: 8 }), false);
  assert.equal(client.track('programme_day_done', { day: 3 }), true);
  assert.equal(client.track('share_tap', { kind: 'invite' }), true);
  assert.equal(client.track('pain_report'), false);
  for (const event of client.debugState().queue) assert.ok(parseMeasureRequest({ v: 1, action: 'events', install_id: client.debugState().installId, consent_version: MEASURE_CONSENT_VERSION_CURRENT, platform: 'web', app_version: '0.0.0', events: [event] }));
});

test('daily cap of 40 per install, lifted the next local day', async () => {
  const { client, day } = make({ edge: fakeEdge(() => ({ status: 503, data: { ok: false } })) });
  await client.grant(); // app_open counts as 1
  let accepted = 1;
  for (let index = 0; index < 60; index++) if (client.track('checkin_open')) accepted++;
  assert.equal(accepted, MEASURE_LIMITS.perInstallPerDay);
  assert.equal(client.track('checkin_open'), false);
  day.value = '2027-01-11';
  assert.equal(client.track('checkin_open'), true);
});

test('queue keeps at most 100 events across days while offline', async () => {
  const { client, day } = make({ edge: fakeEdge(() => new Error('offline')) });
  await client.grant();
  for (let d = 11; d <= 14; d++) {
    day.value = `2027-01-${d}`;
    for (let index = 0; index < 40; index++) client.track('checkin_open');
  }
  assert.equal(client.debugState().queue.length, MEASURE_LIMITS.clientQueueMax);
});

test('batching against a working Edge: 3 requests, 20 events max, the rest waits for the next send', async () => {
  const storage = memoryStorage();
  const day = { value: '2027-01-10' };
  const offline = make({ storage, day, edge: fakeEdge(() => new Error('offline')) });
  await offline.client.grant();
  for (let d = 11; d <= 12; d++) {
    day.value = `2027-01-${d}`;
    for (let index = 0; index < 40; index++) offline.client.track('lesson_start', { source: 'programme' });
  }
  const before = stored(storage).queue.length;
  assert.equal(before, 81);
  const online = make({ storage, day, edge: fakeEdge(), appVersion: async () => 'web' });
  await online.client.flush();
  assert.equal(online.edge.bodies.length, 3);
  for (const body of online.edge.bodies) {
    assert.ok(body.events.length <= MEASURE_LIMITS.maxEventsPerRequest);
    assert.ok(JSON.stringify(body).length <= MEASURE_LIMITS.maxRequestBytes);
    assert.equal(body.app_version, '0.0.0');
    assert.ok(parseMeasureRequest(body));
  }
  assert.equal(stored(storage).queue.length, before - 60);
});

test('server switch off: queue emptied, nothing more sent today, one app_open probe the next day', async () => {
  let collecting = false;
  const edge = fakeEdge(body => (body.action === 'events' && !collecting ? { data: { ok: true, collecting: false } } : null));
  const { client, day } = make({ edge });
  await client.grant();
  assert.equal(edge.bodies.length, 1);
  assert.equal(client.view().status, 'serverOff');
  assert.deepEqual(client.debugState().queue, []);
  assert.equal(client.track('lesson_start', { source: 'chut' }), false);
  await client.appOpen();
  assert.equal(edge.bodies.length, 1);
  day.value = '2027-01-11';
  collecting = true;
  await client.appOpen();
  assert.equal(edge.bodies.length, 2);
  assert.deepEqual(edge.bodies[1].events.map(event => event.name), ['app_open']);
  assert.equal(client.view().status, 'on');
});

test('409 consent version not accepted: paused, queue emptied, nothing sent until agreeing again', async () => {
  let refuse = true;
  const edge = fakeEdge(body => (body.action === 'events' && refuse ? { status: 409, data: { ok: false, error: 'consent_version_not_accepted' } } : null));
  const { client, day } = make({ edge });
  await client.grant();
  assert.equal(client.view().status, 'paused');
  assert.deepEqual(client.debugState().queue, []);
  assert.equal(client.track('checkin_open'), false);
  day.value = '2027-01-11';
  await client.appOpen();
  assert.equal(edge.bodies.length, 1);
  refuse = false;
  const id = client.debugState().installId;
  await client.grant();
  assert.equal(client.debugState().installId, id, 're-agreeing keeps the id');
  assert.equal(client.view().status, 'on');
  assert.equal(edge.bodies.length, 2);
});

test('429: the batch is dropped and nothing more is sent that day; the next day sends again', async () => {
  let limited = true;
  const edge = fakeEdge(body => (body.action === 'events' && limited ? { status: 429, data: { ok: false, error: 'rate_limited' } } : null));
  const { client, day } = make({ edge });
  await client.grant();
  assert.deepEqual(client.debugState().queue, []);
  assert.equal(client.track('checkin_open'), false);
  limited = false;
  day.value = '2027-01-11';
  await client.appOpen();
  assert.equal(edge.bodies.length, 2);
});

test('503 or offline: the queue is kept for the next send', async () => {
  let down = true;
  const edge = fakeEdge(() => (down ? { status: 503, data: { ok: false } } : null));
  const { client } = make({ edge });
  await client.grant();
  client.track('checkin_save');
  assert.equal(client.debugState().queue.length, 2);
  down = false;
  await client.flush();
  assert.equal(client.debugState().queue.length, 0);
  assert.equal(edge.bodies[edge.bodies.length - 1].events.length, 2);
});

test('opting out: forget is sent through the Edge, then the id and queue are wiped; no event after', async () => {
  const { client, storage, edge } = make();
  await client.grant();
  const id = client.debugState().installId;
  client.track('checkin_open');
  const outcome = await client.optOut();
  assert.equal(outcome, 'done');
  const forget = edge.bodies[edge.bodies.length - 1];
  assert.deepEqual(forget, { v: 1, action: 'forget', install_id: id });
  assert.ok(parseMeasureRequest(forget));
  const saved = stored(storage);
  assert.equal(saved.consent, 'off');
  assert.equal(saved.installId, null);
  assert.equal(saved.pendingForget, null);
  assert.deepEqual(saved.queue, []);
  assert.equal(client.view().status, 'forgotten');
  const count = edge.bodies.length;
  assert.equal(client.track('app_open'), false);
  await client.appOpen();
  await client.flush();
  assert.equal(edge.bodies.length, count);
  assert.equal(client.canAsk(), false, 'never asked again automatically');
});

test('forget offline: the id is kept only for the delete, retried at the next app open, never for events', async () => {
  let offline = true;
  const edge = fakeEdge(body => (body.action === 'forget' && offline ? new Error('offline') : null));
  const { client, storage } = make({ edge });
  await client.grant();
  const id = client.debugState().installId;
  assert.equal(await client.optOut(), 'offline');
  assert.equal(client.view().status, 'forgetPending');
  assert.equal(stored(storage).pendingForget, id);
  assert.equal(stored(storage).installId, null);
  assert.equal(client.track('app_open'), false);
  await client.grant();
  assert.equal(client.debugState().consent, 'off', 'cannot agree again while the delete waits');
  offline = false;
  await client.appOpen();
  assert.equal(client.view().status, 'forgotten');
  assert.equal(stored(storage).pendingForget, null);
  assert.ok(edge.bodies.every(body => body.action === 'forget' || body.install_id === id));
  assert.equal(edge.bodies.filter(body => body.action === 'events').length, 1);
});

test('forget refused by the server: busy state, retry button sends once more', async () => {
  let busy = true;
  const edge = fakeEdge(body => (body.action === 'forget' && busy ? { status: 503, data: { ok: false } } : null));
  const { client } = make({ edge });
  await client.grant();
  assert.equal(await client.optOut(), 'busy');
  assert.equal(client.view().status, 'forgetBusy');
  busy = false;
  const [first, second] = await Promise.all([client.retryForget(), client.retryForget()]);
  assert.equal(first, 'done');
  assert.equal(second, 'done');
  assert.equal(edge.bodies.filter(body => body.action === 'forget').length, 2, 'concurrent retries share one request');
});

test('the id rotates after 90 days and the old queue is not sent under the new id', async () => {
  const { client, day, edge } = make({ edge: fakeEdge(() => new Error('offline')) });
  await client.grant();
  const first = client.debugState().installId;
  day.value = '2027-04-10'; // 90 days later
  await client.appOpen();
  const second = client.debugState().installId;
  assert.notEqual(second, first);
  assert.deepEqual(client.debugState().queue.map(event => event.name), ['app_open']);
  void edge;
});

test('copy honesty: server-off says nothing is stored and the app asks once a day; one copy version is sent', async () => {
  const copy = await import('../src/i18n/measure.ts');
  assert.equal(copy.MEASURE_COPY_VERSION, 'measurement-review-0.1');
  assert.equal(MEASURE_CONSENT_VERSION_CURRENT, copy.MEASURE_COPY_VERSION);
  assert.match(copy.viMeasure['measure.serverOff'], /không lưu/);
  assert.match(copy.viMeasure['measure.serverOff'], /mỗi ngày/i);
  assert.doesNotMatch(copy.viMeasure['measure.serverOff'], /không có gì được gửi/);
  const i18n = await readFile(new URL('../src/i18n/measure.ts', import.meta.url), 'utf8');
  assert.match(i18n, /REVIEW TEXT/);
  const row = await readFile(new URL('../src/measure/MeasurePrivacyRow.tsx', import.meta.url), 'utf8');
  // "Nothing has been sent from this device" only where nothing ever was: never asked or declined, never after turning off.
  assert.match(row, /view\.consent === "unasked" \|\| view\.consent === "declined"/);
  assert.match(row, /measure\.off\.bodyAfter/);
});

test('stored state out of shape falls back to "never asked" with nothing kept', () => {
  assert.equal(readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: '{bad' })).consent, 'unasked');
  const granted = readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'granted', installId: 'not-a-uuid', queue: [{ id: 'x', name: 'app_open' }] }) }));
  assert.equal(granted.consent, 'off');
  assert.equal(granted.installId, null);
  assert.deepEqual(granted.queue, []);
  const declined = readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'declined', installId: uuid() }) }));
  assert.equal(declined.installId, null);
});

test('app version: leading x.y.z only, else 0.0.0', () => {
  assert.equal(measureAppVersion('1.0.3-mcydebug'), '1.0.3');
  assert.equal(measureAppVersion('1.0.12'), '1.0.12');
  assert.equal(measureAppVersion('web'), '0.0.0');
  assert.equal(measureAppVersion(null), '0.0.0');
  assert.equal(measureAppVersion('1.0.12345'), '0.0.0');
});

test('call sites send only names and the one allowed attribute (no lesson, region or health values)', async () => {
  const files = [
    'src/screens/chut/ChutSequenceScreen.tsx', 'src/screens/chut/ChutEndScreen.tsx', 'src/courses/CourseDetailScreen.tsx',
    'src/screens/checkin/CheckinScreen.tsx', 'src/share/ShareSheet.tsx', 'src/share/InviteButton.tsx',
  ];
  for (const file of files) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const calls = source.match(/trackMeasure(?:Once)?\([^;]*\);/g) ?? [];
    assert.ok(calls.length > 0, `${file} has a measurement hook`);
    for (const call of calls) {
      // What is sent starts at the event name (trackMeasureOnce's first argument is an in-memory key that never leaves the device).
      const sent = call.slice(call.search(/"(app_open|lesson_start|lesson_complete|programme_day_done|checkin_open|checkin_save|share_tap)"/));
      assert.ok(sent.length < call.length, `${file}: ${call}`);
      assert.doesNotMatch(sent, /regionId|lessonId|courseId|youtubeId|observ|bodyStatus|note|title/i, `${file}: ${call}`);
    }
  }
});
