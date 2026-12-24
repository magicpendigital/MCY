import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

test.use({ viewport: { width: 390, height: 844 } });

// X3 (plan 2026-11-30-x3-account-practice-sync, Owner approved 30/11). A fictional signed-in learner against the isolated
// .invalid backend; the Edge function `learner-practice` and YouTube are fixtures. This proves what the app sends and
// shows, not the staging function, RLS, consent enforcement on the server or a real device.
const origin = "https://mcy-playwright.invalid";
const key = "sb-mcy-playwright-auth-token";
const A = "33333333-3333-4333-8333-333333333333";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const session = {
  access_token: "fictional-practice-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "practice-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById() { this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

type Practice = { status?: number; abort?: boolean; entries?: unknown[] };
async function backend(page: Page, options: { wellbeing?: boolean; practice?: Practice; seed?: Record<string, string> } = {}) {
  const calls: Record<string, unknown>[] = [];
  const unexpected: string[] = [];
  const practice: Practice = options.practice ?? {};
  await page.addInitScript(({ key, value, seed }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    if (!sessionStorage.getItem("seeded")) { for (const [name, raw] of Object.entries(seed)) localStorage.setItem(name, raw); sessionStorage.setItem("seeded", "1"); }
  }, { key, value: session, seed: options.seed ?? {} });
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async (route: Route) => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Fixture P", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: options.wellbeing ?? true } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (pathname.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    // Khám phá (D1-3b tests) also asks for the public reading manifest; a missing file means "nothing published".
    if (pathname.endsWith("/content-published/manifest.json") || pathname.endsWith("/reading-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/functions/v1/learner-practice")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.push(body);
      if (practice.abort) return route.abort("internetdisconnected");
      if (practice.status && practice.status !== 200) return route.fulfill({ status: practice.status, json: { error: "fixture" } });
      if (body.action === "list") return route.fulfill({ json: { result: { entries: practice.entries ?? [] } } });
      if (body.action === "delete_all") return route.fulfill({ json: { result: { deleted: 1 } } });
      // Board R2c: a signed-in learner's saved lessons are read from the account at start (empty here).
      if (body.action === "saved_list") return route.fulfill({ json: { result: { items: [] } } });
      if (body.action === "saved_put") return route.fulfill({ json: { result: { saved: (body.items as unknown[]).length } } });
      if (body.action === "data_delete") return route.fulfill({ json: { result: { savedDeleted: 0, journalDeleted: 1 } } });
      return route.fulfill({ json: { result: { saved: (body.entries as unknown[]).length, created: 1 } } });
    }
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  return { calls, unexpected, practice };
}
const saves = (calls: Record<string, unknown>[]) => calls.filter(call => call.action === "save").flatMap(call => call.entries as Record<string, unknown>[]);

async function openHome(page: Page) {
  await page.goto("/?mode=web");
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
}
/** One clip watched to its end, then the learner stops the sequence and answers (CL1 screen 7: through the quiet link
 * "Ghi cảm nhận về phần đã xem"). */
async function watchOneAndAnswer(page: Page, answer: string) {
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Cổ và vai/ }).click();
  const screen = current(page).locator("main");
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  await page.evaluate(() => {
    const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
    player.duration = 40; player.state = 1;
    for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
    player.state = 0; player.options.events.onStateChange({ data: 0 });
  });
  await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
  await current(page).getByTestId("chut-early-feedback").click();
  await current(page).getByRole("button", { name: new RegExp(`^${answer}`) }).click();
}

test("with the consent, a Chút session and its answer go to the account under one id and the screen says so", async ({ page }) => {
  const fixture = await backend(page);
  await openHome(page);
  await watchOneAndAnswer(page, "Dễ chịu hơn");
  const lead = current(page).getByTestId("sync-lead");
  await expect(lead).toHaveAttribute("data-status", "saved");
  await expect(lead).toHaveText("Đã lưu vào tài khoản. Bạn xem lại được trên máy khác.");
  // R3 HV-03: the learner stays on the end screen, with this week (CL1: no next area after an early stop; Owner 5/12:
  // share and invite come back after "Dễ chịu hơn" or "Như cũ").
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
  await expect(current(page).getByTestId("practice-week")).toBeVisible();
  await expect(current(page).getByRole("button", { name: "Xong, về Hôm nay" })).toBeVisible();
  const rows = saves(fixture.calls);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ kind: "chut", day: today(), regionId: "neck-shoulders", watched: 1, outcome: null });
  expect(rows[1]).toMatchObject({ id: rows[0].id, outcome: "better", recordedAt: rows[0].recordedAt });
  expect(String(rows[0].id)).toMatch(UUID);
  // Never a note or any free text: exactly the nine contract keys.
  expect(Object.keys(rows[1]).sort()).toEqual(["day", "id", "kind", "outcome", "recordedAt", "regionId", "seconds", "total", "watched"]);
  expect(fixture.calls.filter(call => call.action === "list")).toHaveLength(1);
  expect(fixture.unexpected).toEqual([]);
});

