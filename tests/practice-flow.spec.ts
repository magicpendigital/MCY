import { expect, test, type Page, type Route } from "@playwright/test";
import { SESSION } from "./fixtures/practice-harness.mjs";
import { makeState as makeAiOwnerState } from "./support/aiOwnerFake";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";
// B12 (Owner 19/12): Release 1.0 ships with AI_CLIENT_ENABLED = false, so the AI-only paths below cannot be reached in the
// build under test. Each such test is skipped (not deleted, not loosened) and runs again unchanged when the switch flips at M3.
const AI_OFF_SKIP = "AI client off for Release 1.0 (Owner 19/12, B12); runs again when AI_CLIENT_ENABLED flips at M3";

const actor = "11111111-1111-4111-8111-111111111111";
async function seedSession(page: Page) {
  await page.addInitScript(({ actor }) => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify({ access_token: "fictional-ui-token", refresh_token: "fictional-ui-refresh", token_type: "bearer", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: { id: actor, email: "learner@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } })), { actor });
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
}
async function learner(page: Page, handle: (route: Route, body: any) => Promise<void>, available = true, contractVersion = "reviewed-practice-1", capabilities: any[] = []) {
  await seedSession(page);
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/mcy-ai-assistant")) {
      const body = route.request().postDataJSON();
      if (body.action === "capability") { capabilities.push(body); return route.fulfill({ json: { available, contractVersion } }); }
      return handle(route, body);
    }
    if (path.endsWith("/profiles")) { const isB = route.request().headers().authorization?.endsWith("fictional-b-token"); return route.fulfill({ json: { id: isB ? "77777777-7777-4777-8777-777777777777" : actor, display_name: isB ? "B fixture" : "UI fixture", locale: "vi-VN", preferences: {} } }); }
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { terms: true, privacy: true, ai_processing: true, wellbeing_data: false } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: { terms: "terms-review-0.1", privacy: "privacy-review-0.1", ai_processing: "ai-processing-review-1.0" } });
    if (path.endsWith("/checkins")) return route.fulfill({ json: [] });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    // Khám phá asks once for the public reading manifest; a missing file means "nothing published".
    if (path.endsWith("/reading-published/manifest.json") || path.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (path.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (path.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    // X3/R3: the signed-in learner app reads account practice entries; an empty answer, the same line other fixtures use.
    if (path.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    throw new Error(`Unmocked fixture request: ${path}`);
  });
}
async function enterPractice(page: Page, query = "?mode=web") {
  await page.goto(`/${query}`);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
  // Board AI11: pace and guidance are asked only when the assistant needs them; the floor choice stays on the page.
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await page.getByRole("button", { name: "Không nằm sàn", exact: true }).click();
}
const choose = (page: Page) => page.getByRole("button", { name: "Chọn buổi từ danh mục đã duyệt" }).click();
const selected = (body: any) => ({ status: "selected", contextRevision: body.context.revision, requestId: body.requestId, plan: SESSION, reason: "5 phút · nhịp chậm · không nằm sàn. Nội dung từ danh mục đã duyệt." });

for (const device of ["iphone", "pixel-10"]) test(`reviewed plan and explicit start/reflection in ${device} simulator`, async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: selected(body) }); });
  await enterPractice(page, `?mode=review&device=${device}`); await choose(page);
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toContainText("Fictional reviewed session");
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toContainText("5 phút");
  expect(calls).toHaveLength(1); expect(calls[0].context.floor).toBe("avoid"); expect(calls[0]).not.toHaveProperty("history");
  await page.getByRole("region", { name: "Kế hoạch hôm nay" }).scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `test-results/screenshots/ux-ai/plan-fixture-${device}.png`, animations: "disabled" });
  await page.getByRole("region", { name: "Kế hoạch hôm nay" }).getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page.getByRole("region", { name: "Nội dung buổi tập" })).toBeVisible();
  expect(calls).toHaveLength(2); expect(calls[1]).toMatchObject({ action: "start_plan", sessionId: SESSION.id, contentVersion: SESSION.version });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `test-results/screenshots/ux-ai/practice-fixture-${device}.png`, animations: "disabled" });
  await page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận", exact: true }).click();
  await page.getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await expect(page.locator(".mcy-alert")).toContainText("không tự gợi bài");
  expect(calls).toHaveLength(2);
});

