import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  LIVE_FUNCTION, parseLiveOverview, parseMeetingLink, readLiveOverview, requestMeetingLink, safeMeetingUrl, supabaseLiveInvoke, timeMs,
} from "../src/backend/liveClassesClient.ts";
import {
  clockVN, dayMonthVN, joinPhase, nextSession, opensAtIso, sessionCounts, sessionTimeInline, sessionTimeVN, visibleLiveEntitlements,
} from "../src/classes/liveView.ts";

// LC0 learner client (plans/done/2026-12-11-lc0-ui-learner.md). Pure functions with an injected invoke; fictional data, no network.
// This proves the client's parsing and state mapping only, not the real Edge function, RLS or quota.
const COHORT = "c0000000-0000-4000-8000-000000000001";
const S1 = "50000000-0000-4000-8000-000000000001";
const S2 = "50000000-0000-4000-8000-000000000002";
const E1 = "e0000000-0000-4000-8000-000000000001";
const session = (over = {}) => ({ id: S1, cohort_id: COHORT, seq: 1, starts_at: "2027-01-12T12:30:00+00:00", duration_minutes: 60,
  status: "scheduled", has_link: true, ...over });
const cohort = (over = {}) => ({ title: "Lớp nhóm buổi tối", kind: "group", status: "active", timezone: "Asia/Ho_Chi_Minh",
  teacher_name: "Giảng viên A", sessions: [session(), session({ id: S2, seq: 2, starts_at: "2027-01-14T12:30:00+00:00", has_link: false })], ...over });
const entitlement = (over = {}) => ({ id: E1, subject_kind: "cohort", course_item_id: null, cohort_id: COHORT,
  valid_from: "2027-01-01T00:00:00.123456+00:00", valid_until: "2027-02-28T16:59:59+00:00", state: "active", cohort: cohort(), ...over });
const overview = (over = {}) => ({ enabled: true, link_window: { open_before_minutes: 15, close_after_minutes: 30 }, entitlements: [entitlement()], ...over });
const WINDOW = { openBeforeMinutes: 15, closeAfterMinutes: 30 };

test("overview parser: the contract shape only; one bad row drops the whole answer", () => {
  const parsed = parseLiveOverview(overview());
  assert.equal(parsed.enabled, true);
  assert.deepEqual(parsed.window, WINDOW);
  assert.equal(parsed.entitlements.length, 1);
  assert.equal(parsed.entitlements[0].cohort.teacherName, "Giảng viên A");
  assert.deepEqual(parsed.entitlements[0].cohort.sessions.map(s => [s.id, s.hasLink]), [[S1, true], [S2, false]]);
  assert.deepEqual(parseLiveOverview({ enabled: false, entitlements: [] }), { enabled: false });
  assert.equal(parseLiveOverview(overview({ entitlements: [entitlement({ state: "expired", cohort: null })] })).entitlements[0].cohort, null);
  assert.equal(parseLiveOverview(overview({ entitlements: [entitlement({ cohort: cohort({ teacher_name: null }) })] })).entitlements[0].cohort.teacherName, null);
  for (const bad of [null, [], "x", { enabled: "yes", entitlements: [] }, { enabled: true, entitlements: [] }, overview({ link_window: { open_before_minutes: -1, close_after_minutes: 30 } }),
    overview({ entitlements: {} }), overview({ entitlements: [entitlement({ id: "x" })] }), overview({ entitlements: [entitlement({ state: "paused" })] }),
    overview({ entitlements: [entitlement({ subject_kind: "bundle" })] }), overview({ entitlements: [entitlement({ valid_from: "soon" })] }),
    overview({ entitlements: [entitlement({ cohort: cohort({ kind: "solo" }) })] }), overview({ entitlements: [entitlement({ cohort: cohort({ title: " " }) })] }),
    overview({ entitlements: [entitlement({ cohort: cohort({ sessions: [session({ status: "moved" })] }) })] }),
    overview({ entitlements: [entitlement({ cohort: cohort({ sessions: [session({ has_link: "yes" })] }) })] }),
    overview({ entitlements: [entitlement({ cohort: cohort({ sessions: [session({ cohort_id: "c0000000-0000-4000-8000-000000000002" })] }) })] }),
    overview({ entitlements: [entitlement({ cohort_id: null })] }), overview({ entitlements: [entitlement({ cohort: cohort({ sessions: [session({ duration_minutes: 0 })] }) })] }),
    overview({ entitlements: Array.from({ length: 101 }, () => entitlement()) })]) {
    assert.equal(parseLiveOverview(bad), null, JSON.stringify(bad).slice(0, 160));
  }
});

