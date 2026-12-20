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
  assert.deepEqual(saved.pendingForget, []);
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
  assert.deepEqual(stored(storage).pendingForget, [id]);
  assert.equal(stored(storage).installId, null);
  assert.equal(client.track('app_open'), false);
  await client.grant();
  assert.equal(client.debugState().consent, 'off', 'cannot agree again while the delete waits');
  offline = false;
  await client.appOpen();
  assert.equal(client.view().status, 'forgotten');
  assert.deepEqual(stored(storage).pendingForget, []);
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

/** A fake Edge that keeps rows per install id, like the server: events add rows when answered, forget deletes them. */
function rowEdge({ beforeEvents, forgetReply } = {}) {
  const rows = new Map();
  const edge = fakeEdge(async (body, index) => {
    if (body.action === 'events') {
      if (beforeEvents) await beforeEvents(body, index);
      rows.set(body.install_id, (rows.get(body.install_id) ?? 0) + body.events.length);
      return null;
    }
    const reply = forgetReply ? forgetReply(body) : null;
    if (!reply) rows.delete(body.install_id);
    return reply;
  });
  return { ...edge, rows };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('id rotation after 90 days forgets the old id on the server', async () => {
  const edge = rowEdge();
  const { client, day } = make({ edge });
  await client.grant();
  const first = client.debugState().installId;
  assert.equal(edge.rows.get(first), 1);
  day.value = '2027-04-10';
  await client.appOpen();
  const second = client.debugState().installId;
  assert.notEqual(second, first);
  assert.ok(edge.bodies.some(body => body.action === 'forget' && body.install_id === first), 'the old id receives a forget');
  assert.equal(edge.rows.has(first), false, 'no rows left for the old id');
  assert.equal(edge.rows.get(second), 1, 'today\'s app_open is sent under the new id');
  assert.deepEqual(client.debugState().pendingForget, []);
  assert.equal(client.view().status, 'on');
});

test('rotation while offline: the old id waits in a persisted forget list, retried at each app open until 200', async () => {
  let down = true;
  const edge = rowEdge({ forgetReply: () => (down ? new Error('offline') : null) });
  const { client, day, storage } = make({ edge });
  await client.grant();
  const first = client.debugState().installId;
  day.value = '2027-04-10';
  await client.appOpen();
  assert.deepEqual(stored(storage).pendingForget, [first]);
  assert.equal(client.view().status, 'on', 'rotation keeps measurement on; the old id is only waiting to be deleted');
  assert.equal(edge.rows.get(client.debugState().installId), 1);
  // A new client from the same storage (next app run) retries the old id.
  day.value = '2027-04-11';
  down = false;
  const again = make({ storage, day, edge });
  await again.client.appOpen();
  assert.equal(edge.rows.has(first), false);
  assert.deepEqual(stored(storage).pendingForget, []);
});

test('opting out forgets the current id and every id still waiting from a rotation', async () => {
  let down = true;
  const edge = rowEdge({ forgetReply: () => (down ? { status: 503, data: { ok: false } } : null) });
  const { client, day } = make({ edge });
  await client.grant();
  const first = client.debugState().installId;
  day.value = '2027-04-10';
  await client.appOpen();
  const second = client.debugState().installId;
  down = false;
  assert.equal(await client.optOut(), 'done');
  const forgotten = edge.bodies.filter(body => body.action === 'forget').map(body => body.install_id);
  assert.ok(forgotten.includes(first) && forgotten.includes(second));
  assert.equal(edge.rows.size, 0);
  assert.equal(client.view().status, 'forgotten');
});

test('the forget list reads the old single-id shape and stays bounded to 3', () => {
  const one = uuid();
  const old = readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'off', pendingForget: one, forget: 'offline' }) }));
  assert.deepEqual(old.pendingForget, [one]);
  const many = [uuid(), uuid(), uuid(), uuid(), 'not-a-uuid'];
  const list = readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'off', pendingForget: many, forget: 'offline' }) }));
  assert.deepEqual(list.pendingForget, many.slice(1, 4));
  assert.deepEqual(readMeasureState(memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'off' }) })).pendingForget, []);
});