for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) test(`board AI11 result screen at ${size.width}px: rule suggestion first, Dừng keeps it silently, details behind i`, async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  await page.setViewportSize(size);
  let calls = 0; let release: () => void = () => {}; const delayed = new Promise<void>(resolve => { release = resolve; });
  await learner(page, async (route, body) => { calls++; await delayed; await route.fulfill({ json: selected(body) }).catch(() => {}); });
  await enterPractice(page);
  // The rule-based suggestion is there before any assistant request.
  const ruleCard = page.getByTestId("practice-rule-card");
  await expect(ruleCard).toBeVisible();
  expect(calls).toBe(0);
  await expect(page.getByText("AI chỉ chọn trong nội dung đã được duyệt.")).toBeHidden();
  await page.getByTestId("practice-ai-info").click();
  const aiSheet = page.getByTestId("practice-ai-info-sheet");
  await expect(aiSheet).toContainText("AI chỉ chọn trong nội dung đã được duyệt.");
  await expect(aiSheet).toContainText("Không gửi hội thoại trước đó");
  await page.waitForTimeout(500);   // screenshot only: let the sheet finish opening
  await page.screenshot({ path: `test-results/screenshots/ux-ai/result-ai-info-${size.width}.png`, animations: "disabled" });
  await aiSheet.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(aiSheet).toBeHidden();
  await choose(page); await expect.poll(() => calls).toBe(1);
  const wait = page.locator(".mcy-result-wait");
  await expect(wait).toContainText(/\S/);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `test-results/screenshots/ux-ai/result-waiting-${size.width}.png`, animations: "disabled" });
  await wait.getByRole("button").click();
  await expect(wait).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(ruleCard).toBeVisible();
  release();
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator(".mcy-result-page").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: `test-results/screenshots/ux-ai/result-rule-${size.width}.png`, animations: "disabled" });
  expect(calls).toBe(1);
});

// Answering the server's question changes the context revision; the screen asks again once with the answer, so the
// flow continues (pace, then guidance) and ends in a plan. One request per answer, no extra turn.
const clarify = (question: "pace" | "guidance") => (body: any) => ({ status: "clarification", contextRevision: body.context.revision, question });
async function answerPaceThenGuidance(page: Page, calls: any[]) {
  await choose(page);
  await page.getByRole("button", { name: "Nhịp chậm", exact: true }).click();
  await expect.poll(() => calls.length).toBe(2);
  await page.getByRole("button", { name: "Nhiều hướng dẫn", exact: true }).click();
  await expect.poll(() => calls.length).toBe(3);
}

test("clarification path: a pace answer, then a guidance answer, each re-asks once and ends in a plan", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => {
    calls.push(body);
    const reply = calls.length === 1 ? clarify("pace")(body) : calls.length === 2 ? clarify("guidance")(body) : selected(body);
    await route.fulfill({ json: reply });
  });
  await enterPractice(page);
  await answerPaceThenGuidance(page, calls);
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toContainText("Fictional reviewed session");
  expect(calls.map(c => c.action)).toEqual(["select_plan", "select_plan", "select_plan"]);
  expect(calls[0].context).toMatchObject({ pace: null, guidance: null, floor: "avoid" });
  expect(calls[1].context).toMatchObject({ pace: "slow", guidance: null, floor: "avoid" });
  expect(calls[2].context).toMatchObject({ pace: "slow", guidance: "more", floor: "avoid" });
  expect(new Set(calls.map(c => c.context.revision)).size).toBe(3);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(calls).toHaveLength(3);
});

