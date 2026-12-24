import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";

// E3 wave 2a: the learner side of "Dùng thử sớm" against a fictional mcy-early-access on the isolated .invalid backend.
// UI evidence only: it proves nothing about the real Edge Function, RLS or the database.
const origin = "https://mcy-playwright.invalid";
const endpoint = `${origin}/functions/v1/mcy-early-access`;
const key = "sb-mcy-playwright-auth-token";
const A = "44444444-4444-4444-8444-444444444444";
const P = "55555555-5555-4555-8555-555555555555";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const session = {
  access_token: "fictional-early-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "early-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

type Membership = { status: "active" | "waitlist" | "withdrawn" | "removed"; joined_at: string; admitted_at: string | null; ended_at: string | null; allow_contact: boolean; consent_version: string; waitlist_position: number | null };
// `blocked` mirrors blocked_reenroll, which the server only sets on a removed membership.
type Server = { emailConfirmed: boolean; state: "open" | "closed" | "upcoming" | "ended"; seatsLeft: number; blocked: boolean; membership: Membership | null; joinRequestId?: string };
type Call = Record<string, unknown> & { action: string };
type Override = (body: Call, route: Route) => Promise<void> | null;

function programWire(server: Server) {
  return {
    id: P, key: "chut-thu-som-1", title: "Trợ lý Chút, đợt 1", feature_key: "chut_assistant", state: server.state,
    opens_at: iso(Date.now() - 2 * DAY), closes_at: iso(Date.now() + 20 * DAY), capacity: 20, seats_left: server.seatsLeft,
    consent_text_version: "dts-1", blocked: server.blocked, membership: server.membership,
  };
}

async function backend(page: Page, initial: Partial<Server> = {}, override?: Override) {
  const server: Server = { emailConfirmed: true, state: "open", seatsLeft: 3, blocked: false, membership: null, ...initial };
  const calls: Call[] = [];
  const unexpected: string[] = [];
  const resend: unknown[] = [];
  await page.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value)); }, { key, value: session });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Early A", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    if (pathname.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/auth/v1/resend")) { resend.push(request.postDataJSON()); return route.fulfill({ json: {} }); }
    if (request.url() === endpoint) {
      expect(request.headers().authorization).toBe("Bearer fictional-early-a");
      const body = request.postDataJSON() as Call;
      calls.push(body);
      const custom = override?.(body, route);
      if (custom) return custom;
      const now = iso(Date.now());
      // The answers follow mcy_program_status / _join / _leave / _set_contact in 20261208172747_early_access_programs.sql.
      if (body.action === "status") return route.fulfill({ json: { result: { email_confirmed: server.emailConfirmed, programs: [programWire(server)] } } });
      if (body.action === "join") {
        const member = server.membership;
        // A repeat of the stored request, or already in: the current state, nothing changes (the request's switch is ignored).
        if (member && (server.joinRequestId === body.requestId || member.status === "active" || member.status === "waitlist")) {
          return route.fulfill({ json: { result: { result: server.blocked ? "blocked" : member.status, repeat: true, program_id: P, waitlist_position: member.waitlist_position, seats_left: server.seatsLeft } } });
        }
        if (member && server.blocked) return route.fulfill({ json: { result: { result: "blocked", repeat: false, program_id: P, waitlist_position: null, seats_left: null } } });
        server.joinRequestId = String(body.requestId);
        if (server.seatsLeft > 0) {
          server.seatsLeft -= 1;
          server.membership = { status: "active", joined_at: now, admitted_at: now, ended_at: null, allow_contact: body.allowContact === true, consent_version: String(body.consentVersion), waitlist_position: null };
          return route.fulfill({ json: { result: { result: "active", repeat: false, program_id: P, waitlist_position: null, seats_left: server.seatsLeft } } });
        }
        server.membership = { status: "waitlist", joined_at: now, admitted_at: null, ended_at: null, allow_contact: body.allowContact === true, consent_version: String(body.consentVersion), waitlist_position: 3 };
        return route.fulfill({ json: { result: { result: "waitlist", repeat: false, program_id: P, waitlist_position: 3, seats_left: 0 } } });
      }
      if (body.action === "withdraw" || body.action === "leave_waitlist") {
        const member = server.membership;
        if (!member) return route.fulfill({ json: { result: { result: "none", repeat: true, program_id: P } } });
        if (member.status === "withdrawn" || member.status === "removed") return route.fulfill({ json: { result: { result: member.status, repeat: true, program_id: P } } });
        if (member.status !== (body.action === "withdraw" ? "active" : "waitlist")) return route.fulfill({ status: 409, json: { error: "membership_changed" } });
        if (member.status === "active") server.seatsLeft += 1;
        server.membership = { ...member, status: "withdrawn", ended_at: now, waitlist_position: null };
        return route.fulfill({ json: { result: { result: "withdrawn", repeat: false, program_id: P } } });
      }
      if (body.action === "set_contact") {
        const member = server.membership;
        if (!member) return route.fulfill({ status: 400, json: { error: "member_not_found" } });
        if (member.status !== "active" && member.status !== "waitlist") return route.fulfill({ status: 409, json: { error: "member_not_live" } });
        const changed = member.allow_contact !== (body.allowContact === true);
        server.membership = { ...member, allow_contact: body.allowContact === true };
        return route.fulfill({ json: { result: { result: changed ? "updated" : "unchanged", program_id: P, allow_contact: body.allowContact === true } } });
      }
      return route.fulfill({ status: 400, json: { error: "invalid_request" } });
    }
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  return { server, calls, unexpected, resend };
}

