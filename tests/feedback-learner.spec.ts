import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

// E3 wave 2a: the learner "Góp ý" form against a fictional mcy-feedback on the isolated .invalid backend.
// UI evidence only: it proves nothing about the real Edge Function, its limits or the database.
const origin = "https://mcy-playwright.invalid";
const endpoint = `${origin}/functions/v1/mcy-feedback`;
const key = "sb-mcy-playwright-auth-token";
const A = "66666666-6666-4666-8666-666666666666";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const draftKey = "mcy.feedback.draft.v1:guest";
const session = {
  access_token: "fictional-feedback-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "feedback-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const receipt = (duplicate = false) => ({ ok: true, receipt: { id: "77777777-7777-4777-8777-777777777777", created_at: new Date().toISOString(), duplicate, contact_stored: false, context_stored: true } });

type Sent = { body: Record<string, unknown>; authorization: string | undefined };
type Answer = (route: Route, index: number) => Promise<void>;

/** Guest: only the feedback endpoint is answered; anything else the guest app asks for gets a 500 and is listed. */
async function guestBackend(page: Page, answer: Answer) {
  const sent: Sent[] = [];
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(origin + "/**", async route => {
    const request = route.request();
    if (request.url() === endpoint && request.method() === "POST") {
      sent.push({ body: request.postDataJSON(), authorization: request.headers().authorization });
      return answer(route, sent.length - 1);
    }
    if (request.url() === endpoint) return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    return route.fulfill({ status: 500, json: {} });
  });
  return { sent };
}

const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');
async function openFeedback(page: Page, url = "/?mode=web", signedIn = false) {
  await page.goto(url);
  // A first-time guest sees the welcome once; a returning guest or an account opens straight into the app. For an account
  // the welcome can flash before the stored session is restored, so it is never clicked there.
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  const tab = footer(page).getByRole("button", { name: "Cá nhân", exact: true });
  if (!signedIn) {
    await expect(start.or(tab)).toBeVisible();
    if (await start.isVisible()) await start.click();
  }
  await tab.click();
  await page.getByRole("button", { name: /Góp ý.*Báo lỗi/ }).click();
  await expect(page.getByRole("radiogroup", { name: "Loại góp ý" })).toBeVisible();
}
const textArea = (page: Page) => page.getByRole("textbox", { name: "Nội dung góp ý" });
const sendButton = (page: Page) => page.getByTestId("fb-send");

test("a guest sends feedback by plain fetch without a token; the context preview shows what is sent", async ({ page }) => {
  const fixture = await guestBackend(page, route => route.fulfill({ status: 201, json: receipt() }));
  await openFeedback(page);
  await expect(sendButton(page)).toBeDisabled();
  await page.getByRole("radio", { name: "Lỗi" }).click();
  await expect(page.getByRole("radio", { name: "Lỗi" })).toHaveAttribute("aria-checked", "true");
  await textArea(page).fill("Video dừng khi tôi xoay ngang điện thoại.");
  await expect(page.locator("#fb-counter")).toHaveText("41 / 1000");
  await expect(page.getByTestId("fb-context")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("fb-context-preview")).toHaveText("Sẽ gửi: Phiên bản web · Màn: Cá nhân · Tiếng Việt");
  await expect(page.getByTestId("fb-guest-note")).toBeVisible();
  await expect(page.getByTestId("fb-contact")).toHaveCount(0);
  await page.screenshot({ path: "test-results/feedback-guest-form.png" });

  await sendButton(page).click();
  await expect(page.getByTestId("fb-sent")).toContainText("Đã gửi góp ý cho đội Một chút yoga.");
  await expect(page.getByTestId("fb-sent")).toBeFocused();
  expect(fixture.sent).toHaveLength(1);
  expect(fixture.sent[0].authorization).toBeUndefined();
  expect(fixture.sent[0].body).toMatchObject({
    kind: "bug", body: "Video dừng khi tôi xoay ngang điện thoại.", includeContext: true, allowContact: false,
    context: { screen: "profile", appVersion: "web", locale: "vi-VN" },
  });
  expect(String(fixture.sent[0].body.requestId)).toMatch(UUID);
  // The kept draft is cleared once the server confirmed it.
  expect(await page.evaluate(k => localStorage.getItem(k), draftKey)).toBeNull();
  await page.screenshot({ path: "test-results/feedback-sent.png" });
});

test("turning the context switch off sends no context", async ({ page }) => {
  const fixture = await guestBackend(page, route => route.fulfill({ status: 201, json: receipt() }));
  await openFeedback(page);
  await page.getByRole("radio", { name: "Ý tưởng" }).click();
  await textArea(page).fill("Thêm bài thở ngắn buổi tối.");
  await page.getByTestId("fb-context").click();
  await expect(page.getByTestId("fb-context-preview")).toHaveCount(0);
  await sendButton(page).click();
  await expect(page.getByTestId("fb-sent")).toBeVisible();
  expect(fixture.sent[0].body).toMatchObject({ kind: "idea", includeContext: false });
  expect(fixture.sent[0].body.context).toBeUndefined();
});

test("offline: the text is kept on this device, the send button waits, and nothing is sent on its own", async ({ page, context }) => {
  const fixture = await guestBackend(page, route => route.fulfill({ status: 201, json: receipt() }));
  await openFeedback(page);
  await page.getByRole("radio", { name: "Chưa hài lòng" }).click();
  await textArea(page).fill("Chữ hơi nhỏ trên điện thoại của tôi.");
  await context.setOffline(true);
  await expect(page.getByTestId("fb-offline")).toContainText("Bạn đang ngoại tuyến.");
  await expect(sendButton(page)).toBeDisabled();
  await page.screenshot({ path: "test-results/feedback-offline.png" });
  const kept = JSON.parse(String(await page.evaluate(k => localStorage.getItem(k), draftKey)));
  expect(kept).toMatchObject({ kind: "dislike", body: "Chữ hơi nhỏ trên điện thoại của tôi." });

  await context.setOffline(false);
  await expect(page.getByTestId("fb-offline")).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(fixture.sent).toHaveLength(0);
  // Closing and opening the app again restores the draft, still unsent.
  await openFeedback(page);
  await expect(textArea(page)).toHaveValue("Chữ hơi nhỏ trên điện thoại của tôi.");
  await expect(page.getByRole("radio", { name: "Chưa hài lòng" })).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(1000);
  expect(fixture.sent).toHaveLength(0);
});

test("errors map to safe copy: 429 is calm and never retried, an unclear answer keeps the text and reloads with the same id", async ({ page }) => {
  const answers: Answer[] = [
    route => route.fulfill({ status: 429, json: { error: "feedback_rate_limited" } }),
    route => route.fulfill({ status: 503, json: { error: "unavailable" } }),
    route => route.fulfill({ status: 500, json: { error: "internal stack trace here" } }),
    route => route.fulfill({ status: 200, json: receipt(true) }),
  ];
  const fixture = await guestBackend(page, (route, index) => answers[index](route, index));
  await openFeedback(page);
  await page.getByRole("radio", { name: "Lỗi" }).click();
  await textArea(page).fill("Nút phát không phản hồi.");
  await sendButton(page).click();
  await expect(page.getByTestId("fb-notice")).toHaveText("Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau.");
  await expect(page.getByTestId("fb-notice")).toHaveClass(/wait/);
  await expect(sendButton(page)).toHaveText("Gửi góp ý");
  await page.screenshot({ path: "test-results/feedback-rate-limited.png" });
  await page.waitForTimeout(1500);
  expect(fixture.sent).toHaveLength(1);

  // Board E0c screen 10: a 503 may have landed, so the learner is told it is unclear and reloads with the same id.
  await sendButton(page).click();
  await expect(page.getByTestId("fb-notice")).toHaveText("Chưa xác định góp ý đã được gửi hay chưa. Tải lại để đối chiếu trước khi gửi lại.");
  await expect(sendButton(page)).toHaveText("Tải lại");
  await expect(textArea(page)).toHaveValue("Nút phát không phản hồi.");
  await page.screenshot({ path: "test-results/feedback-uncertain.png" });
  await page.waitForTimeout(1000);
  expect(fixture.sent).toHaveLength(2);

  // An unknown server error never shows the raw text.
  await sendButton(page).click();
  await expect(page.getByTestId("fb-notice")).toHaveText("Chưa xác định góp ý đã được gửi hay chưa. Tải lại để đối chiếu trước khi gửi lại.");
  await expect(page.getByTestId("fb-notice")).not.toContainText("stack");
  await expect.poll(() => fixture.sent.length).toBe(3);
  await sendButton(page).click();
  await expect(page.getByTestId("fb-sent")).toBeVisible();
  const ids = fixture.sent.map(item => item.body.requestId);
  expect(new Set(ids).size).toBe(1);
});

test("device mode: leaving the text box or sending hides the keyboard", async ({ page }) => {
  // The answer is held back so the keyboard can be checked while the form is still sending.
  const fixture = await guestBackend(page, async route => { await new Promise(done => setTimeout(done, 1500)); await route.fulfill({ status: 201, json: receipt() }); });
  await openFeedback(page, "/?mode=review&device=iphone");
  const keyboard = page.getByTestId("keyboard-dock");
  await page.getByRole("radio", { name: "Lỗi" }).click();
  await textArea(page).click();
  await expect(keyboard).toHaveAttribute("data-visible", "true");
  await textArea(page).fill("Bàn phím che nút gửi.");
  // Focus moves to a control that is not a text field: the keyboard goes away with the blur.
  await page.getByRole("radio", { name: "Ý tưởng" }).click();
  await expect(keyboard).toHaveAttribute("data-visible", "false");

  // Sending while the text box still has focus hides the keyboard first.
  await textArea(page).click();
  await expect(keyboard).toHaveAttribute("data-visible", "true");
  await sendButton(page).dispatchEvent("click");
  await expect(keyboard).toHaveAttribute("data-visible", "false");
  expect(await page.getByTestId("fb-sent").count()).toBe(0);
  await expect(page.getByTestId("fb-sent")).toBeVisible();
  await expect(keyboard).toHaveAttribute("data-visible", "false");
  expect(fixture.sent).toHaveLength(1);
});

test("a signed-in learner sends with the account token and may allow contact", async ({ page }) => {
  const sent: Sent[] = [];
  const unexpected: string[] = [];
  await page.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value)); }, { key, value: session });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Feedback A", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    if (pathname.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (pathname.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (request.url() === endpoint && request.method() === "POST") {
      sent.push({ body: request.postDataJSON(), authorization: request.headers().authorization });
      return route.fulfill({ status: 201, json: { ...receipt(), receipt: { ...receipt().receipt, contact_stored: true } } });
    }
    if (request.url() === endpoint) return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  await openFeedback(page, "/?mode=web", true);
  await expect(page.getByTestId("fb-guest-note")).toHaveCount(0);
  await expect(page.getByTestId("fb-contact")).toHaveAttribute("aria-checked", "false");
  await page.getByRole("radio", { name: "Ý tưởng" }).click();
  await textArea(page).fill("Cho phép chọn nhạc nền nhẹ.");
  await page.getByTestId("fb-contact").click();
  await expect(page.getByText("Đội Một chút yoga thấy email tài khoản của bạn cho góp ý này.")).toBeVisible();
  await sendButton(page).click();
  await expect(page.getByTestId("fb-sent")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].authorization).toBe("Bearer fictional-feedback-a");
  expect(sent[0].body).toMatchObject({ kind: "idea", allowContact: true });
  expect(unexpected).toEqual([]);
});