test("D1-3: a signed-in learner also gets the pain link after Khó chịu hơn, and opening it sends nothing", async ({ page }) => {
  const fixture = await backend(page);
  await openHome(page);
  await watchOneAndAnswer(page, "Khó chịu hơn");
  await expect.poll(() => saves(fixture.calls).length).toBe(2);
  await current(page).getByTestId("chut-end").getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await page.waitForTimeout(300);
  expect(saves(fixture.calls)).toHaveLength(2);
  expect(fixture.unexpected).toEqual([]);
});

// D1-3b (board approved by the Owner 24/12/2026): the pain link after a course video records like "Ghi nhận phản hồi"; the
// line on the pain screen says only where the answer really is.
async function worseAfterVideo(page: Page) {
  await openHome(page);
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: "Khám phá", exact: true }).click();
  await current(page).getByRole("button", { name: /Một chút chuyển động nhẹ/ }).first().click();
  await page.getByRole("button", { name: /Phát bài học/ }).click();
  // D1-7: a loaded player says nothing, so wait for the video frame and for the loading line to go.
  await expect(page.locator(".mcy-course-video iframe")).toBeVisible();
  await expect(page.getByTestId("course-player-status")).toHaveCount(0);
  const reflect = page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận" });
  await page.waitForTimeout(800);
  await reflect.scrollIntoViewIfNeeded();
  await reflect.click();
  await current(page).getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await current(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).dblclick();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
}
const painNotice = (page: Page) => current(page).getByTestId("pain-saved-notice");

test("D1-3b: the pain link after a video sends one answer, and says it is in the account once it is", async ({ page }) => {
  const fixture = await backend(page);
  await worseAfterVideo(page);
  await expect(painNotice(page)).toHaveText("Đã lưu vào tài khoản.");
  await page.waitForTimeout(300);
  const rows = saves(fixture.calls);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: "lesson", outcome: "worse", regionId: null, day: today() });
  expect(fixture.unexpected).toEqual([]);
});

test("D1-3b: without a network the pain screen still opens and says the answer waits on this device", async ({ page }) => {
  await backend(page, { practice: { abort: true } });
  await worseAfterVideo(page);
  await expect(painNotice(page)).toHaveText("Đã lưu trên máy này. Sẽ đưa vào tài khoản khi có mạng.");
  const queued = await page.evaluate(name => JSON.parse(localStorage.getItem(name) ?? "[]"), `mcy.practice.outbox.v1:${A}`);
  expect(queued).toHaveLength(1);
  expect(queued[0]).toMatchObject({ kind: "lesson", outcome: "worse" });
});

for (const [name, options] of [["without the consent", { wellbeing: false }], ["when the server refuses the row", { practice: { status: 403 } }]] as const)
  test(`D1-3b: ${name} the pain screen opens and claims no save`, async ({ page }) => {
    const fixture = await backend(page, options);
    await worseAfterVideo(page);
    await expect(painNotice(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await expect(painNotice(page)).toHaveCount(0);
    expect(saves(fixture.calls)).toHaveLength("wellbeing" in options ? 0 : 1);
  });

test("Bỏ qua keeps its promise: the session row goes to the account without an answer", async ({ page }) => {
  const fixture = await backend(page);
  await openHome(page);
  await watchOneAndAnswer(page, "Bỏ qua");
  await expect(current(page).getByRole("button", { name: "Xong, về Hôm nay" })).toBeVisible();
  await expect.poll(() => saves(fixture.calls).length).toBe(1);
  await page.waitForTimeout(300);
  const rows = saves(fixture.calls);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: "chut", outcome: null });
  expect(fixture.unexpected).toEqual([]);
});

test("without a network the session waits on this device and the screen says it will be sent", async ({ page }) => {
  const fixture = await backend(page, { practice: { abort: true } });
  await openHome(page);
  await watchOneAndAnswer(page, "Như cũ");
  const lead = current(page).getByTestId("sync-lead");
  await expect(lead).toHaveAttribute("data-status", "pending");
  await expect(lead).toHaveText("Đã lưu trên máy này. Sẽ đưa vào tài khoản khi có mạng.");
  const outbox = await page.evaluate(userId => JSON.parse(localStorage.getItem(`mcy.practice.outbox.v1:${userId}`) ?? "null"), A);
  expect(outbox).toHaveLength(1);
  expect(outbox[0]).toMatchObject({ kind: "chut", outcome: "unchanged" });
  // Back online: the waiting row is sent once and the outbox empties.
  fixture.practice.abort = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => page.evaluate(userId => localStorage.getItem(`mcy.practice.outbox.v1:${userId}`), A)).toBeNull();
  expect(saves(fixture.calls).slice(-1)[0]).toMatchObject({ id: outbox[0].id, outcome: "unchanged" });
  expect(fixture.unexpected).toEqual([]);
});