test("start_plan pending shows neutral wording, not the search line", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let starts = 0; let release: () => void = () => {}; const delayed = new Promise<void>(resolve => { release = resolve; });
  await learner(page, async (route, body) => {
    if (body.action === "start_plan") { starts++; await delayed; }
    await route.fulfill({ json: selected(body) }).catch(() => {});
  });
  await enterPractice(page); await choose(page);
  const plan = page.getByRole("region", { name: "Kế hoạch hôm nay" });
  await plan.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect.poll(() => starts).toBe(1);
  await expect(plan.getByRole("button", { name: "Đang chuẩn bị bài…" })).toBeDisabled();
  await expect(page.getByText("Chút đang tìm bài hợp hơn…")).toHaveCount(0);
  release();
  await expect(page.getByRole("region", { name: "Nội dung buổi tập" })).toBeVisible();
});

test("no match and quota failure keep preferences and permit manual browsing without automatic retry", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0;
  await learner(page, async (route, body) => { calls++; if (calls === 1) await route.fulfill({ status: 429, json: { error: "ai_usage_limit_reached" } }); else await route.fulfill({ json: { status: "no_match", contextRevision: body.context.revision } }); });
  await enterPractice(page); await choose(page);
  await expect(page.getByRole("alert")).toContainText("giới hạn lượt");
  await expect(page.getByRole("button", { name: "Không nằm sàn", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(calls).toBe(1); await choose(page);
  await expect(page.locator(".mcy-result-nomatch")).toContainText("Chưa có bài nào thật hợp"); expect(calls).toBe(2);
  await page.getByRole("button", { name: "Tự chọn trong thư viện", exact: true }).click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible(); expect(calls).toBe(2);
});

test("late plan is discarded when current preferences change", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let release: () => void = () => {};
  const delayed = new Promise<void>(resolve => { release = resolve; });
  let received = false;
  await learner(page, async (route, body) => { received = true; await delayed; await route.fulfill({ json: selected(body) }).catch(() => {}); });
  await enterPractice(page); await choose(page); await expect.poll(() => received).toBe(true);
  await page.getByRole("button", { name: "Không nằm sàn", exact: true }).click(); release();
  await expect(page.getByRole("button", { name: "Không nằm sàn", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chọn buổi từ danh mục đã duyệt" })).toBeEnabled();
});

test("account switch invalidates pending plan and clears previous account preferences", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let release: () => void = () => {}; const delayed = new Promise<void>(resolve => { release = resolve; }); const calls: any[] = [];
  await learner(page, async (route, body) => {
    calls.push(body);
    if (calls.length === 1) return route.fulfill({ json: clarify("pace")(body) });
    if (calls.length === 2) return route.fulfill({ json: clarify("guidance")(body) });
    if (calls.length === 3) { await delayed; return route.fulfill({ json: selected(body) }).catch(() => {}); }
    return route.fulfill({ json: { status: "no_match", contextRevision: body.context.revision } });
  });
  // Account A answers pace and guidance; its third request is still pending when B signs in.
  await enterPractice(page); await answerPaceThenGuidance(page, calls);
  expect(calls[2].context).toMatchObject({ pace: "slow", guidance: "more" });
  await page.evaluate(() => { const key = "sb-mcy-playwright-auth-token"; const s = JSON.parse(localStorage.getItem(key)!); s.user.id = "77777777-7777-4777-8777-777777777777"; s.user.email = "b@example.test"; s.access_token = "fictional-b-token"; localStorage.setItem(key, JSON.stringify(s)); const channel = new BroadcastChannel(key); channel.postMessage({ event: "SIGNED_IN", session: s }); channel.close(); });
  await expect(page.getByRole("button", { name: "Không nằm sàn", exact: true })).toHaveAttribute("aria-pressed", "false"); release();
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toHaveCount(0);
  // Pace and guidance of account A are cleared too: B's next request carries none of them.
  await choose(page); await expect.poll(() => calls.length).toBe(4);
  expect(calls[3].context).toMatchObject({ pace: null, guidance: null, floor: "allowed" });
});

test("consent withdrawal through privacy invalidates pending plan and blocks a new request", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let release: () => void = () => {}; const delayed = new Promise<void>(resolve => { release = resolve; }); let calls = 0;
  await learner(page, async (route, body) => { calls++; await delayed; await route.fulfill({ json: selected(body) }).catch(() => {}); });
  await page.route("https://mcy-playwright.invalid/rest/v1/rpc/record_my_consent", route => route.fulfill({ json: "99999999-9999-4999-8999-999999999999" }));
  await enterPractice(page); await choose(page); await expect.poll(() => calls).toBe(1);
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  // Returning to privacy uses the real app navigation; no state injection.
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.locator('.flow-fixed-footer').getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
  const aiPrivacy = page.locator(".mcy-toggle-row").filter({ hasText: "Dùng check-in với trợ lý AI" });
  await aiPrivacy.getByRole("button", { name: /Rút đồng ý/ }).click();
  await expect(aiPrivacy.getByRole("button", { name: "Đồng ý", exact: true })).toBeVisible(); release();
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toHaveCount(0); expect(calls).toBe(1);
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.locator('.flow-fixed-footer').getByRole("button", { name: "Hôm nay", exact: true }).click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
  await expect(page.getByRole("button", { name: "Xem Quyền riêng tư" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chọn buổi từ danh mục đã duyệt" })).toHaveCount(0); expect(calls).toBe(1);
});

test("stop remains available offline and cannot trigger another model request", async ({ page, context }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0; await learner(page, async (route, body) => { calls++; await route.fulfill({ json: selected(body) }); });
  await enterPractice(page); await choose(page);
  await page.getByRole("region", { name: "Kế hoạch hôm nay" }).getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page.getByRole("region", { name: "Nội dung buổi tập" })).toBeVisible();
  await context.setOffline(true); await page.getByRole("button", { name: "Dừng tại đây", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bạn có thể dừng tại đây." })).toBeVisible();
  await expect(page.getByText("Nội dung an toàn này luôn hiện được khi mất mạng.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chọn buổi từ danh mục đã duyệt" })).toHaveCount(0);
  await expect(page.locator("audio")).toHaveCount(0); expect(calls).toBe(2);
});

test("late consent-save success cannot revoke AI consent of a different account", async ({ page }) => {
  await learner(page, async () => { throw new Error("Unexpected inference"); });
  let release: () => void = () => {}; const delayed = new Promise<void>(resolve => { release = resolve; }); let writes = 0;
  await page.route("https://mcy-playwright.invalid/rest/v1/rpc/record_my_consent", async route => { expect(route.request().headers().authorization).toBe("Bearer fictional-ui-token"); writes++; await delayed; await route.fulfill({ json: "99999999-9999-4999-8999-999999999999" }); });
  await page.goto("/?mode=web"); await page.locator('.flow-fixed-footer').getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
  const aiPrivacy = page.locator(".mcy-toggle-row").filter({ hasText: "Dùng check-in với trợ lý AI" });
  await aiPrivacy.getByRole("button", { name: /Rút đồng ý/ }).click(); await expect.poll(() => writes).toBe(1);
  await expect(aiPrivacy.getByRole("button", { name: /Rút đồng ý/ })).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Đang lưu lựa chọn quyền"); expect(writes).toBe(1);
  await page.evaluate(() => { const key = "sb-mcy-playwright-auth-token"; const s = JSON.parse(localStorage.getItem(key)!); s.user.id = "77777777-7777-4777-8777-777777777777"; s.user.email = "b@example.test"; s.access_token = "fictional-b-token"; localStorage.setItem(key, JSON.stringify(s)); const channel = new BroadcastChannel(key); channel.postMessage({ event: "SIGNED_IN", session: s }); channel.close(); });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("sb-mcy-playwright-auth-token")!).user.id)).toBe("77777777-7777-4777-8777-777777777777");
  // Wait for new-account hydration before releasing the old account's RPC reply.
  await expect(page.locator(".mcy-account-home h1")).toContainText("B fixture");
  const replied = page.waitForResponse(r => r.url().endsWith("/record_my_consent")); release(); await replied;
  await expect(aiPrivacy.getByRole("button", { name: /Rút đồng ý/ })).toBeVisible(); expect(writes).toBe(1);
});

test("closed capability preserves manual entry and never exposes a sample as reviewed AI content", async ({ page }) => {
  await learner(page, async () => { throw new Error("Unexpected model request"); }, false);
  await page.goto("/?mode=web"); await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tìm bài phù hợp", exact: true })).toBeVisible();
});

test("multimodal draft is readable on narrow web, preserves image ratio and pauses audio between sections", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const cloud: string[] = []; page.on("request", request => { if (/supabase|openrouter|mcy-playwright/.test(new URL(request.url()).hostname)) cloud.push(request.url()); });
  await page.goto("/?workspace=content-review&mode=web");
  await expect(page.getByRole("heading", { name: "Dành một khoảng cho buổi học" })).toBeVisible();
  expect((await page.getByRole("heading", { name: "Dành một khoảng cho buổi học" }).boundingBox())!.y).toBeLessThan(260);
  await expect(page.getByRole("note")).toContainText("chưa có audio tiếng Việt");
  const img = page.locator(".mcy-lesson-reader > img"); await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1280);
  await img.scrollIntoViewIfNeeded();
  expect(await img.evaluate(el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el; })).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const audio = page.locator("audio"); expect(await audio.evaluate((a: HTMLAudioElement) => a.autoplay)).toBe(false);
  await audio.evaluate((a: HTMLAudioElement) => a.play()); await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
  const old = await audio.elementHandle(); await page.getByRole("button", { name: "2 Chọn không gian của bạn" }).click();
  expect(await old!.evaluate((a: HTMLAudioElement) => a.paused)).toBe(true);
  await expect(page.getByRole("heading", { name: "Chọn không gian của bạn" })).toBeVisible();
  expect(await audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(true); expect(cloud).toEqual([]);
  await img.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/screenshots/ux-ai/draft-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator(".mcy-content-review").evaluate(el => { el.scrollTop = 0; });
  await page.screenshot({ path: "test-results/screenshots/ux-ai/draft-web.png" });
});