test('opting out while an events request is in flight: forget lands after it, the server keeps no rows', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const edge = rowEdge({ beforeEvents: () => gate });
  const { client } = make({ edge });
  const granting = client.grant();
  while (!edge.bodies.length) await settle();
  const id = client.debugState().installId;
  const out = client.optOut();
  setTimeout(release, 10);
  const [, outcome] = await Promise.all([granting, out]);
  assert.equal(outcome, 'done');
  assert.equal(edge.rows.has(id), false, 'the late events request did not leave rows behind');
  assert.equal(edge.bodies[edge.bodies.length - 1].action, 'forget');
});

test('granted with an id but an unreadable text version: turned off and the id waits for a forget', async () => {
  const id = uuid();
  const storage = memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'granted', installId: id, consentVersion: 'BAD VERSION!', installDay: '2027-01-01' }) });
  const state = readMeasureState(storage);
  assert.equal(state.consent, 'off');
  assert.equal(state.installId, null);
  assert.deepEqual(state.pendingForget, [id]);
  const edge = rowEdge();
  const { client } = make({ storage, edge });
  assert.equal(client.view().status, 'forgetPending');
  await client.appOpen();
  assert.deepEqual(edge.bodies, [{ v: 1, action: 'forget', install_id: id }]);
  assert.equal(client.view().status, 'forgotten');
});

test('no strong random source: no offer, consent cannot complete, nothing stored or sent', async () => {
  const edge = fakeEdge();
  const storage = memoryStorage();
  const client = createMeasureClient({
    storage, endpoint: ENDPOINT, fetcher: edge.fetcher, offerOpen: true, platform: 'web', appVersion: async () => '0.0.0',
    today: () => '2027-01-10', newId: () => null,
  });
  assert.equal(client.view().offered, false);
  assert.equal(client.canAsk(), false);
  await client.grant();
  await client.appOpen();
  assert.equal(client.debugState().consent, 'unasked');
  assert.equal(client.debugState().installId, null);
  assert.equal(edge.bodies.length, 0);
  assert.equal(storage.data.size, 0);
});

