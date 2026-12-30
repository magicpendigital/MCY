// Saves that never get an answer: the button has to come back with a sentence. UI evidence only (every backend call is fictional).
import { expect, test, type Page } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";
import { PROFILE_SAVE_TIMEOUT_MS } from "../src/backend/profileTimeLimit";
import { CHECKIN_SAVE_TIMEOUT_MS } from "../src/app/checkinRecord";
import { installLearner, makeNotify, openProfile, origin } from "./support/notificationsFake";

const hang = () => new Promise<void>(() => undefined);
const userId = "88888888-8888-4888-8888-888888888888";
const SAVE = "/save_my_checkin_for_current_user_with_current_consent";
const current = (page: Page) => page.locator('[data-testid="flow-current"]').last();
const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');

test("an account edit whose profile save has no answer gives up, and trying again saves", async ({ page }) => {
  await page.clock.install();
  await installLearner(page, makeNotify());
  let writes = 0, answering = false;
  await page.route("**/rest/v1/profiles*", route => {
    if (route.request().method() === "GET") return route.fallback();
    writes++;
    return answering ? route.fulfill({ json: {} }) : hang();
  });
  await openProfile(page);
  await page.getByRole("button", { name: /^Thông tin cá nhân/ }).first().click();
  const save = page.getByRole("button", { name: "Lưu thay đổi" });
  await save.click();
  await expect.poll(() => writes).toBe(1);
  // One save at a time while the first is unanswered.
  await expect(page.getByRole("button", { name: "Đang lưu…" })).toBeDisabled();
  await page.clock.fastForward(PROFILE_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa lưu được hồ sơ.");
  answering = true;
  await save.click();
  await expect(page.locator(".mcy-form-error")).toHaveText("Hồ sơ đã lưu vào tài khoản.");
  expect(writes).toBe(2);
});

test("a session refresh that hangs past the limit never turns into a late profile write", async ({ page }) => {
  await page.clock.install();
  await installLearner(page, makeNotify());
  let writes = 0;
  await page.route("**/rest/v1/profiles*", route => {
    if (route.request().method() === "GET") return route.fallback();
    writes++;
    return route.fulfill({ json: {} });
  });
  await openProfile(page);
  await page.getByRole("button", { name: /^Thông tin cá nhân/ }).first().click();
  let release = () => undefined as void;
  const gate = new Promise<void>(resolve => { release = () => resolve(); });
  let refreshing = 0;
  const session = await page.evaluate(() => {
    const key = "sb-mcy-playwright-auth-token";
    const stored = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...stored, expires_at: Math.floor(Date.now() / 1000) - 60 }));
    return stored;
  });
  await page.route("**/auth/v1/token*", async route => {
    refreshing++;
    await gate;
    return route.fulfill({ json: { ...session, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 } });
  });
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect.poll(() => refreshing).toBeGreaterThan(0);
  await page.clock.fastForward(PROFILE_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa lưu được hồ sơ.");
  release();
  await page.clock.fastForward(5000);
  await page.waitForTimeout(500);
  expect(writes).toBe(0);
});

// A guest leaves a check-in unsaved, makes an account and accepts it being kept. The account's check-in save never answers.
async function draftAccount(page: Page, hasProfile: boolean) {
  const saves: Record<string, unknown>[] = [];
  const state = { answering: false };
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "slow-save@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
  const session = { access_token: "fictional-slow-save", refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  let consents = emptyConsentState;
  let versions: Record<string, string> = {};
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(`${origin}/**`, route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/auth/v1/otp")) return route.fulfill({ json: {} });
    if (path.endsWith("/auth/v1/verify")) return route.fulfill({ json: session });
    if (path.endsWith("/auth/v1/user")) return route.fulfill({ json: user });
    if (path.endsWith("/profiles")) {
      if (request.method() !== "GET") return route.fulfill({ json: {} });
      return route.fulfill({ json: hasProfile ? { user_id: userId, display_name: "Slow Save", locale: "vi-VN", body_display_preference: "neutral" } : [] });
    }
    if (path.endsWith("/record_my_consent")) {
      const body = request.postDataJSON() as { p_purpose: string; p_action: string; p_policy_version: string };
      consents = { ...consents, [body.p_purpose]: body.p_action === "granted" };
      versions = { ...versions, [body.p_purpose]: body.p_policy_version };
      return route.fulfill({ json: "fictional-event-id" });
    }
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: consents });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: { ...CONSENT_POLICY_VERSIONS, ...versions } });
    if (path.endsWith(SAVE)) {
      saves.push(request.postDataJSON() as Record<string, unknown>);
      return state.answering ? route.fulfill({ json: [{ checkin_id: "88000000-0000-4000-8000-000000000001", created_at: new Date().toISOString() }] }) : hang();
    }
    if (path.endsWith("/checkins") || path.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    return route.fulfill({ status: 503, json: { error: "fixture_unavailable" } });
  });
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await current(page).getByRole("button", { name: /^(Bắt đầu check-in|Ghi nhận hôm nay)$/ }).click();
  await current(page).locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await footer(page).getByRole("button", { name: "Khám phá", exact: true }).click();
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  await current(page).getByRole("button", { name: "Lưu bài này" }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.getByRole("button", { name: "Tạo tài khoản để giữ khi đổi máy" }).click();
  await page.getByLabel("Địa chỉ email").fill(user.email);
  await page.getByRole("button", { name: "Gửi mã xác minh", exact: true }).click();
  await page.getByLabel("Mã xác minh").fill("12345678");
  await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
  await page.getByRole("button", { name: /Để sau|Bỏ qua/ }).click();
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
  await current(page).getByRole("button", { name: /Tôi đã đọc và đồng ý/ }).click();
  await current(page).locator(".mcy-consent-card", { hasText: "Lưu check-in cơ thể" }).getByRole("button").click();
  return { saves, state };
}