test("Owner uncertain save requires readback language and explicit reload refreshes version", async ({ page }) => {
  await seedSession(page); let reads = 0, saves = 0;
  const config = { enabled: false, model_id: "", system_prompt: "Fictional retained prompt not used by the reviewed selector.", temperature: .3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 };
  const aiState = makeAiOwnerState();   // S6: fictional budget/provider answers for the AI tab
  await page.route("https://mcy-playwright.invalid/functions/v1/owner-control-plane", async route => {
    const body = route.request().postDataJSON();
    if (body.action === "read_ai_budget") await route.fulfill({ json: { budget: aiState.budget, providers: aiState.providers } });
    else if (body.action === "read_ai_models") { const m = aiState.models[body.provider]; await route.fulfill({ status: m?.status ?? 503, json: m?.body ?? { error: "models_unavailable" } }); }
    else if (body.action === "read_ai") { reads++; await route.fulfill({ json: { config: { ...config, version_no: reads }, models: [{ id: "provider/model", name: "Fixture model", provider: "Fixture" }], provider: "openrouter", providerKeyConfigured: true, spendControlApproved: false, enableGateOpen: false, environment: "staging" } }); }
    else if (body.action === "save_ai") { saves++; await route.abort("failed"); }
    else await route.fulfill({ status: 400, json: { error: "invalid_request" } });
  });
  await page.goto("/?workspace=owner&mode=web");
  await page.getByRole("button", { name: "Cấu hình AI", exact: true }).click();  // W2: the page opens on Nội dung
  // S6: the legacy prompt is shown read-only in its own section; the limits form saves, and an unknown result is never resent.
  await page.getByRole("button", { name: /Cấu hình cũ \(chỉ đọc\)/ }).click();
  await expect(page.getByLabel("Prompt hội thoại trước đây · chỉ đọc")).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: /Tổng quan/ }).click();
  const readsBefore = reads;
  await page.getByRole("button", { name: "Lưu cấu hình" }).click();
  await expect(page.getByRole("alert")).toContainText("đã được lưu hay chưa"); expect(saves).toBe(1);
  await page.getByRole("alert").getByRole("button", { name: "Tải lại" }).click();
  await expect(page.getByText(`Cấu hình AI · V${readsBefore + 1}`, { exact: true })).toBeVisible(); expect(reads).toBe(readsBefore + 1); expect(saves).toBe(1);
});

