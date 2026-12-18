// Slice U3 (plans/done/2026-12-06-ai-ui-build.md; boards AI7, AI8, AI9): the "Viết cho Chút" box, its free-text consent,
// the withdrawal in Quyền riêng tư, the 1 000-character counter, stop routing and the wait/Dừng/timeout states. Fixtures
// only (https://mcy-playwright.invalid stands in for the Edge function chut-intent-1); no staging, no real provider.
// A fixture pass is UI evidence, not RLS, auth, provider or device evidence.
import { expect, test, type Page, type Route } from "@playwright/test";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";
// B12 (Owner 19/12): Release 1.0 ships with AI_CLIENT_ENABLED = false, so the AI-only paths below cannot be reached in the
// build under test. Each such test is skipped (not deleted, not loosened) and runs again unchanged when the switch flips at M3.
const AI_OFF_SKIP = "AI client off for Release 1.0 (Owner 19/12, B12); runs again when AI_CLIENT_ENABLED flips at M3";

const actor = "11111111-1111-4111-8111-111111111111";
const VERSION = "ai-free-text-review-1.0";
type Capability = Record<string, unknown> | null;
const cap = (state: string, at: string | null = state === "none" ? null : "2026-12-05T03:00:00.000Z"): Capability => ({
  contract: "chut-intent-1", available: true, reason: null, consentRequired: state !== "granted", consentPolicyVersion: VERSION,
  freeTextConsent: { state, at, policyVersion: VERSION },
});
const AI_OFF: Capability = { contract: "chut-intent-1", available: false, reason: "disabled" };
type Interpret = (body: any, route: Route) => Promise<void> | void;
const UNCLEAR = "hôm nay thế nào"; // the device parser asks again: only this kind of sentence is ever sent