const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');
async function openHome(page: Page) {
  await page.goto("/?mode=web");
  await footer(page).getByRole("button", { name: "Hôm nay", exact: true }).click();
}
async function openProfile(page: Page) {
  await page.goto("/?mode=web");
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.locator(".mcy-account-home h1")).toHaveText("Chào, Early A.");
}
const card = (page: Page) => page.getByTestId("ea-program");
// D1-7 B (Owner 24/12, OD-15): while the AI client is off, the AI programme is not offered to anyone who is not in it, so the
// tests that enter as a newcomer cannot start. They run again when AI_CLIENT_ENABLED flips; the tests at the end cover "off".
const AI_OFF_SKIP = "AI client off for Release 1.0: the AI early-access programme is not offered (D1-7 B)";
const actions = (calls: Call[]) => calls.map(call => call.action);

test("Hôm nay invites, the learner reads dts-1, joins with a seat, turns contact on and withdraws after confirming", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const fixture = await backend(page);
  await openHome(page);
  const invite = page.getByTestId("ea-home-card");
  await expect(invite).toContainText("Trợ lý Chút, đợt 1 đang nhận đăng ký");
  await invite.getByRole("button", { name: "Xem chương trình" }).click();

  await expect(card(page)).toHaveAttribute("data-phase", "open_seats");
  await expect(card(page)).toContainText("Còn 3 / 20 chỗ");
  // The terms version and a way to read the full text sit above the button that gives consent.
  await expect(card(page).locator(".mcy-ea-consent")).toContainText("Bấm “Tham gia” là bạn đồng ý Điều khoản dùng thử sớm, phiên bản dts-1.");
  await card(page).getByRole("button", { name: "Đọc điều khoản" }).click();
  await expect(page.getByTestId("ea-terms")).toContainText("AI là mục riêng.");
  await page.getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByTestId("ea-terms")).toHaveCount(0);
  const contact = page.getByTestId("ea-contact");
  await expect(contact).toHaveAttribute("aria-checked", "false");
  await page.screenshot({ path: "test-results/early-access-open.png" });

  await card(page).getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "active");
  await expect(card(page)).toContainText("Bạn đã có chỗ trong Trợ lý Chút, đợt 1.");
  const join = fixture.calls.find(call => call.action === "join")!;
  expect(join).toMatchObject({ action: "join", programId: P, consentVersion: "dts-1", allowContact: false });
  expect(String(join.requestId)).toMatch(UUID);

  await page.getByTestId("ea-contact").click();
  await expect(page.getByTestId("ea-contact")).toHaveAttribute("aria-checked", "true");
  expect(fixture.calls.find(call => call.action === "set_contact")).toMatchObject({ programId: P, allowContact: true });
  await page.screenshot({ path: "test-results/early-access-active.png" });

  // Withdrawing asks first; "Ở lại" keeps the seat and sends nothing.
  await card(page).getByRole("button", { name: "Rút lui" }).click();
  const sheet = page.getByTestId("ea-withdraw-sheet");
  await expect(sheet).toBeVisible();
  // Board E0b screen 5: "Rút lui" comes before "Ở lại".
  await expect(sheet.getByRole("button", { name: /^(Rút lui|Ở lại)$/ })).toHaveText(["Rút lui", "Ở lại"]);
  await sheet.getByRole("button", { name: "Ở lại" }).click();
  await expect(sheet).toHaveCount(0);
  expect(actions(fixture.calls)).not.toContain("withdraw");
  await card(page).getByRole("button", { name: "Rút lui" }).click();
  await page.getByTestId("ea-withdraw-sheet").getByRole("button", { name: "Rút lui" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "withdrawn");
  await expect(card(page)).toContainText("Bạn đã rút lui ngày");
  await expect(card(page).getByRole("button", { name: "Đăng ký lại" })).toBeVisible();

  // One read when the app opened, one when the screen opened, one write per tap, and a fresh read after the join: the
  // membership shown always comes from the server, never from the request. AI consent is never written: any request
  // outside the fixture's list would land in `unexpected`.
  expect(actions(fixture.calls)).toEqual(["status", "status", "join", "status", "set_contact", "withdraw"]);
  expect(fixture.unexpected).toEqual([]);
});

