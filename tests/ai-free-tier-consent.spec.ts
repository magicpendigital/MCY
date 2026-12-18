// AI6 Bản A (plans/done/2026-12-05-ai-free-tier-consent.md): learner invite, result lines, privacy card, withdrawal and
// trial-ended note for the Gemini free-tier test consent. Fixtures only (https://mcy-playwright.invalid); no staging, no
// real provider. A fixture pass is UI evidence, not RLS, auth or device evidence.
import { expect, test, type Page } from "@playwright/test";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";

// B12 (Owner 19/12): Release 1.0 ships with AI_CLIENT_ENABLED = false; no free-tier test state is fetched and the invite and
// card cannot be reached (tests/ai-client-gate.test.mjs, tests/chut-text-box.spec.ts "AI client off"). The whole file is
// skipped, not loosened, and runs again unchanged when the switch flips at M3.
test.skip(!AI_CLIENT_ENABLED, "AI client off for Release 1.0 (Owner 19/12, B12); runs again when AI_CLIENT_ENABLED flips at M3");

const actor = "11111111-1111-4111-8111-111111111111";
const VERSION = "ai-free-tier-test-review-1.0";
type FreeTier = Record<string, unknown> | null;
const testOn = (state = "none", at: string | null = null): FreeTier => ({ mode: "on", endsAt: "2026-12-31T00:00:00.000Z", endedAt: null, consent: { state, at }, policyVersion: VERSION });
const testEnded = (state = "granted", at: string | null = "2026-12-02T03:00:00.000Z"): FreeTier => ({ mode: "ended", endsAt: null, endedAt: "2026-12-20T03:00:00.000Z", consent: { state, at }, policyVersion: VERSION });