test("without the wellbeing-data consent nothing is sent and the screen keeps the session-only wording", async ({ page }) => {
  const fixture = await backend(page, { wellbeing: false });
  await openHome(page);
  await watchOneAndAnswer(page, "Dễ chịu hơn");
  const lead = current(page).getByTestId("sync-lead");
  // The answer is not kept anywhere after this session, so nothing says "Chỉ trên máy này".
  await expect(lead).toHaveAttribute("data-status", "session");
  await expect(lead).toHaveText("Phản hồi chỉ được giữ tạm trong phiên hiện tại; chưa đồng bộ vào tài khoản hoặc lưu cho lần sau.");
  await expect(current(page).getByText("Chỉ trên máy này", { exact: true })).toHaveCount(0);
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
  // Saved lessons are read from the account (board R2c); no session or answer is sent without the consent.
  expect(fixture.calls.filter(call => call.action !== "saved_list")).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("sessions from another phone count in Tuần này; device sessions are offered once and move only on Đưa vào", async ({ page }) => {
  const day = today();
  const log = JSON.stringify({ version: 1, entries: [
    { day, regionId: "back", watched: 2, total: 4, seconds: 120 },
    { day, regionId: "hips-legs", watched: 1, total: 4, seconds: 60 },
  ] });
  const fromOtherPhone = { id: "7a000000-0000-4000-8000-000000000099", kind: "chut", day, regionId: "back", watched: 4, total: 4, seconds: 300, outcome: "better", recordedAt: new Date().toISOString() };
  const fixture = await backend(page, { practice: { entries: [fromOtherPhone] }, seed: { "mcy.practice.log.v1": log } });
  await openHome(page);
  const offer = page.getByTestId("practice-offer");
  await expect(page.getByRole("dialog", { name: "Đưa 2 buổi trên máy này vào tài khoản?" })).toBeVisible();
  await expect(page.getByText("Gồm ngày, vùng, số bài đã xem và câu trả lời sau buổi. Không gồm ghi chú.")).toBeVisible();
  expect(saves(fixture.calls)).toEqual([], "nothing moves before the learner chooses");
  await expect(current(page).getByTestId("practice-week").first()).toContainText("Tuần này: 3 buổi tập");
  await offer.getByRole("button", { name: "Đưa vào" }).click();
  await expect.poll(() => saves(fixture.calls).length).toBe(2);
  const rows = saves(fixture.calls);
  expect(rows.map(row => row.regionId)).toEqual(["back", "hips-legs"]);
  for (const row of rows) { expect(String(row.id)).toMatch(UUID); expect(row.outcome).toBeNull(); }
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("mcy.practice.log.v1") ?? "null"));
  expect(stored.entries.map((entry: { id?: string }) => entry.id)).toEqual(rows.map(row => row.id));
  // The same sessions are not counted twice once they are in the account copy too.
  await expect(current(page).getByTestId("practice-week").first()).toContainText("Tuần này: 3 buổi tập");
  await page.reload();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("practice-offer")).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

test("Để trên máy keeps the sessions on this device and is not asked again", async ({ page }) => {
  const log = JSON.stringify({ version: 1, entries: [{ day: today(), regionId: "back", watched: 2, total: 4, seconds: 120 }] });
  const fixture = await backend(page, { seed: { "mcy.practice.log.v1": log } });
  await openHome(page);
  await expect(page.getByRole("dialog", { name: "Đưa 1 buổi trên máy này vào tài khoản?" })).toBeVisible();
  await page.getByTestId("practice-offer").getByRole("button", { name: "Để trên máy" }).click();
  await expect(page.getByTestId("practice-offer")).toHaveCount(0);
  await page.reload();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("practice-offer")).toHaveCount(0);
  expect(saves(fixture.calls)).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Xóa dữ liệu đã lưu asks once more and then deletes the account copy (R3 replaces the X3 button)", async ({ page }) => {
  const fixture = await backend(page);
  await openHome(page);
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư và đồng ý/ }).click();
  const panel = page.getByTestId("practice-delete-panel");
  await expect(panel.getByRole("button", { name: "Xóa nhịp tập trong tài khoản" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Xóa dữ liệu đã lưu" }).click();
  const sheet = page.getByRole("dialog", { name: "Xóa dữ liệu đã lưu" });
  await expect(sheet).toContainText("Xóa bài đã lưu và nhật ký buổi trong tài khoản? Bản trên máy này vẫn còn. Không hoàn tác được.");
  await sheet.getByRole("button", { name: "Thôi" }).click();
  expect(fixture.calls.filter(call => call.action === "data_delete" || call.action === "delete_all")).toEqual([]);
  await panel.getByRole("button", { name: "Xóa dữ liệu đã lưu" }).click();
  await page.getByTestId("practice-delete-sheet").getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("Đã xóa dữ liệu đã lưu trong tài khoản.");
  expect(fixture.calls.filter(call => call.action === "data_delete")).toEqual([{ action: "data_delete" }]);
  expect(fixture.calls.filter(call => call.action === "delete_all")).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});