test("a full programme puts the learner on the waitlist with a position, and leaving needs no second step", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const fixture = await backend(page, { seatsLeft: 0 });
  await openProfile(page);
  await page.getByRole("button", { name: /Dùng thử sớm.*Đã đủ chỗ · có thể vào hàng chờ/ }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "open_full");
  await expect(card(page)).toContainText("Đã đủ 20 chỗ");
  await expect(card(page).locator(".mcy-ea-consent")).toContainText("Bấm “Vào hàng chờ” là bạn đồng ý Điều khoản dùng thử sớm, phiên bản dts-1.");
  await page.getByTestId("ea-contact").click();
  await card(page).getByRole("button", { name: "Vào hàng chờ" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "waitlist");
  await expect(card(page)).toContainText("Bạn đang ở hàng chờ, vị trí 3.");
  expect(fixture.calls.find(call => call.action === "join")).toMatchObject({ consentVersion: "dts-1", allowContact: true });
  // The switch shows what the server stored (read back after the join), not what the request asked for.
  await expect(page.getByTestId("ea-contact")).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: "test-results/early-access-waitlist.png" });

  await card(page).getByRole("button", { name: "Rời hàng chờ" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "withdrawn");
  await expect(card(page)).toContainText("Bạn đã rời hàng chờ ngày");
  expect(actions(fixture.calls)).toEqual(["status", "status", "join", "status", "leave_waitlist"]);
  expect(fixture.unexpected).toEqual([]);
});

test("an unclear join answer keeps the same request id for the next tap", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let failed = false;
  const fixture = await backend(page, {}, (body, route) => {
    if (body.action !== "join" || failed) return null;
    failed = true;
    return route.fulfill({ status: 503, json: { error: "unavailable" } });
  });
  await openProfile(page);
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  await card(page).getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(page.getByTestId("ea-notice")).toContainText("Chưa xác định bạn đã tham gia hay chưa.");
  await card(page).getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "active");
  const joins = fixture.calls.filter(call => call.action === "join");
  expect(joins).toHaveLength(2);
  expect(joins[1].requestId).toBe(joins[0].requestId);
  expect(fixture.unexpected).toEqual([]);
});