test("the AI practice path is not offered when the check-in reports tiredness or discomfort, and is offered otherwise", async ({ page }) => {
  await learner(page, async route => { await route.fulfill({ status: 500, json: {} }); });   // the assistant must not even be asked
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  const status = page.locator(".mcy-body-status-actions");
  for (const label of ["Mệt", "Khó chịu"]) {
    await status.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tìm bài phù hợp" })).toBeVisible();   // manual browsing stays
  }
  await status.getByRole("button", { name: "Bình thường", exact: true }).click();
  // B12: with the AI client off (Release 1.0) the AI path is never offered, whatever the server says.
  if (AI_CLIENT_ENABLED) await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toBeVisible();
  else { await expect(page.getByRole("button", { name: "Tìm bài phù hợp" })).toBeVisible(); await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toHaveCount(0); }
});

// U4 (plans/done/2026-12-06-ai-u4-client-layer2.md, board AI11): the client asks for layer 2 ("reviewed-practice-2") and
// shows the server's pick (an id + version) only when it resolves in the loaded catalogue; anything else stays silent.
const V2 = "reviewed-practice-2";
const CHUT_BACK = { id: "chut-back", version: "175c123ea1f8dfe03a4fd74c1fdbbda87e704037f1d8ade4d26e78c45ee71001" };
const LESSON_VERSION = "a".repeat(64);
const pick = (body: any, choice: { kind: string; id: string; version: string }, ranker: "ai" | "rule" = "ai") => ({ status: "selected", requestId: body.requestId, contextRevision: body.context.revision, choice, ranker });
const flowCurrent = (page: Page) => page.locator("[data-testid=flow-current][data-flow-current=true]");
// U5 (plans/done/2026-12-07-ai-u5-three-parts.md, board AI11 stop 1): with a ready v2 capability the result screen asks layer 2
// on its own, once; no tap and no floor toggle before it (the floor toggle is a context change of its own, tested below).
async function enterLayer2(page: Page) {
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
}

