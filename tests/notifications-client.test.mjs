import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  markMineRead, markReadPlan, markStaffRead, parseNotifyList, parseNotifyPrefs, parseNotifySettings, parseNotifyUnread, readMyNotifications, readMyPrefs,
  readMyUnread, readNotifySettings, readStaffNotifications, readStaffUnread, saveMyPrefs, saveNotifySettings,
} from "../src/backend/notificationsClient.ts";
import { bellLabel, foldedText, groupItems, learnerText, parseDailyLimit, staffText, weekdayDayVN, whenLabel } from "../src/notifications/notifyView.ts";
import { notifyKinds } from "../supabase/functions/_shared/notificationsContract.ts";

// LC1a client (plans/active/2026-12-12-lc1a-ui.md). Pure functions with an injected invoke; fictional data, no network.
// Proves the client's parsing, texts and write guards only, not the real Edge function, RLS, the consent check in SQL or devices.
const COHORT = "c0000000-0000-4000-8000-000000000001";
const N1 = "a0000000-0000-4000-8000-000000000001";
const N2 = "a0000000-0000-4000-8000-000000000002";
const item = (over = {}) => ({ id: N1, kind: "class.session_moved", subject_kind: "session", subject_id: N2, cohort_id: COHORT,
  payload: { seq: 4, starts_at_before: "2027-01-21T12:30:00+00:00", starts_at_after: "2027-01-22T12:30:00+00:00", duration_minutes: 60 },
  created_at: "2027-01-20T03:00:00.123456+00:00", read: false, cohort_title: "Đợt 1 · Lưng nhẹ", cohort_kind: "group", ...over });
const list = (over = {}) => ({ enabled: true, items: [item()], has_more: false, unread: 1, folded: [], ...over });
const parsed = (raw) => { const value = parseNotifyList(list({ items: [raw] })); assert.ok(value && value.enabled); return value.items[0]; };

test("list parser: contract shape only; one bad row drops the whole answer; off is its own answer", () => {
  const value = parseNotifyList(list({ folded: [{ day: "2027-01-19", count: 4, unread: 4 }, { day: "2027-01-18", count: 0, unread: 0 }] }));
  assert.equal(value.enabled, true);
  assert.equal(value.items[0].cohortTitle, "Đợt 1 · Lưng nhẹ");
  assert.deepEqual(value.folded, [{ day: "2027-01-19", count: 4, unread: 4 }]);
  assert.deepEqual(parseNotifyList({ enabled: false, items: [], has_more: false, unread: 0, folded: [] }), { enabled: false });
  for (const bad of [null, [], "x", { enabled: "yes" }, list({ items: {} }), list({ unread: -1 }), list({ has_more: 1 }), list({ folded: [{ day: "19/1", count: 1, unread: 0 }] }),
    list({ items: [item({ id: "x" })] }), list({ items: [item({ kind: "class.unknown" })] }), list({ items: [item({ created_at: "soon" })] }),
    list({ items: [item({ read: "no" })] }), list({ items: [item({ payload: [] })] }), list({ items: [item({ cohort_kind: "solo" })] }),
    list({ items: [item({ has_link: "yes" })] }), list({ items: [item({ enrolled_count: -2 })] }), list({ items: Array.from({ length: 52 }, () => item()) })]) {
    assert.equal(parseNotifyList(bad), null, JSON.stringify(bad).slice(0, 120));
  }
  // The client knows every kind the server can send.
  for (const kind of notifyKinds) assert.equal(parsed(item({ kind })).kind, kind);
});

test("unread, prefs and settings parsers", () => {
  assert.deepEqual(parseNotifyUnread({ enabled: true, unread: 3, folded_unread: 2 }), { enabled: true, unread: 3, foldedUnread: 2 });
  assert.deepEqual(parseNotifyUnread({ enabled: false, unread: 0, folded_unread: 0 }), { enabled: false, unread: 0, foldedUnread: 0 });
  assert.equal(parseNotifyUnread({ enabled: true, unread: "3" }), null);
  const prefs = { enabled: true, consent_version: "notifications-review-0.2", consent_current: false, reminder_day: true, access_ending: true, pt_left: false, revision: 0 };
  assert.deepEqual(parseNotifyPrefs(prefs), { enabled: true, consentVersion: "notifications-review-0.2", consentCurrent: false, reminderDay: true,
    accessEnding: true, ptLeft: false, revision: 0 });
  for (const bad of [{ ...prefs, consent_current: null }, { ...prefs, consent_version: "X" }, { ...prefs, revision: -1 }, { ...prefs, pt_left: 1 }]) assert.equal(parseNotifyPrefs(bad), null);
  const settings = { in_app_enabled: false, enabled_at: null, consent_version: "notifications-review-0.2", in_app_daily_per_user: 10, revision: 2,
    updated_at: "2026-12-10T10:00:00+00:00", live_enabled: true };
  assert.equal(parseNotifySettings(settings).inAppDailyPerUser, 10);
  for (const bad of [{ ...settings, in_app_daily_per_user: 0 }, { ...settings, revision: "2" }, { ...settings, live_enabled: null }]) assert.equal(parseNotifySettings(bad), null);
});