async function learner(page: Page, freeTier: FreeTier, consentWrite: (body: any) => { status?: number; json: unknown } = () => ({ json: "99999999-9999-4999-8999-999999999999" })) {
  const writes: any[] = [];
  await page.addInitScript(({ actor }) => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify({ access_token: "fictional-ui-token", refresh_token: "fictional-ui-refresh", token_type: "bearer", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: { id: actor, email: "learner@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } })), { actor });
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/mcy-ai-assistant")) {
      const body = route.request().postDataJSON();
      if (body.action === "capability") return route.fulfill({ json: { available: true, contractVersion: "reviewed-practice-1", ...(freeTier ? { freeTierTest: freeTier } : {}) } });
      throw new Error("No model request is expected in this spec");
    }
    if (path.endsWith("/rpc/record_my_consent")) {
      const body = route.request().postDataJSON(); writes.push(body);
      const answer = consentWrite(body); return route.fulfill({ status: answer.status ?? 200, json: answer.json });
    }
    if (path.endsWith("/profiles")) return route.fulfill({ json: { id: actor, display_name: "UI fixture", locale: "vi-VN", preferences: {} } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { terms: true, privacy: true, ai_processing: true, wellbeing_data: false } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: { terms: "terms-review-0.1", privacy: "privacy-review-0.1", ai_processing: "ai-processing-review-1.0" } });
    if (path.endsWith("/checkins")) return route.fulfill({ json: [] });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (path.endsWith("/reading-published/manifest.json") || path.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (path.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (path.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (path.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    throw new Error(`Unmocked fixture request: ${path}`);
  });
  return writes;
}
async function openPractice(page: Page, first = true) {
  if (first) await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
}
async function openPrivacy(page: Page) {
  await page.locator(".flow-fixed-footer").getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
}
const invite = (page: Page) => page.getByTestId("ai-free-tier-invite");
const card = (page: Page) => page.getByTestId("ai-free-tier-card");
// The result line is a persistent (empty until filled) live region on each screen; read the one on the top screen
// (not the invite, which keeps its "current" markers while it slides out).
const result = (page: Page) => page.locator("[data-testid=flow-current][data-flow-current=true]:not(:has([data-testid=ai-free-tier-invite]))").getByTestId("ai-free-tier-result");
async function backToToday(page: Page, steps = 2) {
  for (let i = 0; i < steps; i += 1) await page.getByRole("button", { name: "Quay lại", exact: true }).click();
}
const viDate = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };

test("pilot in test mode is asked once with the exact Bản A text; agreeing records the separate consent", async ({ page }) => {
  const writes = await learner(page, testOn());
  await openPractice(page);
  await expect(invite(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Để Chút gợi ý riêng cho bạn" })).toBeVisible();
  await expect(invite(page)).toContainText("LỜI MỜI DÀNH CHO NHÓM THỬ");
  await expect(invite(page)).toContainText("Bạn được mời vào nhóm nhỏ thử trợ lý AI của Một chút yoga.");
  await expect(invite(page)).toContainText("Trợ lý phân tích những lựa chọn bạn đã đưa ra trong app để gợi ý bài tập hợp với bạn hôm nay.");
  await expect(invite(page).getByRole("note")).toHaveText("Trong giai đoạn thử, trợ lý chạy trên dịch vụ miễn phí của Google: Google có thể dùng nội dung được gửi để cải thiện sản phẩm của họ, và người của Google có thể đọc nội dung đó.");
  await expect(invite(page)).toContainText("Bạn có thể từ chối; Chút vẫn gợi ý như bình thường.");
  await expect(invite(page)).toContainText("Chút không gửi tên hay email của bạn.");
  await expect(invite(page)).toContainText("Gợi ý chỉ để tham khảo khi tập, không phải lời khuyên y tế. Bạn đổi ý lúc nào cũng được ở Cá nhân › Quyền riêng tư.");
  await expect(invite(page).getByRole("checkbox")).toHaveCount(0);
  await expect(invite(page)).not.toContainText("BẢN NHÁP");
  await expect(page.getByTestId("flow-current").getByTestId("ai-free-tier-invite")).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(800); // let the route slide-in settle before the evidence screenshot
  await page.screenshot({ path: "test-results/screenshots/ai-free-tier/invite-web.png", animations: "disabled" });
  await page.getByRole("button", { name: "Đồng ý, gợi ý riêng cho tôi", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(result(page)).toHaveText("Đã bật. Trong giai đoạn thử, Chút gợi ý riêng cho bạn.");
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ p_purpose: "ai_free_tier_test", p_action: "granted", p_policy_version: VERSION, p_source: "settings" });
  expect(JSON.stringify(writes[0])).not.toContain("learner@example.test");
  // Not asked again in this session.
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await openPractice(page, false);
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
});

test("privacy card: granted status, withdrawal without a confirm dialog, then the withdrawn state", async ({ page }) => {
  const at = "2026-12-03T02:30:00.000Z";
  const writes = await learner(page, testOn("granted", at));
  await page.goto("/?mode=web");
  await openPrivacy(page);
  await expect(card(page)).toContainText("Gợi ý riêng trong giai đoạn thử");
  await expect(card(page)).toContainText("Trợ lý AI phân tích lựa chọn của bạn để gợi ý bài tập. Giai đoạn thử chạy trên dịch vụ miễn phí của Google: Google có thể dùng nội dung được gửi để cải thiện sản phẩm, và người của Google có thể đọc.");
  await expect(card(page)).toContainText(`Đã đồng ý ngày ${viDate(at)}`);
  await expect(card(page).getByRole("button", { name: "Xem lại lời mời", exact: true })).toBeVisible();
  await card(page).scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/screenshots/ai-free-tier/privacy-granted-web.png", animations: "disabled" });
  await card(page).getByRole("button", { name: "Rút đồng ý", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card(page).getByTestId("ai-free-tier-result")).toHaveText("Đã tắt gợi ý qua dịch vụ thử của Google. Chút vẫn gợi ý như bình thường. Nội dung đã gửi trước đó không lấy lại được.");
  await expect(card(page)).toContainText("Bạn đang dùng gợi ý như bình thường.");
  await expect(card(page)).toContainText(/Chưa đồng ý · đã rút ngày \d{2}\/\d{2}\/\d{4}/);
  await expect(card(page).getByRole("button", { name: "Xem lời mời và đồng ý", exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ p_purpose: "ai_free_tier_test", p_action: "revoked", p_policy_version: VERSION });
  // The main AI consent was not touched.
  await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Dùng check-in với trợ lý AI" }).getByRole("button", { name: /Rút đồng ý/ })).toBeVisible();
  await card(page).getByRole("button", { name: "Xem lời mời và đồng ý", exact: true }).click();
  await expect(invite(page)).toBeVisible();
});

test("\"Để sau\" records a decline and shows the decline line", async ({ page }) => {
  const writes = await learner(page, testOn());
  await openPractice(page);
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(result(page)).toHaveText("Không sao. Chút vẫn gợi ý như bình thường. Muốn thử, bạn bật ở Cá nhân › Quyền riêng tư.");
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ p_purpose: "ai_free_tier_test", p_action: "revoked", p_policy_version: VERSION });
  // The line is one-shot: gone on the next visit to the practice screen and never repeated on the Privacy card.
  await backToToday(page);
  await openPractice(page, false);
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(result(page)).toHaveText("");
  await expect(invite(page)).toHaveCount(0);
  await backToToday(page);
  await openPrivacy(page);
  await expect(card(page)).toContainText("Chưa đồng ý");
  await expect(card(page).getByTestId("ai-free-tier-result")).toHaveText("");
});

test("a failed save keeps the invite open with the error line, and the error does not follow the learner elsewhere", async ({ page }) => {
  await learner(page, testOn(), () => ({ status: 500, json: { code: "XX000", message: "fixture failure" } }));
  await openPractice(page);
  await expect(invite(page).getByTestId("ai-free-tier-result")).toHaveText("");
  await expect(invite(page).getByTestId("ai-free-tier-result")).toHaveAttribute("aria-live", "polite"); // the live region exists before it is filled
  await page.getByRole("button", { name: "Đồng ý, gợi ý riêng cho tôi", exact: true }).click();
  await expect(invite(page).getByTestId("ai-free-tier-result")).toHaveText("Chưa lưu được lựa chọn của bạn. Kiểm tra kết nối rồi thử lại.");
  await expect(invite(page)).toBeVisible();
  await backToToday(page, 3);
  await openPrivacy(page);
  await expect(card(page)).toBeVisible();
  await expect(card(page).getByTestId("ai-free-tier-result")).toHaveText("");
});

test("a grant kept after the test ended: the card shows only its status line and \"Rút đồng ý\", no Google free-service text", async ({ page }) => {
  const at = "2026-12-02T03:00:00.000Z";
  await learner(page, testEnded("granted", at));
  await page.goto("/?mode=web");
  await openPrivacy(page);
  await expect(card(page)).toContainText(`Đã đồng ý ngày ${viDate(at)}`);
  await expect(card(page)).not.toContainText("dịch vụ miễn phí của Google");
  await expect(card(page)).not.toContainText("Bạn đang dùng gợi ý như bình thường.");
  await expect(card(page).getByRole("button")).toHaveCount(1);
  await expect(card(page).getByRole("button", { name: "Rút đồng ý", exact: true })).toBeVisible();
});

test("not asked without test state (not a pilot) or with an answer already given; no card for a non-pilot", async ({ page }) => {
  await learner(page, null);
  await openPractice(page);
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await openPrivacy(page);
  await expect(page.getByRole("heading", { name: "Mỗi mục đích có phạm vi riêng." })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("declined earlier: not asked again", async ({ page }) => {
  await learner(page, testOn("declined", "2026-12-01T00:00:00.000Z"));
  await openPractice(page);
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
});

test("trial ended: the note shows once and \"Đã hiểu\" dismisses it", async ({ page }) => {
  await learner(page, testEnded());
  await openPractice(page);
  const note = page.getByTestId("ai-free-tier-ended");
  await expect(note).toContainText("Giai đoạn thử AI đã kết thúc");
  await expect(note).toContainText(`Từ ngày ${viDate("2026-12-20T03:00:00.000Z")}, Chút không còn dùng dịch vụ miễn phí của Google. Lựa chọn AI của bạn giữ nguyên như trước. Nội dung đã gửi trong giai đoạn thử không lấy lại được.`);
  await expect(invite(page)).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/screenshots/ai-free-tier/ended-web.png", animations: "disabled" });
  await note.getByRole("button", { name: "Đã hiểu", exact: true }).click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" }).click();
  await expect(page.getByRole("heading", { name: "Gợi ý cho bạn" })).toBeVisible();
  await expect(page.getByTestId("ai-free-tier-ended")).toHaveCount(0);
});