test("a session's link is never part of the overview, even if a server sent one", () => {
  const parsed = parseLiveOverview(overview({ entitlements: [entitlement({ cohort: cohort({ sessions: [session({ meeting_url: "https://meet.example.test/abc" })] }) })] }));
  assert.equal(JSON.stringify(parsed).includes("meet.example.test"), false);
});

test("meeting link: https with a host only, no credentials; the session id must match the request", () => {
  assert.equal(safeMeetingUrl("https://meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij");
  for (const bad of ["http://meet.google.com/x", "javascript:alert(1)", "https://user:pw@meet.example.test/x", "https://", "meet.google.com/x", 42, null, "https://" + "a".repeat(2100)]) {
    assert.equal(safeMeetingUrl(bad), null, String(bad).slice(0, 40));
  }
  const body = { session_id: S1, starts_at: "2027-01-12T12:30:00+00:00", duration_minutes: 60, opens_at: "2027-01-12T12:15:00+00:00",
    closes_at: "2027-01-12T14:00:00+00:00", meeting_url: "https://meet.google.com/abc-defg-hij" };
  assert.equal(parseMeetingLink(body, S1).meetingUrl, "https://meet.google.com/abc-defg-hij");
  assert.equal(parseMeetingLink(body, S2), null);
  assert.equal(parseMeetingLink({ ...body, meeting_url: "http://meet.google.com/x" }, S1), null);
  assert.equal(parseMeetingLink({ ...body, opens_at: null }, S1), null);
});

function fakeInvoke(answer) {
  const calls = [];
  const invoke = async body => { calls.push(body); if (answer instanceof Error) throw answer; return answer; };
  return { calls, invoke };
}

test("reading the overview: one call with an empty payload; off and refusals hide, failures are retryable", async () => {
  const ok = fakeInvoke({ status: 200, body: { result: overview() } });
  const read = await readLiveOverview(ok.invoke);
  assert.equal(read.status, "ok");
  assert.deepEqual(ok.calls, [{ action: "live_my_entitlements", payload: {} }]);
  assert.deepEqual(await readLiveOverview(fakeInvoke({ status: 200, body: { result: { enabled: false, entitlements: [] } } }).invoke), { status: "off" });
  for (const [status, error] of [[404, "live_classes_unavailable"], [404, "collaboration_unavailable"], [401, "authentication_required"], [403, "account_blocked"], [403, "live_access_denied"]]) {
    assert.deepEqual(await readLiveOverview(fakeInvoke({ status, body: { error } }).invoke), { status: "off" }, `${status} ${error}`);
  }
  for (const answer of [{ status: 0, body: null }, { status: 503, body: { error: "live_unavailable" } }, { status: 500, body: null }, { status: 200, body: { result: { enabled: true } } }, { status: 200, body: null }, new Error("offline")]) {
    assert.deepEqual(await readLiveOverview(fakeInvoke(answer).invoke), { status: "unavailable" });
  }
});

test("asking for the meeting link maps every server answer to a learner state", async () => {
  const link = { session_id: S1, starts_at: "2027-01-12T12:30:00+00:00", duration_minutes: 60, opens_at: "2027-01-12T12:15:00+00:00",
    closes_at: "2027-01-12T14:00:00+00:00", meeting_url: "https://meet.google.com/abc-defg-hij" };
  const ok = fakeInvoke({ status: 200, body: { result: link } });
  const opened = await requestMeetingLink(ok.invoke, S1);
  assert.equal(opened.kind, "open");
  assert.equal(opened.link.meetingUrl, link.meeting_url);
  assert.deepEqual(ok.calls, [{ action: "live_meeting_link", payload: { session_id: S1 } }]);
  const cases = [
    [{ status: 409, body: { error: "meeting_link_not_open", session_id: S1, opens_at: "2027-01-12T12:15:00+00:00", closes_at: "2027-01-12T14:00:00+00:00" } }, { kind: "not_open", opensAt: "2027-01-12T12:15:00+00:00" }],
    [{ status: 409, body: { error: "meeting_link_not_open" } }, { kind: "not_open", opensAt: null }],
    [{ status: 409, body: { error: "meeting_link_closed", session_id: S1 } }, { kind: "ended" }],
    [{ status: 409, body: { error: "session_closed" } }, { kind: "ended" }],
    [{ status: 409, body: { error: "meeting_link_missing" } }, { kind: "missing" }],
    [{ status: 403, body: { error: "meeting_link_not_allowed" } }, { kind: "not_allowed" }],
    [{ status: 403, body: { error: "live_access_denied" } }, { kind: "not_allowed" }],
    [{ status: 403, body: { error: "account_blocked" } }, { kind: "not_allowed" }],
    [{ status: 403, body: { error: "mfa_required" } }, { kind: "two_step" }],
    [{ status: 403, body: { error: "mfa_enrollment_required" } }, { kind: "two_step" }],
    [{ status: 403, body: { error: "feature_disabled" } }, { kind: "off" }],
    [{ status: 404, body: { error: "live_classes_unavailable" } }, { kind: "off" }],
    [{ status: 429, body: { error: "link_limit_reached" } }, { kind: "rate_limited" }],
    [{ status: 401, body: { error: "authentication_required" } }, { kind: "signed_out" }],
    [{ status: 503, body: { error: "live_unavailable" } }, { kind: "network" }],
    [{ status: 0, body: null }, { kind: "network" }],
    [{ status: 200, body: { result: { ...link, meeting_url: "javascript:alert(1)" } } }, { kind: "network" }],
    [{ status: 200, body: { result: { ...link, session_id: S2 } } }, { kind: "network" }],
    [new Error("offline"), { kind: "network" }],
  ];
  for (const [answer, expected] of cases) assert.deepEqual(await requestMeetingLink(fakeInvoke(answer).invoke, S1), expected, JSON.stringify(answer));
  const refused = fakeInvoke({ status: 200, body: { result: link } });
  assert.deepEqual(await requestMeetingLink(refused.invoke, "not-a-uuid"), { kind: "not_allowed" });
  assert.equal(refused.calls.length, 0, "a malformed id never reaches the server (and never spends quota)");
});

test("the supabase adapter calls teacher-collaboration and reads the error body", async () => {
  const sent = [];
  const client = { functions: { invoke: async (name, options) => { sent.push([name, options]); return { data: null, error: { context: new Response(JSON.stringify({ error: "link_limit_reached" }), { status: 429 }) } }; } } };
  assert.deepEqual(await supabaseLiveInvoke(client)({ action: "live_meeting_link", payload: { session_id: S1 } }), { status: 429, body: { error: "link_limit_reached" } });
  assert.deepEqual(sent, [[LIVE_FUNCTION, { body: { action: "live_meeting_link", payload: { session_id: S1 } } }]]);
  const offline = { functions: { invoke: async () => { throw new Error("fetch failed"); } } };
  assert.deepEqual(await supabaseLiveInvoke(offline)({ action: "live_my_entitlements", payload: {} }), { status: 0, body: null });
});

test("Vietnam time labels do not depend on the device time zone", () => {
  assert.equal(clockVN("2027-01-12T12:30:00+00:00"), "19:30");
  assert.equal(dayMonthVN("2027-02-28T16:59:59+00:00"), "28/2");
  assert.equal(dayMonthVN("2027-02-28T17:00:00+00:00"), "1/3");
  assert.equal(sessionTimeVN("2027-01-12T12:30:00+00:00"), "Thứ Ba 12/1 · 19:30");
  assert.equal(sessionTimeInline("2027-01-14T12:30:00.000000+00:00"), "thứ Năm 14/1 · 19:30");
  assert.equal(sessionTimeVN("2027-01-16T17:05:00Z"), "Chủ Nhật 17/1 · 00:05");
  assert.equal(clockVN("soon"), "");
  assert.equal(Number.isNaN(timeMs("2027-01-12")), true);
});

test("the join window mirrors the server rule: 15 minutes before to 30 minutes after the end", () => {
  const s = parseLiveOverview(overview()).entitlements[0].cohort.sessions[0];
  const start = Date.parse("2027-01-12T12:30:00Z");
  assert.equal(joinPhase(s, WINDOW, start - 16 * 60_000), "before");
  assert.equal(joinPhase(s, WINDOW, start - 15 * 60_000), "open");
  assert.equal(joinPhase(s, WINDOW, start + 90 * 60_000), "open");
  assert.equal(joinPhase(s, WINDOW, start + 90 * 60_000 + 1), "after");
  assert.equal(joinPhase({ ...s, status: "held" }, WINDOW, start), "after");
  assert.equal(joinPhase({ ...s, status: "cancelled" }, WINDOW, start), "after");
  assert.equal(clockVN(opensAtIso(s, WINDOW)), "19:15");
});

test("next session, counts and which rights are shown", () => {
  const sessions = parseLiveOverview(overview()).entitlements[0].cohort.sessions;
  const start = Date.parse("2027-01-12T12:30:00Z");
  assert.equal(nextSession(sessions, WINDOW, start - 86_400_000).id, S1);
  assert.equal(nextSession(sessions, WINDOW, start + 2 * 3_600_000).id, S2);
  assert.equal(nextSession([{ ...sessions[0], status: "cancelled" }, sessions[1]], WINDOW, start).id, S2);
  assert.equal(nextSession(sessions, WINDOW, Date.parse("2027-02-01T00:00:00Z")), null);
  assert.deepEqual(sessionCounts([{ ...sessions[0], status: "held" }, sessions[1], { ...sessions[1], status: "cancelled" }]), { held: 1, total: 2 });
  const rows = parseLiveOverview(overview({ entitlements: [
    entitlement(), entitlement({ id: "e0000000-0000-4000-8000-000000000002", state: "expired", cohort: null }),
    entitlement({ id: "e0000000-0000-4000-8000-000000000003", state: "revoked", cohort: null }),
    entitlement({ id: "e0000000-0000-4000-8000-000000000004", subject_kind: "course", cohort_id: null, cohort: null, course_item_id: "x" }),
  ] })).entitlements;
  assert.deepEqual(visibleLiveEntitlements(rows).map(row => row.state), ["active", "expired"]);
});

test("client source stays iOS 15 safe and never stores the link", () => {
  for (const file of ["src/backend/liveClassesClient.ts", "src/classes/liveView.ts", "src/classes/liveApi.ts", "src/classes/LiveClasses.tsx"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const banned of [/\.at\(/, /structuredClone/, /crypto\.randomUUID/, /\(\?<[=!]/, /localStorage|sessionStorage|indexedDB/, /console\.(log|info|warn|error)\(/]) {
      assert.equal(banned.test(source), false, `${file}: ${banned}`);
    }
  }
});

// Static check only (the Android/iOS build itself is not run here): every live-class call goes through the web-only guard.
test("live classes stay web only: both calls check the native guard first", () => {
  const source = readFileSync(new URL("../src/classes/liveApi.ts", import.meta.url), "utf8");
  assert.match(source, /return backendConfigured && !Capacitor\.isNativePlatform\(\);/);
  for (const name of ["readLiveClasses", "readMeetingLink"]) {
    const body = source.slice(source.indexOf(`function ${name}`));
    assert.match(body.split("\n").slice(0, 3).join("\n"), /if \(!liveClassesOnThisDevice\(\)\) return/, name);
  }
  const screen = readFileSync(new URL("../src/classes/MyClassesScreen.tsx", import.meta.url), "utf8");
  assert.match(screen, /if \(liveClassesOnThisDevice\(\)\) \{\s*setLive\(null\);\s*void readLiveClasses/);
  const profile = readFileSync(new URL("../src/screens/account/ProfileScreen.tsx", import.meta.url), "utf8");
  assert.match(profile, /if \(!liveClassesOnThisDevice\(\)\) return;\s*const \[result/);
});