test("layer 2: v2 capability and an automatic request on open; an AI lesson pick replaces the rule card and Bắt đầu opens that lesson", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = []; const capabilities: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: pick(body, { kind: "video_lesson", id: "video-gentle-02", version: LESSON_VERSION }) }); }, true, V2, capabilities);
  await enterLayer2(page);
  // The practice capability names v2 (the Chút text box asks separately under its own contract).
  expect(capabilities.some(c => c.contract === V2)).toBe(true);
  expect(capabilities.every(c => typeof c.contract === "string")).toBe(true);
  const card = page.getByTestId("practice-ai-pick-card");
  await expect(card).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ action: "select_plan", contract: V2 });
  expect(Object.keys(calls[0]).sort()).toEqual(["action", "context", "contract", "requestId"]);
  // Pace and guidance are hidden labels in layer 2: the automatic request leaves them empty, nothing asks for them.
  expect([calls[0].context.pace, calls[0].context.guidance]).toEqual([null, null]);
  await expect(card).toContainText("Gợi ý bởi AI · trong bài đã duyệt");
  await expect(card).toContainText("02 · Kéo giãn gân kheo nhẹ");
  await expect(card).toContainText("1:04");
  await expect(card).toContainText(/Hợp \d+ phút bạn chọn\./);
  await expect(card).not.toContainText("động tác");
  await expect(page.getByTestId("practice-rule-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chọn buổi từ danh mục đã duyệt" })).toHaveCount(0);
  await expect(page.locator(".mcy-result-list")).not.toContainText("02 · Kéo giãn gân kheo nhẹ");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await card.getByTestId("practice-ai-pick-why").click();
  await expect(page.getByTestId("practice-ai-pick-why-sheet")).toContainText("AI chỉ chọn một mã trong danh sách đã duyệt.");
  await page.getByTestId("practice-ai-pick-why-sheet").getByRole("button", { name: "Đóng", exact: true }).click();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/screenshots/ux-ai/layer2-lesson-pick.png", animations: "disabled" });
  await card.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(flowCurrent(page)).toContainText("Kéo giãn gân kheo nhẹ");
  expect(calls).toHaveLength(1);
});