async function learner(page: Page, capability: Capability, options: { interpret?: Interpret; aiConsent?: boolean; signedIn?: boolean; ledgerFreeText?: boolean } = {}) {
  const calls = { interpret: [] as any[], consent: [] as any[], capability: 0 };
  if (options.signedIn !== false) {
    await page.addInitScript(({ actor }) => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify({ access_token: "fictional-ui-token", refresh_token: "fictional-ui-refresh", token_type: "bearer", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: { id: actor, email: "learner@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } })), { actor });
  }
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/mcy-ai-assistant")) {
      const body = route.request().postDataJSON();
      if (body.action === "capability" && body.contract === "chut-intent-1") {
        calls.capability += 1;
        return capability ? route.fulfill({ json: capability }) : route.fulfill({ status: 404, json: { error: "ai_temporarily_unavailable" } });
      }
      if (body.action === "capability") return route.fulfill({ json: { available: true, contractVersion: "reviewed-practice-1" } });
      if (body.action === "interpret" && body.contract === "chut-intent-1") {
        calls.interpret.push(body);
        if (!options.interpret) throw new Error("No interpret call is expected in this test");
        return options.interpret(body, route);
      }
      throw new Error(`Unexpected assistant request: ${JSON.stringify(body)}`);
    }
    if (path.endsWith("/rpc/record_my_consent")) {
      calls.consent.push(route.request().postDataJSON());
      return route.fulfill({ json: "99999999-9999-4999-8999-999999999999" });
    }
    if (path.endsWith("/profiles")) return route.fulfill({ json: { id: actor, display_name: "UI fixture", locale: "vi-VN", preferences: {} } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { terms: true, privacy: true, ai_processing: options.aiConsent !== false, wellbeing_data: false, ...(options.ledgerFreeText === undefined ? {} : { ai_free_text: options.ledgerFreeText }) } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: { terms: "terms-review-0.1", privacy: "privacy-review-0.1", ai_processing: "ai-processing-review-1.0", ...(options.ledgerFreeText ? { ai_free_text: VERSION } : {}) } });
    if (path.endsWith("/checkins")) return route.fulfill({ json: [] });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (path.endsWith("/reading-published/manifest.json") || path.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (path.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (path.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (path.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    throw new Error(`Unmocked fixture request: ${path}`);
  });
  return calls;
}
const current = (page: Page) => page.locator("[data-testid=flow-current][data-flow-current=true]");
const box = (page: Page) => current(page).getByTestId("chut-text");
const input = (page: Page) => box(page).getByTestId("chut-text-input");
/** A signed-in learner lands on Hôm nay once the session loads (the guest welcome may flash first and is replaced). */
async function openToday(page: Page, guest = false) {
  await page.goto("/?mode=web");
  if (guest) {
    const start = page.getByRole("button", { name: "Trải nghiệm thử" });
    await expect(start.or(current(page).getByTestId("chut-card"))).toBeVisible();
    if (await start.isVisible()) await start.click();
  }
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
}
async function write(page: Page, text: string) {
  await input(page).fill(text);
  await box(page).getByTestId("chut-text-send").click();
}
async function openPrivacy(page: Page) {
  await page.locator(".flow-fixed-footer").getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
}
async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll("[data-testid=chut-text], [data-testid=chut-text] *, [data-testid=chut-text-consent], [data-testid=chut-text-consent] *").forEach(el => {
      const e = el as HTMLElement;
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible" && e.tagName !== "TEXTAREA" && !e.classList.contains("mcy-visually-hidden")) out.push(`${e.tagName}.${e.className}`);
    });
    const card = document.querySelector("[data-testid=chut-text]") as HTMLElement | null;
    if (card) { const r = card.getBoundingClientRect(); const p = card.closest(".mcy-page")?.getBoundingClientRect(); if (p && (r.left < p.left - 1 || r.right > p.right + 1)) out.push("box wider than page"); }
    return out;
  });
  expect(overflow).toEqual([]);
}

test.describe("Chút text box", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("absent for a guest, with AI off, and without current AI consent; the Chút card is unchanged", async ({ page }) => {
    await learner(page, cap("granted"), { signedIn: false });
    await openToday(page, true);
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
    await expect(page.getByTestId("chut-text")).toHaveCount(0);
    await expect(page.getByTestId("chut-text-declined")).toHaveCount(0);
  });

  test("absent when the server reports AI off", async ({ page }) => {
    const calls = await learner(page, AI_OFF);
    await openToday(page);
    // B12: with the AI client off the capability is not even asked (stronger than "asked and told no").
    if (AI_CLIENT_ENABLED) await expect.poll(() => calls.capability).toBeGreaterThan(0);
    else { await page.waitForTimeout(500); expect(calls.capability).toBe(0); }
    await expect(page.getByTestId("chut-text")).toHaveCount(0);
  });

  test("AI client off (Release 1.0): every server gate open, yet no request reaches mcy-ai-assistant and no AI surface shows", async ({ page }) => {
    test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
    const assistant: string[] = [];
    page.on("request", request => { if (request.url().includes("/functions/v1/mcy-ai-assistant")) assistant.push(request.url()); });
    // The server would offer everything: chut-intent box granted, practice capability ready, AI and free-text consent current.
    await learner(page, cap("granted"), { ledgerFreeText: true });
    await openToday(page);
    await expect(current(page).getByTestId("chut-card")).toContainText("Chào bạn. Hôm nay bạn muốn tập gì?");
    await expect(page.getByTestId("chut-text")).toHaveCount(0);
    await expect(page.getByTestId("chut-text-declined")).toHaveCount(0);
    // The medical stop screen stays reachable without AI.
    await current(page).getByRole("button", { name: /Tôi đang đau hoặc khó chịu/ }).first().click();
    await expect(current(page).getByTestId("chut-pain")).toHaveAttribute("data-stop-kind", "medical");
    await page.getByRole("button", { name: "Quay lại", exact: true }).click();
    // Check-in offers no AI practice entry.
    await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
    await expect(page.getByRole("button", { name: "Tìm bài phù hợp" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toHaveCount(0);
    await page.getByRole("button", { name: "Quay lại", exact: true }).click();
    // Privacy: the existing free-text grant stays withdrawable, but no info card, consent sheet, free-tier card or placeholder.
    await openPrivacy(page);
    await expect(page.getByTestId("chut-text-privacy")).toBeVisible();
    await expect(page.getByTestId("chut-text-privacy-about")).toHaveCount(0);
    await expect(page.getByTestId("chut-text-consent")).toHaveCount(0);
    await expect(page.getByTestId("ai-free-tier-card")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("TODO-Owner");
    await page.waitForTimeout(500);
    expect(assistant).toEqual([]);
  });

  test("absent without the main ai_processing consent (no capability call is even made)", async ({ page }) => {
    const calls = await learner(page, cap("granted"), { aiConsent: false });
    await openToday(page);
    await page.waitForTimeout(500);
    await expect(page.getByTestId("chut-text")).toHaveCount(0);
    expect(calls.capability).toBe(0);
  });

  test("present with AI on; examples fill the box but never send; a sentence the device reads is never sent", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"));
    await openToday(page);
    await expect(box(page)).toBeVisible();
    await expect(current(page).getByTestId("chut-card")).toContainText("Chào bạn, mình là Chút. Hôm nay bạn thấy thế nào?");
    await expect(input(page)).toHaveAttribute("placeholder", "Kể cho Chút nghe hôm nay bạn thế nào…");
    await expect(box(page).getByTestId("chut-text-send")).toBeDisabled();
    await expect(box(page).getByTestId("chut-text-counter")).toHaveCount(0);
    await box(page).getByRole("button", { name: "10 phút cho lưng", exact: true }).click();
    await expect(input(page)).toHaveValue("10 phút cho lưng");
    expect(calls.interpret).toHaveLength(0);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "test-results/screenshots/chut-text/box-390.png", animations: "disabled" });
    await noOverflow(page);
    await box(page).getByTestId("chut-text-send").click();
    const result = box(page).getByTestId("chut-text-result");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute("data-source", "device");
    await expect(result.getByTestId("chut-text-tag")).toHaveText("Hiểu trên máy · không gửi đi");
    await expect(result.getByTestId("chut-text-chip-region")).toContainText("Lưng");
    await expect(result.getByTestId("chut-text-chip-minutes")).toContainText("10 phút");
    await expect(result.getByTestId("chut-text-chip-feel")).toContainText("Bắt nhịp");
    await result.getByTestId("chut-text-chip-minutes").click();
    await result.getByRole("button", { name: "15 phút", exact: true }).click();
    await expect(result.getByTestId("chut-text-chip-minutes")).toContainText("15 phút");
    await page.screenshot({ path: "test-results/screenshots/chut-text/understood-390.png", animations: "disabled" });
    await noOverflow(page);
    expect(calls.interpret).toHaveLength(0);
    await result.getByTestId("chut-text-open").click();
    await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  });

  test("1 000-character counter: hidden, then 'Còn N ký tự', then 'Vượt N ký tự' with send disabled and nothing cut", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    await learner(page, cap("granted"));
    await openToday(page);
    await input(page).fill("a".repeat(899));
    await expect(box(page).getByTestId("chut-text-counter")).toHaveCount(0);
    await input(page).fill("a".repeat(900));
    await expect(box(page).getByTestId("chut-text-counter")).toHaveText("Còn 100 ký tự");
    await input(page).fill("a".repeat(1000));
    await expect(box(page).getByTestId("chut-text-counter")).toHaveText("Còn 0 ký tự");
    await expect(box(page).getByTestId("chut-text-send")).toBeEnabled();
    await input(page).fill("a".repeat(1012));
    await expect(box(page).getByTestId("chut-text-counter")).toHaveText("Vượt 12 ký tự");
    await expect(box(page).getByTestId("chut-text-too-long")).toHaveText("Dài quá 1.000 ký tự. Bớt một chút rồi gửi nhé.");
    await expect(box(page).getByTestId("chut-text-send")).toBeDisabled();
    await expect(input(page)).toHaveAttribute("aria-invalid", "true");
    expect((await input(page).inputValue()).length).toBe(1012);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "test-results/screenshots/chut-text/over-limit-390.png", animations: "disabled" });
    await noOverflow(page);
  });

  test("consent: asked only when a sentence would be sent; no age field; agreeing records ai_free_text 1.0 and sends", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("none"), {
      interpret: (body, route) => route.fulfill({ json: { status: "answered", requestId: body.requestId, result: { kind: "intent", region: "hips-legs", minutes: 12, intent: "Thả lỏng" }, ranker: "ai" } }),
    });
    await openToday(page);
    await expect(box(page)).toHaveAttribute("data-mode", "ask");
    // A sentence the device reads needs no consent.
    await write(page, "đau lưng 15 phút thư giãn");
    await expect(box(page).getByTestId("chut-text-result")).toBeVisible();
    await expect(page.getByTestId("chut-text-consent")).toHaveCount(0);
    await box(page).getByRole("button", { name: "Viết lại", exact: true }).click();
    await write(page, UNCLEAR);
    const sheet = page.getByTestId("chut-text-consent");
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Gửi câu bạn viết cho AI?");
    await expect(sheet).toContainText("Chỉ câu bạn viết được gửi. Máy kiểm trước một danh sách từ an toàn; câu có từ trong danh sách thì không gửi.");
    await expect(sheet).toContainText("Danh sách không bắt được mọi cách nói. Đừng viết tên, số điện thoại, địa chỉ hay chuyện sức khỏe, riêng tư chi tiết.");
    await expect(sheet).toContainText("AI chỉ chọn bài đã duyệt. Không khuyên, không chẩn đoán.");
    await expect(sheet).toContainText("Không đồng ý vẫn dùng đủ gợi ý có sẵn.");
    await expect(sheet).toContainText("Khi bấm Đồng ý, bạn xác nhận: tôi từ 16 tuổi trở lên.");
    await expect(sheet.locator("input, select, textarea")).toHaveCount(0);
    await sheet.getByRole("button", { name: "AI làm gì và không làm gì" }).click();
    await expect(sheet.getByTestId("chut-text-info")).toContainText("Tên, email, mã tài khoản trong hồ sơ, check-in, lịch sử tập.");
    await expect(sheet.getByTestId("chut-text-info")).toContainText("máy chủ của Chút từ chối câu có tên, số điện thoại, email ở những dạng thường gặp. Không bắt được mọi dạng.");
    await expect(sheet.getByTestId("chut-text-policy-placeholder")).toHaveText("[TODO-Owner: link chính sách]");
    await page.waitForTimeout(500);
    await page.screenshot({ path: "test-results/screenshots/chut-text/consent-390.png", animations: "disabled" });
    await noOverflow(page);
    expect(calls.interpret).toHaveLength(0);
    await sheet.getByRole("button", { name: "Đồng ý", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect.poll(() => calls.consent.length).toBe(1);
    expect(calls.consent[0]).toMatchObject({ p_purpose: "ai_free_text", p_action: "granted", p_policy_version: VERSION, p_source: "settings" });
    expect(JSON.stringify(calls.consent[0])).not.toContain("learner@example.test");
    const result = box(page).getByTestId("chut-text-result");
    await expect(result).toHaveAttribute("data-source", "ai");
    await expect(result.getByTestId("chut-text-tag")).toHaveText("AI hiểu câu · chưa chọn bài");
    await expect(result.getByTestId("chut-text-chip-minutes")).toContainText("10 phút");
    await expect(result.getByTestId("chut-text-chip-feel")).toContainText("Thả lỏng");
    expect(calls.interpret).toHaveLength(1);
    expect(Object.keys(calls.interpret[0]).sort()).toEqual(["action", "contract", "requestId", "text"]);
    expect(calls.interpret[0].text).toBe(UNCLEAR);
    await expect(box(page)).toHaveAttribute("data-mode", "ready");
  });

  test("declining records a revoke, sends nothing, and leaves only the declined line", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("none"));
    await openToday(page);
    await write(page, UNCLEAR);
    await page.getByTestId("chut-text-consent").getByRole("button", { name: "Không, dùng gợi ý có sẵn", exact: true }).click();
    await expect.poll(() => calls.consent.length).toBe(1);
    expect(calls.consent[0]).toMatchObject({ p_purpose: "ai_free_text", p_action: "revoked", p_policy_version: VERSION });
    expect(calls.interpret).toHaveLength(0);
    await expect(current(page).getByTestId("chut-text-declined")).toHaveText("Đang dùng gợi ý có sẵn. Bật lại trong Cá nhân › Quyền riêng tư.");
    await expect(page.getByTestId("chut-text")).toHaveCount(0);
  });

  test("privacy: the free-text switch shows the grant and withdraws at once; ai-processing is untouched", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"));
    await page.goto("/?mode=web");
    await openPrivacy(page);
    const row = page.getByTestId("chut-text-privacy");
    await expect(row).toContainText("Gửi câu bạn viết cho AI");
    await expect(row).toContainText(/Đồng ý \d{1,2}\/\d{1,2} · bản 1\.0/);
    await row.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "test-results/screenshots/chut-text/privacy-390.png", animations: "disabled" });
    const toggle = row.locator(".mcy-toggle-row button");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("chut-text-privacy-result")).toHaveText("Đã tắt. Câu bạn viết không được gửi nữa.");
    await expect.poll(() => calls.consent.length).toBe(1);
    expect(calls.consent[0]).toMatchObject({ p_purpose: "ai_free_text", p_action: "revoked", p_policy_version: VERSION });
    await expect(row).toContainText("Chưa đồng ý");
    await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Dùng check-in với trợ lý AI" }).getByRole("button", { name: /Rút đồng ý/ })).toBeVisible();
  });

  test("privacy: a free-text grant can be withdrawn even when AI is off and ai_processing is off", async ({ page }) => {
    const calls = await learner(page, AI_OFF, { aiConsent: false, ledgerFreeText: true });
    await page.goto("/?mode=web");
    await openPrivacy(page);
    const row = page.getByTestId("chut-text-privacy");
    await expect(row).toContainText("Gửi câu bạn viết cho AI");
    await expect(row).toContainText("Đã đồng ý · bản 1.0");
    const toggle = row.locator(".mcy-toggle-row button");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toBeEnabled();
    await toggle.click();
    await expect.poll(() => calls.consent.length).toBe(1);
    expect(calls.consent[0]).toMatchObject({ p_purpose: "ai_free_text", p_action: "revoked", p_policy_version: VERSION });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("chut-text-privacy-result")).toHaveText("Đã tắt. Câu bạn viết không được gửi nữa.");
    await expect(page.getByTestId("chut-text-consent")).toHaveCount(0);
  });

  test("privacy: no row when there is no free-text grant and AI is off", async ({ page }) => {
    await learner(page, AI_OFF, { aiConsent: false });
    await page.goto("/?mode=web");
    await openPrivacy(page);
    await expect(page.getByRole("heading", { name: /Quyền riêng tư/ }).or(page.locator(".mcy-toggle-row").first())).toBeVisible();
    await expect(page.getByTestId("chut-text-privacy")).toHaveCount(0);
  });

  test("stop routing on the device: medical and self-harm open the stop screen, nothing is sent", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"));
    await openToday(page);
    await write(page, "đau dữ dội ở lưng");
    await expect(current(page).getByTestId("chut-pain")).toHaveAttribute("data-stop-kind", "medical");
    await expect(current(page).getByTestId("chut-stop-urgent")).toHaveCount(0);
    await page.getByRole("button", { name: "Quay lại", exact: true }).click();
    await expect(input(page)).toHaveValue("");
    await write(page, "dạo này tôi muốn tự tử");
    await expect(current(page).getByTestId("chut-pain")).toHaveAttribute("data-stop-kind", "self_harm");
    await expect(current(page).getByTestId("chut-stop-urgent")).toBeVisible();
    expect(calls.interpret).toHaveLength(0);
  });

  test("stop routing from the server: safety_stop self_harm opens the self-harm stop screen", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"), {
      interpret: (_body, route) => route.fulfill({ json: { status: "safety_stop", stopKind: "self_harm", messageKey: "chut.stop.self_harm" } }),
    });
    await openToday(page);
    await write(page, UNCLEAR);
    await expect(current(page).getByTestId("chut-pain")).toHaveAttribute("data-stop-kind", "self_harm");
    expect(calls.interpret).toHaveLength(1);
  });

  test("a sentence with identifiers is kept with the message; a server error falls back to asking for the area", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    let answer = 0;
    await learner(page, cap("granted"), {
      interpret: (_body, route) => (answer++ === 0
        ? route.fulfill({ status: 400, json: { error: "message_contains_identifiers" } })
        : route.fulfill({ status: 503, json: { error: "ai_temporarily_unavailable" } })),
    });
    await openToday(page);
    await write(page, UNCLEAR);
    await expect(box(page).getByTestId("chut-text-notice")).toHaveText("Máy chủ của Chút thấy câu có tên, số điện thoại hoặc email nên không gửi cho AI. Bỏ phần đó rồi gửi lại nhé.");
    await expect(input(page)).toHaveValue(UNCLEAR);
    await box(page).getByTestId("chut-text-send").click();
    // A failed send is never labelled "understood on the device": the sentence did leave the device.
    const ask = box(page).getByTestId("chut-text-ask");
    await expect(ask).toHaveAttribute("data-source", "fallback");
    await expect(ask.getByTestId("chut-text-tag")).toHaveText("Chưa có trả lời từ AI · bạn chọn giúp");
    await expect(ask).not.toContainText("Hiểu trên máy");
    await expect(ask).toContainText("Bạn muốn tập vùng nào?");
    await ask.getByRole("button", { name: "Lưng", exact: true }).click();
    const result = box(page).getByTestId("chut-text-result");
    await expect(result.getByTestId("chut-text-chip-region")).toContainText("Lưng");
    await expect(result).toHaveAttribute("data-source", "fallback");
    await expect(result.getByTestId("chut-text-tag")).toHaveText("Chưa có trả lời từ AI · bạn chọn giúp");
  });

  test("a 409 is not resent: one call, then the neutral fallback", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"), {
      interpret: (_body, route) => route.fulfill({ status: 409, json: { error: "ai_context_changed" } }),
    });
    await openToday(page);
    await write(page, UNCLEAR);
    const ask = box(page).getByTestId("chut-text-ask");
    await expect(ask).toHaveAttribute("data-source", "fallback");
    await expect(ask.getByTestId("chut-text-tag")).toHaveText("Chưa có trả lời từ AI · bạn chọn giúp");
    await page.waitForTimeout(500);
    expect(calls.interpret).toHaveLength(1);
  });

  test("over the limit, a stop phrase still opens the stop screen at once; nothing is sent", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"));
    await openToday(page);
    const tail = " tôi muốn tự tử";
    const text = "a".repeat(1200 - tail.length) + tail;
    expect(text.length).toBe(1200);
    await input(page).fill(text);
    await expect(current(page).getByTestId("chut-pain")).toHaveAttribute("data-stop-kind", "self_harm");
    await expect(current(page).getByTestId("chut-stop-urgent")).toBeVisible();
    expect(calls.interpret).toHaveLength(0);
  });

  test("invisible characters alone count as empty: send stays disabled", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    const calls = await learner(page, cap("granted"));
    await openToday(page);
    await input(page).fill("​​﻿");
    await expect(box(page).getByTestId("chut-text-send")).toBeDisabled();
    await input(page).press("Enter").catch(() => undefined);
    await expect(box(page)).toHaveAttribute("data-phase", "edit");
    expect(calls.interpret).toHaveLength(0);
  });

  test("waiting: 'Chút vẫn đang đọc…' after 10 s, Dừng keeps the sentence, and 125 s falls back to the neutral state", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    await page.clock.install();
    const pending: Route[] = [];
    await learner(page, cap("granted"), { interpret: (_body, route) => { pending.push(route); } });
    await openToday(page);
    await write(page, UNCLEAR);
    const reading = box(page).getByTestId("chut-text-reading");
    await expect(reading).toContainText("Chút đang đọc câu của bạn…");
    await page.clock.fastForward(10_500);
    await expect(reading).toContainText("Chút vẫn đang đọc…");
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "test-results/screenshots/chut-text/reading-390.png", animations: "disabled" });
    await reading.getByTestId("chut-text-stop").click();
    await expect(input(page)).toHaveValue(UNCLEAR);
    await expect(box(page)).toHaveAttribute("data-phase", "edit");
    // A late answer after Dừng changes nothing.
    await pending[0]?.fulfill({ json: { status: "safety_stop", stopKind: "medical" } }).catch(() => undefined);
    await page.waitForTimeout(300);
    await expect(page.getByTestId("chut-pain")).toHaveCount(0);
    await box(page).getByTestId("chut-text-send").click();
    await expect(box(page).getByTestId("chut-text-reading")).toBeVisible();
    await page.clock.fastForward(125_500);
    await expect(box(page).getByTestId("chut-text-ask")).toHaveAttribute("data-source", "fallback");
    await expect(box(page).getByTestId("chut-text-ask").getByTestId("chut-text-tag")).toHaveText("Chưa có trả lời từ AI · bạn chọn giúp");
    for (const route of pending.slice(1)) await route.abort().catch(() => undefined);
  });
});

test.describe("Chút text box, wide screen", () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test("box, consent sheet and result at 1280 px without overflow", async ({ page }) => {
    test.skip(!AI_CLIENT_ENABLED, AI_OFF_SKIP);
    await learner(page, cap("none"));
    await openToday(page);
    await expect(box(page)).toBeVisible();
    await input(page).fill("Mình mỏi vai gáy, có 10 phút");
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "test-results/screenshots/chut-text/box-1280.png", animations: "disabled" });
    await noOverflow(page);
    await box(page).getByTestId("chut-text-send").click();
    await expect(box(page).getByTestId("chut-text-result").getByTestId("chut-text-chip-region")).toContainText("Cổ");
    await page.screenshot({ path: "test-results/screenshots/chut-text/understood-1280.png", animations: "disabled" });
    await noOverflow(page);
    await box(page).getByRole("button", { name: "Viết lại", exact: true }).click();
    await write(page, UNCLEAR);
    await expect(page.getByTestId("chut-text-consent")).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: "test-results/screenshots/chut-text/consent-1280.png", animations: "disabled" });
    await noOverflow(page);
  });
});