test("after an unclear join that did land, a reload drops the kept request: Đăng ký lại later is a new join on the first tap", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let failed = false;
  const box: { server?: Server } = {};
  const fixture = await backend(page, {}, (body, route) => {
    if (body.action !== "join" || failed || !box.server) return null;
    // The join reaches the server, but the answer is lost on the way back.
    failed = true;
    const now = iso(Date.now());
    box.server.joinRequestId = String(body.requestId);
    box.server.seatsLeft -= 1;
    box.server.membership = { status: "active", joined_at: now, admitted_at: now, ended_at: null, allow_contact: false, consent_version: "dts-1", waitlist_position: null };
    return route.fulfill({ status: 503, json: { error: "unavailable" } });
  });
  box.server = fixture.server;
  await openProfile(page);
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  await card(page).getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(page.getByTestId("ea-notice")).toContainText("Chưa xác định bạn đã tham gia hay chưa.");
  await page.getByTestId("ea-notice").getByRole("button", { name: "Tải lại" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "active");
  await card(page).getByRole("button", { name: "Rút lui" }).click();
  await page.getByTestId("ea-withdraw-sheet").getByRole("button", { name: "Rút lui" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "withdrawn");
  await card(page).getByRole("button", { name: "Đăng ký lại" }).click();
  await card(page).getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "active");
  const joins = fixture.calls.filter(call => call.action === "join");
  expect(joins).toHaveLength(2);
  expect(joins[1].requestId).not.toBe(joins[0].requestId);
  expect(fixture.unexpected).toEqual([]);
});

test("a removed and blocked account sees one neutral sentence, no reason and no join button; Hôm nay shows no invite", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const now = Date.now();
  // The real shape: blocked_reenroll exists only on a removed membership.
  const fixture = await backend(page, { blocked: true, membership: {
    status: "removed", joined_at: iso(now - 5 * DAY), admitted_at: iso(now - 5 * DAY), ended_at: iso(now - DAY), allow_contact: false, consent_version: "dts-1", waitlist_position: null,
  } });
  await openHome(page);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect.poll(() => actions(fixture.calls)).toContain("status");
  await expect(page.getByTestId("ea-home-card")).toHaveCount(0);
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "removed");
  await expect(card(page)).toContainText("Bạn không còn trong chương trình này.");
  await expect(page.getByTestId("ea-blocked")).toHaveText("Bạn không đăng ký lại được chương trình này.");
  await expect(card(page).getByRole("button", { name: /Tham gia|Vào hàng chờ|Đăng ký lại/ })).toHaveCount(0);
  await page.screenshot({ path: "test-results/early-access-blocked.png" });
  expect(actions(fixture.calls)).not.toContain("join");
  expect(fixture.unexpected).toEqual([]);
});

test("an unconfirmed email cannot join; resending the confirmation mail is one tap, one request", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const fixture = await backend(page, { emailConfirmed: false });
  await openHome(page);
  await expect.poll(() => actions(fixture.calls)).toContain("status");
  await expect(page.getByTestId("ea-home-card")).toHaveCount(0);
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  await expect(card(page)).toContainText("Xác nhận email trước khi tham gia.");
  await expect(card(page).getByRole("button", { name: "Tham gia", exact: true })).toHaveCount(0);
  await card(page).getByRole("button", { name: "Gửi lại thư xác nhận" }).click();
  await expect(card(page)).toContainText("Đã gửi lại thư xác nhận.");
  expect(fixture.resend).toHaveLength(1);
  expect(fixture.resend[0]).toMatchObject({ type: "signup", email: "early-a@example.test" });
  await page.screenshot({ path: "test-results/early-access-unconfirmed.png" });
  expect(actions(fixture.calls)).not.toContain("join");
  expect(fixture.unexpected).toEqual([]);
});