test("the check-in that goes with consent gives up after the limit, and trying again keeps the same record", async ({ page }) => {
  test.setTimeout(60_000); // the check-in limit is a real 8 seconds (AbortSignal.timeout ignores page.clock)
  const { saves, state } = await draftAccount(page, true);
  const button = page.locator(".mcy-consent-footer .mcy-action");
  await button.click();
  await expect.poll(() => saves.length).toBe(1);
  await expect(button).toBeDisabled();
  await expect(page.locator(".mcy-consent-footer-error")).toHaveText("Lựa chọn của bạn đã lưu, nhưng check-in thì chưa. Bạn bấm “Xác nhận chuyển nháp” để thử lại nhé.", { timeout: CHECKIN_SAVE_TIMEOUT_MS + 4000 });
  await expect(button).toBeEnabled();
  await expect(button).toHaveText("Xác nhận chuyển nháp"); // the button the sentence names
  // Switching check-in saving off changes that button, so the sentence goes with it.
  const save = current(page).locator(".mcy-consent-card", { hasText: "Lưu check-in cơ thể" }).getByRole("button");
  await save.click();
  await expect(button).toHaveText("Tiếp tục với nháp trong phiên");
  await expect(page.locator(".mcy-consent-footer-error")).toHaveCount(0);
  await save.click();
  state.answering = true;
  await button.click();
  await expect(page.locator(".mcy-consent-footer")).toHaveCount(0);
  expect(saves).toHaveLength(2);
  expect(saves[1].p_idempotency_key).toBe(saves[0].p_idempotency_key);
});

test("the check-in that goes with onboarding gives up after the limit, and trying again keeps the same record", async ({ page }) => {
  test.setTimeout(60_000); // the check-in limit is a real 8 seconds (AbortSignal.timeout ignores page.clock)
  const { saves, state } = await draftAccount(page, false);
  await page.locator(".mcy-consent-footer .mcy-action").click();
  await expect(page.getByRole("heading", { name: "Chỉ thêm điều hữu ích." })).toBeVisible();
  await current(page).getByRole("button", { name: "Tiếp tục", exact: true }).click();
  const transfer = current(page).getByRole("button", { name: "Xác nhận chuyển nháp" });
  await transfer.click();
  await expect.poll(() => saves.length).toBe(1);
  await expect(transfer).toBeDisabled();
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa hoàn tất được thiết lập tài khoản.", { timeout: CHECKIN_SAVE_TIMEOUT_MS + 4000 });
  await expect(transfer).toBeEnabled();
  state.answering = true;
  await transfer.click();
  await expect(current(page).getByRole("heading", { name: "Chỉ thêm điều hữu ích." })).toHaveCount(0);
  expect(saves).toHaveLength(2);
  expect(saves[1].p_idempotency_key).toBe(saves[0].p_idempotency_key);
});

test("onboarding whose profile save has no answer gives up after the limit", async ({ page }) => {
  await page.clock.install();
  await installLearner(page, makeNotify());
  let writes = 0;
  await page.route("**/rest/v1/profiles*", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    writes++;
    return hang();
  });
  await page.goto("/?mode=web");
  const later = current(page).getByRole("button", { name: "Để sau", exact: true });
  await later.click();
  await expect.poll(() => writes).toBe(1);
  await page.clock.fastForward(PROFILE_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa hoàn tất được thiết lập tài khoản.");
  await expect(current(page).getByRole("button", { name: "Để sau", exact: true })).toBeEnabled();
});
