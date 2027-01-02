import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

// LC0 learner live classes on the web, against the isolated .invalid backend with fictional data. It exercises what the screen
// shows and which calls it makes; it is not evidence about the real Edge Function, the database switch, RLS or a real meeting room.
const origin = "https://mcy-playwright.invalid";
const endpoint = `${origin}/functions/v1/teacher-collaboration`;
const key = "sb-mcy-playwright-auth-token";
const A = "44444444-4444-4444-8444-444444444444";
const session = {
  access_token: "fictional-live-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "live-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const MEETING = "https://meet.example.test/abc-defg-hij";
const G = "c0000000-0000-4000-8000-000000000001", P = "c0000000-0000-4000-8000-000000000002";
const G1 = "d0000000-0000-4000-8000-000000000001", G2 = "d0000000-0000-4000-8000-000000000002", G3 = "d0000000-0000-4000-8000-000000000003";
const P1 = "d0000000-0000-4000-8000-000000000011";
const minutes = (value: number) => new Date(Date.now() + value * 60_000).toISOString();
const vnClock = (iso: string) => { const date = new Date(Date.parse(iso) + 7 * 3_600_000); return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`; };
const vnDay = (iso: string) => { const date = new Date(Date.parse(iso) + 7 * 3_600_000); return `${date.getUTCDate()}/${date.getUTCMonth() + 1}`; };

function overview(groupLink = true) {
  const until = minutes(60 * 24 * 40), expiredAt = minutes(-60 * 24 * 10);
  return {
    enabled: true, link_window: { open_before_minutes: 15, close_after_minutes: 30 },
    entitlements: [
      { id: "e0000000-0000-4000-8000-000000000001", subject_kind: "cohort", course_item_id: null, cohort_id: G, valid_from: minutes(-60 * 24 * 20), valid_until: until, state: "active",
        cohort: { title: "Hơi thở và lưng nhẹ buổi tối", kind: "group", status: "active", timezone: "Asia/Ho_Chi_Minh", teacher_name: "Giảng viên A", sessions: [
          { id: G1, cohort_id: G, seq: 1, starts_at: minutes(-60 * 24 * 2), duration_minutes: 60, status: "held", has_link: true },
          { id: G2, cohort_id: G, seq: 2, starts_at: minutes(-5), duration_minutes: 60, status: "scheduled", has_link: groupLink },
          { id: G3, cohort_id: G, seq: 3, starts_at: minutes(60 * 24 * 2), duration_minutes: 60, status: "scheduled", has_link: false },
        ] } },
      { id: "e0000000-0000-4000-8000-000000000002", subject_kind: "cohort", course_item_id: null, cohort_id: P, valid_from: minutes(-60 * 24 * 5), valid_until: until, state: "active",
        cohort: { title: "Tập riêng cùng giảng viên A", kind: "pt_1_1", status: "active", timezone: "Asia/Ho_Chi_Minh", teacher_name: "Giảng viên A", sessions: [
          { id: P1, cohort_id: P, seq: 1, starts_at: minutes(60 * 24), duration_minutes: 45, status: "scheduled", has_link: true },
        ] } },
      { id: "e0000000-0000-4000-8000-000000000003", subject_kind: "cohort", course_item_id: null, cohort_id: "c0000000-0000-4000-8000-000000000003", valid_from: minutes(-60 * 24 * 60), valid_until: expiredAt, state: "expired", cohort: null },
      { id: "e0000000-0000-4000-8000-000000000004", subject_kind: "cohort", course_item_id: null, cohort_id: "c0000000-0000-4000-8000-000000000004", valid_from: minutes(-60 * 24 * 60), valid_until: null, state: "revoked", cohort: null },
    ],
  };
}
function link(sessionId: string) {
  const starts = minutes(-5);
  return { session_id: sessionId, starts_at: starts, duration_minutes: 60, opens_at: minutes(-20), closes_at: minutes(85), meeting_url: MEETING };
}

type Body = { action: string; payload: Record<string, unknown> };
type Handler = (body: Body, route: Route) => Promise<unknown>;
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, json: body });
async function backend(page: Page, handler: Handler) {
  const calls: Body[] = [];
  const notify: Body[] = [];
  const unexpected: string[] = [];
  await page.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value)); }, { key, value: session });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Live A", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    if (pathname.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (request.url() === endpoint) {
      expect(request.headers().authorization).toBe("Bearer fictional-live-a");
      const body = request.postDataJSON() as Body;
      expect(Object.keys(body).sort()).toEqual(["action", "payload"]);
      // LC1a bell on Cá nhân (tests/notifications-ui.spec.ts covers it): answered as switched off and kept out of the live-class calls.
      if (String(body.action).startsWith("notify_")) { notify.push(body); return reply(route, 200, { result: { enabled: false, unread: 0, folded_unread: 0 } }); }
      calls.push(body);
      // This account has no teacher-feedback class; only the live-class answers vary per test.
      if (body.action === "workspace") return reply(route, 403, { error: "collaboration_access_denied" });
      return handler(body, route);
    }
    if (pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  return { calls, notify, unexpected, actions: () => calls.map(call => call.action) };
}
async function openProfile(page: Page) {
  await page.goto("/?mode=web");
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.locator(".mcy-account-home h1")).toHaveText("Chào, Live A.");
}
async function openGroupClass(page: Page) {
  await openProfile(page);
  await page.getByRole("button", { name: /Lớp của tôi/ }).click();
  await page.locator(".mcy-lc-card", { hasText: "Hơi thở và lưng nhẹ buổi tối" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hơi thở và lưng nhẹ buổi tối" })).toBeVisible();
}

test("with the live switch off, or the function closed, nothing new appears and no link is ever asked", async ({ page }) => {
  for (const answer of [
    { status: 200, body: { result: { enabled: false, entitlements: [] } } },
    { status: 404, body: { error: "live_classes_unavailable" } },
    { status: 404, body: { error: "collaboration_unavailable" } },
    { status: 403, body: { error: "live_access_denied" } },
  ]) {
    const fixture = await backend(page, (_body, route) => reply(route, answer.status, answer.body));
    await openProfile(page);
    await expect(page.getByRole("button", { name: /Bảo mật tài khoản/ })).toBeVisible();
    await expect.poll(() => fixture.actions().sort()).toEqual(["live_my_entitlements", "workspace"]);
    await expect(page.getByRole("button", { name: /Lớp của tôi/ })).toHaveCount(0);
    await expect(page.getByTestId("account-code-card")).toHaveCount(0);
    expect(fixture.calls.find(call => call.action === "live_my_entitlements")?.payload).toEqual({});
    expect(fixture.unexpected).toEqual([]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.goto("about:blank");
  }
});

test("an enrolled learner sees the class cards, the schedule in Vietnam time, and gets the room link only on a tap inside the window", async ({ page }) => {
  const fixture = await backend(page, (body, route) => body.action === "live_my_entitlements"
    ? reply(route, 200, { result: overview() })
    : body.action === "live_meeting_link" ? reply(route, 200, { result: link(String(body.payload.session_id)) }) : reply(route, 400, { error: "invalid_collaboration_request" }));
  await openProfile(page);
  await expect(page.getByRole("button", { name: /Lớp của tôi/ })).toContainText("3 lớp · lịch học và nhận xét");
  await page.getByRole("button", { name: /Lớp của tôi/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Lịch học và nhận xét" })).toBeVisible();
  await expect(page.locator(".mcy-mc-page > .mcy-section-label")).toHaveText(["LỚP TRỰC TUYẾN"]);
  const cards = page.locator(".mcy-lc-card");
  await expect(cards).toHaveCount(3);   // the revoked right is not shown
  await expect(cards.nth(0)).toContainText("LỚP NHÓM");
  await expect(cards.nth(0)).toContainText("Đang học");
  await expect(cards.nth(0)).toContainText("Buổi tới: ");
  await expect(cards.nth(0)).toContainText("Đã học 1/3 buổi · quyền học đến");
  await expect(cards.nth(1)).toContainText("PT 1 KÈM 1");
  await expect(cards.nth(1)).toContainText("Đã dùng 0/1 buổi · dùng đến");
  await expect(cards.nth(2)).toContainText("Đã hết hạn");
  await expect(cards.nth(2)).toContainText(`Quyền học đã hết ngày ${vnDay(overview().entitlements[2].valid_until!)}`);
  await expect(page.getByText("Tài khoản này chưa có lớp nào được kết nối.")).toHaveCount(0);
  await page.screenshot({ path: "test-results/lc0-learner-my-classes.png" });

  await cards.nth(0).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hơi thở và lưng nhẹ buổi tối" })).toBeVisible();
  await expect(page.locator(".mcy-lc-meta")).toContainText("Giảng viên A · quyền học đến");
  await expect(page.locator(".mcy-lc-meta")).toContainText("giờ Việt Nam");
  const rows = page.getByRole("list", { name: "Các buổi học" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Buổi 1");
  await expect(rows.nth(0)).toContainText("Đã học");
  await expect(rows.nth(1)).toContainText("Đã lên lịch");
  expect(fixture.actions()).not.toContain("live_meeting_link");

  await page.getByRole("button", { name: "Vào phòng học", exact: true }).click();
  const room = page.getByRole("link", { name: "Mở phòng học" });
  await expect(room).toHaveAttribute("href", MEETING);
  await expect(room).toHaveAttribute("target", "_blank");
  await expect(room).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByText("đừng chia sẻ", { exact: false })).toBeVisible();
  await page.screenshot({ path: "test-results/lc0-learner-class-open.png" });
  expect(fixture.calls.filter(call => call.action === "live_meeting_link")).toEqual([{ action: "live_meeting_link", payload: { session_id: G2 } }]);
  // The link is never written to the device.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain("meet.example.test");
  expect(fixture.unexpected).toEqual([]);
});

test("before the window the button says when it opens and asks nothing; without a room link it says so", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });   // narrow phone browser
  const fixture = await backend(page, (body, route) => body.action === "live_my_entitlements" ? reply(route, 200, { result: overview(false) }) : reply(route, 500, {}));
  await openProfile(page);
  await page.getByRole("button", { name: /Lớp của tôi/ }).click();
  await page.locator(".mcy-lc-card", { hasText: "Tập riêng cùng giảng viên A" }).click();
  await expect(page.getByText("Đã dùng 0/1 buổi · dùng đến", { exact: false })).toBeVisible();
  const opens = vnClock(new Date(Date.parse(overview().entitlements[1].cohort!.sessions[0].starts_at) - 15 * 60_000).toISOString());
  const waiting = page.getByRole("button", { name: `Vào phòng học · mở lúc ${opens}` });
  await expect(waiting).toBeDisabled();
  await expect(page.getByText("Nút mở từ 15 phút trước giờ học đến 30 phút sau khi buổi kết thúc.")).toBeVisible();
  await expect(page.getByText("Đã hẹn", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/lc0-learner-pt-before.png" });

  await page.getByRole("button", { name: "← Tất cả lớp" }).click();
  await page.locator(".mcy-lc-card", { hasText: "Hơi thở và lưng nhẹ buổi tối" }).click();
  await expect(page.getByRole("button", { name: "Vào phòng học", exact: true })).toBeDisabled();
  await expect(page.getByText("Giảng viên chưa gắn link phòng học cho buổi này.")).toBeVisible();
  expect(fixture.actions()).not.toContain("live_meeting_link");
  expect(fixture.unexpected).toEqual([]);
});

test("every refusal from the server becomes plain text and the learner can tap again", async ({ page }) => {
  const answers: ((route: Route) => Promise<unknown>)[] = [
    route => reply(route, 429, { error: "link_limit_reached" }),
    route => reply(route, 403, { error: "meeting_link_not_allowed" }),
    route => reply(route, 409, { error: "meeting_link_closed", session_id: G2, opens_at: minutes(-20), closes_at: minutes(-1) }),
    route => reply(route, 404, { error: "live_classes_unavailable" }),
    route => route.abort("failed"),
  ];
  const fixture = await backend(page, (body, route) => body.action === "live_my_entitlements" ? reply(route, 200, { result: overview() }) : answers.shift()!(route));
  await openGroupClass(page);
  const join = page.getByRole("button", { name: "Vào phòng học", exact: true });
  for (const text of [
    "Bạn đã mở link nhiều lần trong 24 giờ. Hãy thử lại sau.",
    "Máy chủ không còn xác nhận lớp này cho tài khoản của bạn.",
    "Buổi này đã kết thúc.",
    "Lớp trực tuyến đang tạm tắt.",
    "Chưa lấy được link. Hãy kiểm tra kết nối rồi bấm lại.",
  ]) {
    await join.click();
    await expect(page.getByRole("alert")).toHaveText(text);
    await expect(page.getByRole("link", { name: "Mở phòng học" })).toHaveCount(0);
  }
  expect(fixture.calls.filter(call => call.action === "live_meeting_link")).toHaveLength(5);
  expect(fixture.unexpected).toEqual([]);
});

test("a failed overview shows nothing new on Cá nhân and is asked again on the next visit", async ({ page }) => {
  // The guest case (no call to teacher-collaboration at all) is covered by tests/my-classes.spec.ts.
  let fail = true;
  const fixture = await backend(page, (body, route) => body.action === "live_my_entitlements"
    ? (fail ? reply(route, 503, { error: "live_unavailable" }) : reply(route, 200, { result: overview() }))
    : reply(route, 500, {}));
  await openProfile(page);
  await expect.poll(() => fixture.actions()).toContain("live_my_entitlements");
  await expect(page.getByRole("button", { name: /Lớp của tôi/ })).toHaveCount(0);
  fail = false;
  const footer = page.locator('[data-testid="flow-fixed-footer"]');
  await footer.getByRole("button", { name: "Hôm nay", exact: true }).click();
  await footer.getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.getByRole("button", { name: /Lớp của tôi/ })).toContainText("3 lớp");
  expect(fixture.actions().filter(action => action === "live_my_entitlements")).toHaveLength(2);
  expect(fixture.unexpected).toEqual([]);
});

test("the schedule is read again when the learner comes back, and a link asked for earlier is dropped", async ({ page }) => {
  let moved = false;
  const fixture = await backend(page, (body, route) => {
    if (body.action === "live_meeting_link") return reply(route, 200, { result: link(G2) });
    const data = overview();
    if (moved) data.entitlements[0].cohort!.sessions[2].status = "cancelled";
    return reply(route, 200, { result: data });
  });
  await openGroupClass(page);
  await page.getByRole("button", { name: "Vào phòng học", exact: true }).click();
  await expect(page.getByRole("link", { name: "Mở phòng học" })).toBeVisible();
  const third = page.locator(".mcy-lc-sessions li").nth(2);
  await expect(third).not.toHaveAttribute("data-status", "cancelled");
  moved = true;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(third).toHaveAttribute("data-status", "cancelled");
  await expect(page.getByRole("link", { name: "Mở phòng học" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Vào phòng học", exact: true })).toBeVisible();
  expect(fixture.unexpected).toEqual([]);
});

test("a refresh that fails keeps the class on screen and says so", async ({ page }) => {
  let fail = false;
  const fixture = await backend(page, (_body, route) => fail ? reply(route, 503, { error: "live_unavailable" }) : reply(route, 200, { result: overview() }));
  await openGroupClass(page);
  fail = true;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("alert")).toContainText("Chưa tải được danh sách");
  await expect(page.getByRole("heading", { level: 1, name: "Hơi thở và lưng nhẹ buổi tối" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

test("a staff account that has not passed two-step verification is told so, not that the class is gone", async ({ page }) => {
  const fixture = await backend(page, (body, route) => body.action === "live_meeting_link" ? reply(route, 403, { error: "mfa_required" }) : reply(route, 200, { result: overview() }));
  await openGroupClass(page);
  await page.getByRole("button", { name: "Vào phòng học", exact: true }).click();
  await expect(page.getByTestId("lc-two-step")).toContainText("xác minh hai bước");
  await expect(page.getByRole("link", { name: "Mở trang xác minh" })).toHaveAttribute("href", "/?workspace=owner");
  expect(fixture.unexpected).toEqual([]);
});

test("retrying from the list while still offline keeps the classes", async ({ page }) => {
  let fail = false;
  const fixture = await backend(page, (_body, route) => fail ? reply(route, 503, { error: "live_unavailable" }) : reply(route, 200, { result: overview() }));
  await openGroupClass(page);
  await page.locator(".mcy-mc-back").click();
  fail = true;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("alert")).toContainText("Chưa tải được danh sách");
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Chưa tải được danh sách");
  await expect(page.getByText("Hơi thở và lưng nhẹ buổi tối")).toBeVisible();
  expect(fixture.unexpected).toEqual([]);
});

test("an open class that has expired by the next read closes back to the list", async ({ page }) => {
  let expired = false;
  const fixture = await backend(page, (_body, route) => {
    const data = overview();
    if (expired) Object.assign(data.entitlements[0], { state: "expired", valid_until: minutes(-60), cohort: null });
    return reply(route, 200, { result: data });
  });
  await openGroupClass(page);
  expired = true;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(".mcy-mc-back")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(fixture.unexpected).toEqual([]);
});

test("with classes switched on, Cá nhân shows the account code and copies it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(test.info().project.use.baseURL!).origin });
  const data = overview();
  data.entitlements = [];
  const fixture = await backend(page, (_body, route) => reply(route, 200, { result: data }));
  await openProfile(page);
  const card = page.getByTestId("account-code-card");
  await expect(card.locator("code")).toHaveText(A);
  await expect(card).toContainText("Gửi mã này cho MCY để được ghi danh lớp.");
  await expect(page.getByRole("button", { name: /Lớp của tôi/ })).toHaveCount(0);
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/account-code-card.png" });
  await card.getByRole("button", { name: "Chép mã", exact: true }).click();
  await expect(card.getByRole("button", { name: "Đã chép mã" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(A);
  expect(fixture.unexpected).toEqual([]);
});

test("when the browser refuses to copy, the code stays selectable and the screen says how", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")) } });
    document.execCommand = () => false;
  });
  const fixture = await backend(page, (_body, route) => reply(route, 200, { result: overview() }));
  await openProfile(page);
  const card = page.getByTestId("account-code-card");
  await card.getByRole("button", { name: "Chép mã", exact: true }).click();
  await expect(card.getByRole("alert")).toContainText("nhấn giữ vào mã");
  expect(await card.locator("code").evaluate(element => getComputedStyle(element).userSelect)).toBe("text");
  expect(fixture.unexpected).toEqual([]);
});