test("layer 2: a rule-ranked Chút pick shows the rule tag and Bắt đầu opens the Chút sequence", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  await learner(page, async (route, body) => { await route.fulfill({ json: pick(body, { kind: "chut_sequence", ...CHUT_BACK }, "rule") }); }, true, V2);
  await enterLayer2(page);
  const card = page.getByTestId("practice-ai-pick-card");
  await expect(card).toContainText("Gợi ý theo quy tắc");
  await expect(card).not.toContainText("Gợi ý bởi AI");
  await expect(card).toContainText("Chút ·");
  await expect(card).toContainText("2:29");
  // U5 (board AI11 stops 4 and 5): the move count chip and the single-fit reason, both draft copy from the board.
  await expect(card).toContainText("4 động tác");
  await expect(card).toContainText("Bài duy nhất hợp lựa chọn của bạn.");
  await card.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(flowCurrent(page).getByTestId("chut-sequence")).toBeVisible();
});

const SILENT: ReadonlyArray<readonly [string, { status: number; json: unknown } | null]> = [
  ["ai_layer2_unavailable", { status: 503, json: { error: "ai_layer2_unavailable" } }],
  ["ai_temporarily_unavailable", { status: 503, json: { error: "ai_temporarily_unavailable" } }],
  ["a changed Chút version", null],
  ["an unknown lesson id", null],
  ["an extra key", null],
  ["another context revision", null],
  ["an unknown status", null],
];
for (const [name, reply] of SILENT) test(`layer 2 stays silent on ${name}: the rule card stays, no error`, async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0;
  await learner(page, async (route, body) => {
    calls++;
    if (reply) return route.fulfill(reply);
    const json = name === "a changed Chút version" ? pick(body, { kind: "chut_sequence", id: CHUT_BACK.id, version: "b".repeat(64) })
      : name === "an unknown lesson id" ? pick(body, { kind: "video_lesson", id: "video-gentle-999", version: LESSON_VERSION })
      : name === "another context revision" ? { ...pick(body, { kind: "chut_sequence", ...CHUT_BACK }), contextRevision: "00000000-0000-4000-8000-000000000000" }
      : name === "an unknown status" ? { status: "something_new", contextRevision: body.context.revision }
      : { ...pick(body, { kind: "chut_sequence", ...CHUT_BACK }), reason: "free text" };
    await route.fulfill({ json });
  }, true, V2);
  await enterLayer2(page);
  await expect.poll(() => calls).toBe(1);
  await expect(page.locator(".mcy-result-wait")).toHaveCount(0);
  await expect(page.getByTestId("practice-ai-pick-card")).toHaveCount(0);
  await expect(page.getByTestId("practice-rule-card")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  // No retry: a failed automatic request is not sent again for the same context.
  await page.waitForTimeout(1500);
  expect(calls).toBe(1);
});

test("layer 2 (U5): a v2 clarification is silent; nothing asks for pace or guidance and nothing is sent again", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: clarify("pace")(body) }); }, true, V2);
  await enterLayer2(page);
  await expect.poll(() => calls.length).toBe(1);
  await page.waitForTimeout(1500);
  expect(calls).toHaveLength(1);
  await expect(page.getByRole("button", { name: "Nhịp chậm", exact: true })).toHaveCount(0);
  await expect(page.locator(".mcy-result-ask")).toHaveCount(0);
  await expect(page.getByTestId("practice-rule-card")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("layer 2: no_match under v2 keeps the nearest rule suggestion line", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: { status: "no_match", contextRevision: body.context.revision } }); }, true, V2);
  await enterLayer2(page);
  await expect(page.getByText("Chưa có bài nào thật hợp. Đây là gợi ý gần nhất.")).toBeVisible();
  expect(calls.every(c => c.contract === V2)).toBe(true);
  await expect(page.getByTestId("practice-ai-pick-card")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.waitForTimeout(1200);
  expect(calls).toHaveLength(1);
});