test('compat: the strict id helper refuses without crypto; newId for other callers is unchanged', async () => {
  const compat = await import('../src/compat/index.ts');
  assert.equal(typeof compat.newSecureId, 'function');
  assert.match(compat.newSecureId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
  try {
    assert.equal(compat.newSecureId(), null);
    assert.match(compat.newId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  } finally {
    Object.defineProperty(globalThis, 'crypto', descriptor);
  }
  const wiring = await readFile(new URL('../src/measure/measure.ts', import.meta.url), 'utf8');
  assert.match(wiring, /newId: newSecureId/);
});

test('copy honesty: server-off says nothing is stored and the app asks once a day; one copy version is sent', async () => {
  const copy = await import('../src/i18n/measure.ts');
  assert.equal(copy.MEASURE_COPY_VERSION, 'measurement-review-0.2');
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

test('consent copy 0.2 is Phương án A of the review draft, word for word (Owner 20/12)', async () => {
  const { viMeasure, MEASURE_SHEET_ITEMS } = await import('../src/i18n/measure.ts');
  const draft = await readFile(new URL('../docs/release/drafts/measurement-consent-copy-review.md', import.meta.url), 'utf8');
  assert.match(draft, /Owner 20\/12 \(chat\): chọn Phương án A/);
  const block = draft.slice(draft.indexOf('### Phương án A'), draft.indexOf('### Phương án B'));
  const lines = block.split(/\r?\n/).filter(line => line.startsWith('> ')).map(line => line.slice(2).replace(/\*\*/g, '').trim()).filter(Boolean);
  const v = viMeasure;
  const expected = [
    v['measure.sheet.title'],
    v['measure.sheet.intro'],
    ...MEASURE_SHEET_ITEMS.map(key => `• ${v[key]}`),
    `${v['measure.sheet.notLead']} ${v['measure.sheet.notRest']}`,
    v['measure.sheet.code'],
    `${v['measure.sheet.offLead']} ${v['measure.sheet.offPath']}${v['measure.sheet.offRest']}`,
    `[${v['measure.sheet.agree']}] [${v['measure.sheet.decline']}]`,
    `${v['measure.sheet.moreLead']} ${v['measure.sheet.moreLink']}`,
  ];
  assert.deepEqual(lines, expected);
  assert.equal(MEASURE_SHEET_ITEMS.length, 5);
  // The path named in the copy is the real screen: the Profile tab "Cá nhân" and the privacy screen header "Quyền riêng tư".
  const journey = await import('../src/i18n/journey.ts');
  const prototype = await readFile(new URL('../src/Prototype.tsx', import.meta.url), 'utf8');
  const [tab, screen] = v['measure.sheet.offPath'].split(' → ');
  assert.equal(tab, journey.viJourney['journey.nav.profile']);
  assert.match(prototype, new RegExp(`privacy: \\{ id: "privacy", header: \\(\\) => <Header title="${screen}"`));
  // The sheet renders only i18n keys (no literal words), one element per key, so the spec can compare text to source.
  const sheet = await readFile(new URL('../src/measure/MeasureConsentSheet.tsx', import.meta.url), 'utf8');
  for (const key of Object.keys(v).filter(key => key.startsWith('measure.sheet.') && !key.startsWith('measure.sheet.item.') && key !== 'measure.sheet.title')) {
    assert.match(sheet, new RegExp(`data-copy="${key.replace(/\./g, '\\.')}"`), key);
  }
  assert.match(sheet, /<ul[^>]*>[\s\S]*MEASURE_SHEET_ITEMS\.map[\s\S]*<li /);
  assert.doesNotMatch(sheet.slice(sheet.indexOf('return <')), /[àáảãạăâđèéẻẽẹêìíỉĩịòóỏõọôơùúủũụưỳýỷỹỵ]/i, 'no Vietnamese words hard-coded in the sheet markup');
  assert.doesNotMatch(Object.values(v).join(' '), /ẩn danh tuyệt đối|không thể truy ngược|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
});

test('the copy version matches what the Edge and SQL accept, and nothing there pins another version', async () => {
  const { MEASURE_CONSENT_VERSION } = await import('../supabase/functions/_shared/measureContract.ts');
  assert.match(MEASURE_CONSENT_VERSION_CURRENT, MEASURE_CONSENT_VERSION, 'the Edge contract accepts the version');
  const sql = await readFile(new URL('../supabase/migrations/20261218090000_anonymous_measurement.sql', import.meta.url), 'utf8');
  const check = sql.match(/consent_version text not null check \(consent_version ~ '([^']+)'\)/);
  assert.ok(check, 'the SQL install table checks the version shape');
  assert.match(MEASURE_CONSENT_VERSION_CURRENT, new RegExp(check[1]), 'the SQL check accepts the version');
  // Accepted versions are the Owner's list in private.mcy_measure_config (empty by default); no file pins a version.
  assert.match(sql, /accepted_consent_versions text\[\] not null default '\{\}'/);
  const edgeFiles = ['measureContract.ts', 'measureSubmit.ts', 'measureOwner.ts'];
  for (const file of edgeFiles) {
    const source = await readFile(new URL(`../supabase/functions/_shared/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /measurement-review-\d/, file);
  }
  assert.doesNotMatch(sql, /measurement-review-\d/);
  const rehearsal = await readFile(new URL('./measure-rehearsal.cjs', import.meta.url), 'utf8');
  assert.match(rehearsal, new RegExp(`const VERSION = '${MEASURE_CONSENT_VERSION_CURRENT.replace(/\./g, '\\.')}'`), 'the PGlite rehearsal uses the current version');
});

test('a device that agreed to the old 0.1 text is paused, sends no events, and can still turn off and delete', async () => {
  const id = uuid();
  const storage = memoryStorage({ [MEASURE_STORAGE_KEY]: JSON.stringify({ consent: 'granted', installId: id, consentVersion: 'measurement-review-0.1', installDay: '2027-01-01', queue: [] }) });
  const { client, edge } = make({ storage });
  assert.equal(client.view().status, 'paused');
  assert.equal(client.track('checkin_open'), false);
  await client.appOpen();
  assert.equal(edge.bodies.filter(body => body.action === 'events').length, 0, 'no events under the old text');
  assert.equal(await client.optOut(), 'done');
  const forget = edge.bodies.filter(body => body.action === 'forget');
  assert.deepEqual(forget, [{ v: 1, action: 'forget', install_id: id }], 'forget carries no consent version');
  assert.ok(parseMeasureRequest(forget[0]));
  assert.equal(stored(storage).installId, null);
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