test("an admission from the waitlist is told once, in the app, on the next open", async ({ page }) => {
  const now = Date.now();
  const fixture = await backend(page, { seatsLeft: 0, membership: {
    status: "active", joined_at: iso(now - 3 * DAY), admitted_at: iso(now - DAY), ended_at: null, allow_contact: false, consent_version: "dts-1", waitlist_position: null,
  } });
  await openHome(page);
  await expect(page.getByTestId("ea-admitted")).toContainText("Bạn đã được nhận chỗ trong Trợ lý Chút, đợt 1.");
  await page.screenshot({ path: "test-results/early-access-admitted.png" });
  await page.reload();
  await footer(page).getByRole("button", { name: "Hôm nay", exact: true }).click();
  await expect.poll(() => actions(fixture.calls).length).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("ea-admitted")).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

test("a failed status read never blocks Hôm nay and hides both the row and the card", async ({ page }) => {
  const fixture = await backend(page, {}, (body, route) => (body.action === "status" ? route.fulfill({ status: 500, json: { error: "unavailable" } }) : null));
  await openHome(page);
  await expect.poll(() => actions(fixture.calls)).toContain("status");
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.getByTestId("ea-home-card")).toHaveCount(0);
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.getByRole("button", { name: /Hướng dẫn và liên hệ/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dùng thử sớm/ })).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

test("a guest sees a sign-in prompt and never calls the early-access function", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: string[] = [];
  await page.route(origin + "/**", route => { calls.push(route.request().url()); return route.fulfill({ status: 500, json: {} }); });
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Dùng thử sớm.*Đăng nhập để xem chương trình đang mở/ }).click();
  await expect(page.getByText("Chương trình dành cho tài khoản đã xác nhận email.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Đăng nhập để tham gia" })).toBeVisible();
  await page.screenshot({ path: "test-results/early-access-guest.png" });
  expect(calls.filter(url => url.includes("mcy-early-access"))).toEqual([]);
});

test("AI off: an open AI programme is not offered on Hôm nay or in Cá nhân to someone who is not in it", async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  const fixture = await backend(page);
  await openHome(page);
  await expect.poll(() => actions(fixture.calls)).toContain("status");
  await expect(page.getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("ea-home-card")).toHaveCount(0);
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.getByRole("button", { name: /Hướng dẫn và liên hệ/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dùng thử sớm/ })).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

for (const status of ["active", "waitlist"] as const) test(`AI off: a learner who already has a ${status} place still finds it and can leave`, async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  const joined = iso(Date.now() - 3 * DAY);
  const fixture = await backend(page, { membership: {
    status, joined_at: joined, admitted_at: status === "active" ? joined : null, ended_at: null, allow_contact: true, consent_version: "dts-1", waitlist_position: status === "active" ? null : 3,
  } });
  await openProfile(page);
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  await expect(card(page)).toHaveAttribute("data-phase", status);
  await card(page).getByRole("button", { name: status === "active" ? "Rút lui" : "Rời hàng chờ" }).click();
  if (status === "active") await page.getByTestId("ea-withdraw-sheet").getByRole("button", { name: "Rút lui" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "withdrawn");
  expect(actions(fixture.calls)).toContain(status === "active" ? "withdraw" : "leave_waitlist");
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await expect(page.getByRole("button", { name: /Dùng thử sớm/ })).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

// The newcomer tests that cover the contact switch cannot start while AI is off, so an existing member covers it here.
test("AI off: an active member turns contact off, then withdraws, and only those two writes are sent", async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  const joined = iso(Date.now() - 3 * DAY);
  const fixture = await backend(page, { membership: { status: "active", joined_at: joined, admitted_at: joined, ended_at: null, allow_contact: true, consent_version: "dts-1", waitlist_position: null } });
  await openProfile(page);
  await page.getByRole("button", { name: /Dùng thử sớm/ }).click();
  const contact = page.getByTestId("ea-contact");
  await expect(contact).toHaveAttribute("aria-checked", "true");
  await contact.click();
  await expect(contact).toHaveAttribute("aria-checked", "false");
  expect(fixture.server.membership).toMatchObject({ status: "active", allow_contact: false });
  await card(page).getByRole("button", { name: "Rút lui" }).click();
  await page.getByTestId("ea-withdraw-sheet").getByRole("button", { name: "Rút lui" }).click();
  await expect(card(page)).toHaveAttribute("data-phase", "withdrawn");
  expect(fixture.calls.filter(call => call.action !== "status")).toEqual([
    { action: "set_contact", programId: P, allowContact: false },
    { action: "withdraw", programId: P },
  ]);
  expect(fixture.unexpected).toEqual([]);
});