test("learner calls: body shape, off vs unavailable, the list is wrapped in result", async () => {
  const calls = [];
  const invoke = answer => async body => { calls.push(body); return answer; };
  assert.equal((await readMyNotifications(invoke({ status: 200, body: { result: list() } }))).status, "ok");
  assert.deepEqual(calls.pop(), { action: "notify_list", payload: { scope: "learner", limit: 30 } });
  await readMyNotifications(invoke({ status: 200, body: { result: list() } }), { at: "2027-01-20T03:00:00+00:00", id: N1 });
  assert.deepEqual(calls.pop().payload, { scope: "learner", limit: 30, before_at: "2027-01-20T03:00:00+00:00", before_id: N1 });
  assert.deepEqual(await readMyNotifications(invoke({ status: 200, body: { result: { enabled: false, items: [], has_more: false, unread: 0, folded: [] } } })), { status: "off" });
  assert.deepEqual(await readMyNotifications(invoke({ status: 200, body: list() })), { status: "unavailable" }); // not wrapped
  for (const status of [401, 403, 404]) assert.deepEqual(await readMyNotifications(invoke({ status, body: { error: "x" } })), { status: "off" });
  for (const status of [0, 400, 500, 503]) assert.deepEqual(await readMyNotifications(invoke({ status, body: null })), { status: "unavailable" });
  assert.deepEqual(await readMyNotifications(async () => { throw new Error("offline"); }), { status: "unavailable" });

  assert.deepEqual(await readMyUnread(invoke({ status: 200, body: { result: { enabled: true, unread: 2, folded_unread: 1 } } })), { status: "ok", unread: 2, foldedUnread: 1 });
  assert.deepEqual(calls.pop(), { action: "notify_unread", payload: { scope: "learner" } });
  assert.deepEqual(await readMyUnread(invoke({ status: 200, body: { result: { enabled: false, unread: 0, folded_unread: 0 } } })), { status: "off" });

  assert.equal(await markMineRead(invoke({ status: 200, body: { result: { ok: true, marked: 2 } } }), { ids: [N1, N2], all: false }), true);
  assert.deepEqual(calls.pop(), { action: "notify_mark_read", payload: { scope: "learner", ids: [N1, N2] } });
  assert.equal(await markMineRead(invoke({ status: 200, body: { result: { ok: true, marked: 0 } } }), { ids: [], all: true }), true);
  assert.deepEqual(calls.pop(), { action: "notify_mark_read", payload: { scope: "learner", all: true } });
  assert.equal(await markMineRead(invoke({ status: 403, body: { error: "feature_disabled" } }), { ids: [N1], all: false }), false);
  calls.length = 0;
  assert.equal(await markMineRead(invoke({ status: 200, body: { result: { ok: true } } }), { ids: [], all: false }), false);
  assert.equal(calls.length, 0, "an empty plan sends nothing");
  const many = Array.from({ length: 230 }, (_, i) => `a0000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  await markMineRead(invoke({ status: 200, body: { result: { ok: true } } }), { ids: many, all: false });
  assert.deepEqual(calls.map(call => call.payload.ids.length), [100, 100, 30], "ids go in chunks of at most 100 (Edge contract)");
  calls.length = 0;

  await readMyPrefs(invoke({ status: 200, body: { result: {} } }));
  assert.deepEqual(calls.pop(), { action: "notify_prefs_get", payload: {} });
});

test("prefs write: never sent while consent is stale or revoked; stale revision is its own answer", async () => {
  const calls = [];
  const invoke = answer => async body => { calls.push(body); return answer; };
  const choice = { reminderDay: false, accessEnding: true, ptLeft: true };
  assert.deepEqual(await saveMyPrefs(invoke({ status: 200, body: {} }), choice, 0, false), { status: "off" });
  assert.equal(calls.length, 0, "no call without current consent");
  const saved = await saveMyPrefs(invoke({ status: 200, body: { result: { ok: true, reminder_day: false, access_ending: true, pt_left: true, revision: 1 } } }), choice, 0, true);
  assert.equal(saved.status, "ok");
  assert.equal(saved.value.revision, 1);
  assert.deepEqual(calls.pop(), { action: "notify_prefs_set", payload: { reminder_day: false, access_ending: true, pt_left: true, expected_revision: 0 } });
  assert.deepEqual(await saveMyPrefs(invoke({ status: 409, body: { error: "stale_revision" } }), choice, 0, true), { status: "stale" });
  assert.deepEqual(await saveMyPrefs(invoke({ status: 403, body: { error: "feature_disabled" } }), choice, 0, true), { status: "off" });
  assert.deepEqual(await saveMyPrefs(invoke({ status: 503, body: { error: "notify_unavailable" } }), choice, 0, true), { status: "unavailable" });
  assert.deepEqual(await saveMyPrefs(invoke({ status: 200, body: {} }), choice, -1, true), { status: "off" });
});

test("staff calls: camelCase body without payload wrapper; settings save guards and conflict", async () => {
  const calls = [];
  const invoke = answer => async body => { calls.push(body); return answer; };
  assert.equal((await readStaffNotifications(invoke({ data: list({ items: [item({ kind: "teach.tomorrow", has_link: false })] }), code: "" }))).status, "ok");
  assert.deepEqual(calls.pop(), { action: "notify_list", limit: 30 });
  await readStaffNotifications(invoke({ data: list(), code: "" }), { at: "2027-01-20T03:00:00+00:00", id: N1 });
  assert.deepEqual(calls.pop(), { action: "notify_list", limit: 30, beforeAt: "2027-01-20T03:00:00+00:00", beforeId: N1 });
  for (const code of ["feature_disabled", "live_classes_unavailable"]) assert.deepEqual(await readStaffNotifications(invoke({ data: null, code })), { status: "off" });
  for (const code of ["staff_required", "actor_required", "account_blocked", "notify_access_denied", "owner_required"]) {
    assert.deepEqual(await readStaffNotifications(invoke({ data: null, code })), { status: "forbidden" }, code); // never "Owner đang tắt" (review L8)
    assert.deepEqual(await readStaffUnread(invoke({ data: null, code })), { status: "off" }, code);
  }
  assert.deepEqual(await readStaffNotifications(invoke({ data: null, code: "network" })), { status: "unavailable" });
  assert.deepEqual(await readStaffUnread(invoke({ data: { enabled: true, unread: 3, folded_unread: 0 }, code: "" })), { status: "ok", unread: 3, foldedUnread: 0 });
  assert.equal(await markStaffRead(invoke({ data: { ok: true, marked: 1 }, code: "" }), { ids: [N1], all: false }), true);
  assert.deepEqual(calls.pop(), { action: "notify_mark_read", ids: [N1] });
  assert.equal(await markStaffRead(invoke({ data: { ok: true, marked: 3 }, code: "" }), { ids: [], all: true }), true);
  assert.deepEqual(calls.pop(), { action: "notify_mark_read", all: true });
  assert.equal(await markStaffRead(invoke({ data: null, code: "feature_disabled" }), { ids: [N1], all: false }), false);

  const settings = { in_app_enabled: true, enabled_at: "2026-12-12T03:00:00+00:00", consent_version: "notifications-review-0.2", in_app_daily_per_user: 10, revision: 3,
    updated_at: "2026-12-12T03:00:00+00:00", live_enabled: true };
  assert.equal((await readNotifySettings(invoke({ data: settings, code: "" }))).status, "ok");
  assert.deepEqual(await readNotifySettings(invoke({ data: null, code: "owner_required" })), { status: "forbidden" });
  const next = { inAppEnabled: true, inAppDailyPerUser: 10, consentVersion: "notifications-review-0.2" };
  assert.equal((await saveNotifySettings(invoke({ data: settings, code: "" }), next, 2)).status, "ok");
  assert.deepEqual(calls.pop(), { action: "notify_settings_set", inAppEnabled: true, consentVersion: "notifications-review-0.2", inAppDailyPerUser: 10, expectedRevision: 2 });
  assert.deepEqual(await saveNotifySettings(invoke({ data: null, code: "stale_revision" }), next, 2), { status: "stale" });
  const before = calls.length;
  for (const bad of [{ ...next, inAppDailyPerUser: 0 }, { ...next, inAppDailyPerUser: 51 }, { ...next, consentVersion: "X" }]) {
    assert.deepEqual(await saveNotifySettings(invoke({ data: settings, code: "" }), bad, 2), { status: "invalid" });
  }
  assert.equal(calls.length, before, "invalid input is never sent");
});

test("texts: board wording, Vietnam time, no meeting link, no exclamation marks", () => {
  const moved = learnerText(parsed(item()));
  assert.equal(moved.title, "Buổi 4 đổi sang Thứ Sáu 22/1, 19:30");
  assert.equal(moved.pill, "Đã dời");
  assert.match(moved.meta, /giờ Việt Nam/);
  assert.equal(learnerText(parsed(item({ kind: "class.session_cancelled", payload: { seq: 5, starts_at: "2027-01-26T12:30:00+00:00", late_notice: false } }))).title,
    "Buổi 5 (Thứ Ba 26/1) đã hủy");
  assert.equal(learnerText(parsed(item({ kind: "class.reminder_day", payload: { seq: 3, starts_at: "2027-01-21T12:30:00+00:00", duration_minutes: 60 } }))).title,
    "Ngày mai 19:30 có Buổi 3");
  assert.equal(learnerText(parsed(item({ kind: "class.access_ending", payload: { valid_until: "2027-03-12T16:59:59+00:00", window: "7d" } }))).meta,
    "Đến 12/3. Lịch đã qua vẫn xem được");
  assert.equal(learnerText(parsed(item({ kind: "class.enrolled", payload: {} }))).title, "Bạn đã được ghi danh Đợt 1 · Lưng nhẹ");
  assert.equal(learnerText(parsed(item({ kind: "class.cohort_changed", payload: { change: "cancelled" } }))).pill, "Đợt đã hủy");
  // Missing parameters never print "undefined".
  assert.doesNotMatch(learnerText(parsed(item({ payload: {} }))).title, /undefined|NaN/);
  const missing = staffText(parsed(item({ kind: "teach.tomorrow", payload: { seq: 3, starts_at: "2027-01-21T12:30:00+00:00", duration_minutes: 60 }, has_link: false })));
  assert.equal(missing.title, "Ngày mai 19:30 có Buổi 3 · chưa có link phòng học");
  assert.equal(missing.action, "add_link");
  assert.equal(staffText(parsed(item({ kind: "teach.tomorrow", payload: { seq: 2, starts_at: "2027-01-21T12:30:00+00:00" }, has_link: true }))).pill, "Sẵn sàng");
  assert.equal(staffText(parsed(item({ kind: "teach.changed_by_owner", payload: { change: "moved", seq: 6, starts_at_after: "2027-01-30T02:00:00+00:00" } }))).title,
    "Owner đã dời Buổi 6 sang Thứ Bảy 30/1, 09:00");
  assert.equal(staffText(parsed(item({ kind: "teach.learner_joined", payload: {}, learner_name: null, enrolled_count: 4 }))).meta,
    "1 người chưa cho phép chia sẻ tên · nay 4 người");
  for (const kind of notifyKinds) {
    for (const text of [learnerText(parsed(item({ kind, payload: {} }))), staffText(parsed(item({ kind, payload: {} })))]) {
      assert.doesNotMatch(`${text.title} ${text.meta}`, /!|undefined|NaN|https?:/, kind);
    }
  }
});

test("time labels, grouping, folded row, bell label and the daily limit field", () => {
  const now = Date.parse("2027-01-20T03:10:00Z");
  assert.equal(whenLabel("2027-01-20T03:00:00Z", now), "10 phút trước");
  assert.equal(whenLabel("2027-01-19T18:00:00Z", now), "hôm nay"); // 01:00 on 20/1 in Vietnam
  assert.equal(whenLabel("2027-01-19T16:00:00Z", now), "19/1");    // 23:00 on 19/1 in Vietnam
  assert.equal(weekdayDayVN("2027-01-22T12:30:00Z"), "Thứ Sáu 22/1");
  const a = parsed(item()), b = { ...a, id: N2, read: true };
  assert.deepEqual(groupItems([a, b]), { fresh: [a], earlier: [b] });
  assert.equal(foldedText({ day: "2027-01-19", count: 4, unread: 4 }).title, "Và 4 thay đổi khác · 19/1");
  assert.equal(bellLabel(3), "Thông báo, 3 mới");
  assert.equal(bellLabel(0), "Thông báo");
  assert.equal(parseDailyLimit("10"), 10);
  for (const bad of ["0", "51", "1.5", "", "abc", "-1"]) assert.equal(parseDailyLimit(bad), null, bad);
});

test("consent: the reminders purpose records the version the server requires", () => {
  const data = readFileSync(new URL("../src/backend/learnerData.ts", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/20261210105531_lc1a_notifications.sql", import.meta.url), "utf8");
  const server = migration.match(/consent_version text not null default '([^']+)'/)[1];
  assert.match(data, new RegExp(`notifications: "${server.replace(/\./g, "\\.")}"`));
  const prototype = readFileSync(new URL("../src/Prototype.tsx", import.meta.url), "utf8");
  assert.match(prototype, /notificationEnabled: hasCurrentConsentForPurpose\("notifications", data\.consents, data\.consentPolicyVersions\)/);
});

test("client source stays iOS 15 safe, stores nothing and stays web only", () => {
  const files = ["src/backend/notificationsClient.ts", "src/notifications/notifyView.ts", "src/notifications/notifyApi.ts", "src/notifications/NotificationsScreen.tsx",
    "src/notifications/NotificationBell.tsx", "src/notifications/ClassReminderPrefs.tsx", "src/staff/StaffNotificationsPanel.tsx", "src/staff/NotifySettingsPanel.tsx", "src/notifications/readSignal.ts", "src/notifications/notifyDevice.ts"];
  for (const file of files) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const banned of [/\.at\(/, /structuredClone/, /crypto\.randomUUID/, /\(\?<[=!]/, /localStorage|sessionStorage|indexedDB/, /console\.(log|info|warn|error)\(/,
      /findLast|toSorted|AbortSignal\.timeout/]) {
      assert.equal(banned.test(source), false, `${file}: ${banned}`);
    }
  }
  for (const sheet of ["src/notifications/notifications.css", "src/staff/staff-notifications.css"]) {
    const css = readFileSync(new URL(`../${sheet}`, import.meta.url), "utf8");
    for (const banned of [/:has\(/, /@container/, /color-mix/, /@layer/, /\bdvh\b|\bsvh\b/]) assert.equal(banned.test(css), false, `${sheet}: ${banned}`);
  }
  // The notifications device guard stays the live-class guard (web only, backend configured).
  const guard = /return backendConfigured && !Capacitor\.isNativePlatform\(\);/;
  assert.match(readFileSync(new URL("../src/notifications/notifyDevice.ts", import.meta.url), "utf8"), guard);
  assert.match(readFileSync(new URL("../src/classes/liveApi.ts", import.meta.url), "utf8"), guard);
  const api = readFileSync(new URL("../src/notifications/notifyApi.ts", import.meta.url), "utf8");
  for (const name of ["readUnread", "readList", "markRead", "readPrefs", "savePrefs"]) {
    const body = api.slice(api.indexOf(`function ${name}`));
    assert.match(body.split("\n").slice(0, 2).join("\n"), /if \(!notificationsOnThisDevice\(\)/, name);
  }
});

test("mark plan (review L4 + round 2 A): only unread items on screen, by id; all only from a first answer holding every unread item", () => {
  const shown = (id, read) => ({ id, read });
  const folded = [{ day: "2027-01-19", count: 4, unread: 2 }];
  assert.deepEqual(markReadPlan([shown(N1, false), shown(N2, true)], [], 1), { ids: [N1], all: false });
  assert.deepEqual(markReadPlan([shown(N1, false), shown(N1, false)], [], 1), { ids: [N1], all: false });
  assert.deepEqual(markReadPlan([shown(N1, false)], folded, 2), { ids: [N1], all: false }, "an unread item is on an unseen page: never all");
  assert.deepEqual(markReadPlan([shown(N1, false)], folded, 1).all, true, "first answer holds every unread item");
  assert.deepEqual(markReadPlan([shown(N1, true)], folded, 0).all, true, "next opening: nothing unread left on the pages, folded rows go");
  assert.deepEqual(markReadPlan([shown(N1, false)], folded, null), { ids: [N1], all: false }, "an older page never sends all");
  assert.deepEqual(markReadPlan([shown(N1, true)], [{ ...folded[0], unread: 0 }], 0), { ids: [], all: false });
  assert.deepEqual(markReadPlan([shown(N1, false), shown(N2, false)], [], 2, new Set([N1])), { ids: [N2], all: false }, "already sent ids are skipped");
});