test("layer 2 (U5): re-renders do not send a second automatic request", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0;
  await learner(page, async route => { calls++; await route.fulfill({ status: 503, json: { error: "ai_layer2_unavailable" } }); }, true, V2);
  await enterLayer2(page);
  await expect.poll(() => calls).toBe(1);
  // Opening and closing a sheet re-renders the screen several times without changing the context.
  for (let i = 0; i < 2; i++) {
    await page.getByTestId("practice-ai-info").click();
    await page.getByTestId("practice-ai-info-sheet").getByRole("button", { name: "Đóng", exact: true }).click();
    await expect(page.getByTestId("practice-ai-info-sheet")).toBeHidden();
  }
  await page.waitForTimeout(1500);
  expect(calls).toBe(1);
});

test("layer 2 (U5): a quick floor change sends only for the latest context, once per context", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ status: 503, json: { error: "ai_layer2_unavailable" } }); }, true, V2);
  await enterLayer2(page);
  await page.getByRole("button", { name: "Không nằm sàn", exact: true }).click();
  await expect.poll(() => calls.length).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  // Normally one request (the 600 ms pause absorbs the tap); a slow runner may also have sent the first context. Never more.
  expect(calls.length).toBeLessThanOrEqual(2);
  expect(new Set(calls.map(c => c.context.revision)).size).toBe(calls.length);
  expect(calls[calls.length - 1].context.floor).toBe("avoid");
});

test("layer 2 (U5): Dừng while the automatic request waits keeps the rule card and sends nothing more", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0; let release: () => void = () => {}; const held = new Promise<void>(resolve => { release = resolve; });
  await learner(page, async (route, body) => { calls++; await held; await route.fulfill({ json: pick(body, { kind: "video_lesson", id: "video-gentle-02", version: LESSON_VERSION }) }).catch(() => {}); }, true, V2);
  await enterLayer2(page);
  await expect(page.locator(".mcy-result-wait")).toBeVisible();
  await page.getByRole("button", { name: "Dừng tìm, giữ gợi ý này" }).click();
  await expect(page.locator(".mcy-result-wait")).toHaveCount(0);
  release();
  await page.waitForTimeout(1500);
  expect(calls).toBe(1);
  await expect(page.getByTestId("practice-rule-card")).toBeVisible();
  await expect(page.getByTestId("practice-ai-pick-card")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("layer 2 (U5): offline at open sends no automatic request and the rule card stays", async ({ page, context }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  let calls = 0;
  await learner(page, async route => { calls++; await route.fulfill({ status: 503, json: { error: "ai_layer2_unavailable" } }); }, true, V2);
  // First open online, so the screen's code is loaded (the dev server cannot serve a lazy chunk offline); it asks once.
  await enterLayer2(page);
  await expect.poll(() => calls).toBe(1);
  await page.getByRole("button", { name: "Quay lại" }).first().click();
  await context.setOffline(true);
  // A new open while offline: no automatic request at all.
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
  // The back transition may still hold the previous screen in the DOM for a moment: look at the newest copy.
  await expect(page.locator("main h1", { hasText: "Gợi ý cho bạn" }).last()).toBeVisible();
  await page.waitForTimeout(1500);
  expect(calls).toBe(1);
  await expect(page.getByTestId("practice-rule-card").last()).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a v1 server gets no automatic request; only the button asks", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: selected(body) }); });
  await enterPractice(page);
  await page.waitForTimeout(1500);
  expect(calls).toHaveLength(0);
  await choose(page);
  await expect.poll(() => calls.length).toBe(1);
});

test("a v1 server keeps the v1 request body (no contract field)", async ({ page }) => {
  test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
  const calls: any[] = []; const capabilities: any[] = [];
  await learner(page, async (route, body) => { calls.push(body); await route.fulfill({ json: selected(body) }); }, true, "reviewed-practice-1", capabilities);
  await enterPractice(page); await choose(page);
  await expect(page.getByRole("region", { name: "Kế hoạch hôm nay" })).toContainText("Fictional reviewed session");
  expect(capabilities.some(c => c.contract === V2)).toBe(true);
  expect(calls[0]).not.toHaveProperty("contract");
  expect(Object.keys(calls[0]).sort()).toEqual(["action", "context", "requestId"]);
});
