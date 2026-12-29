// D1-6 (plan 2026-12-24-uiux-dot1-code, U4): the consent screen links to the public texts, hides AI (off in 1.0) and "Nhận tin"
// for people who never turned them on, and keeps a way to withdraw for people who did. The consent RPCs are answered by a small
// fictional ledger on the .invalid backend, so every write the screen makes is recorded here. UI evidence only: it proves
// nothing about the SQL consent check. The "record" tests describe what was sent BEFORE this change and must keep passing.
import { expect, test, type Page } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState, REQUIRED_CONSENT_POLICY_VERSIONS, type ConsentPurpose } from "../src/backend/learnerData";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";
import { CONSENT_SAVE_TIMEOUT_MS } from "../src/backend/consentTimeLimit";
import { installLearner, learnerId, makeNotify, openProfile, origin } from "./support/notificationsFake";

type Row = { granted: boolean; version: string };
type Ledger = Partial<Record<ConsentPurpose, Row>>;
type Write = { purpose: string; action: string; version: string; source: string; channel: string };

const current = (...purposes: ConsentPurpose[]): Ledger =>
  Object.fromEntries(purposes.map(purpose => [purpose, { granted: true, version: CONSENT_POLICY_VERSIONS[purpose] }]));

async function installLedger(page: Page, ledger: Ledger) {
  await installLearner(page, makeNotify());
  const writes: Write[] = [];
  await page.route("**/rest/v1/rpc/get_my_consent_state", route => route.fulfill({ json: {
    ...emptyConsentState, ...Object.fromEntries(Object.entries(ledger).map(([purpose, row]) => [purpose, row!.granted])),
  } }));
  await page.route("**/rest/v1/rpc/get_my_consent_policy_versions", route => route.fulfill({
    json: Object.fromEntries(Object.entries(ledger).map(([purpose, row]) => [purpose, row!.version])),
  }));
  await page.route("**/rest/v1/rpc/record_my_consent", route => {
    const body = route.request().postDataJSON();
    writes.push({ purpose: body.p_purpose, action: body.p_action, version: body.p_policy_version, source: body.p_source, channel: body.p_channel });
    ledger[body.p_purpose as ConsentPurpose] = { granted: body.p_action === "granted", version: body.p_policy_version };
    return route.fulfill({ json: { ok: true } });
  });
  return writes;
}
const sorted = (writes: Write[]) => writes.slice().sort((a, b) => a.purpose.localeCompare(b.purpose));
const write = (purpose: ConsentPurpose, action: "granted" | "revoked", version = CONSENT_POLICY_VERSIONS[purpose] as string): Write =>
  ({ purpose, action, version, source: "onboarding", channel: "web" });
const required = [write("privacy", "granted", REQUIRED_CONSENT_POLICY_VERSIONS.privacy), write("terms", "granted", REQUIRED_CONSENT_POLICY_VERSIONS.terms)];

const agree = (page: Page) => page.locator(".mcy-consent-card.required button");
const card = (page: Page, title: string) => page.locator(".mcy-consent-card").filter({ hasText: title });
const goOn = async (page: Page) => {
  await page.locator(".mcy-consent-footer .mcy-action").click();
  await expect(page.locator(".mcy-consent-footer")).toHaveCount(0);
};
async function openConsent(page: Page) {
  await page.goto("/?mode=web");
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
}
async function openPrivacy(page: Page) {
  await openProfile(page);
  await page.getByRole("button", { name: /^Quyền riêng tư/ }).first().click();
  await expect(page.getByRole("heading", { name: "Mỗi mục đích có phạm vi riêng." })).toBeVisible();
}

test("record: agreeing writes only terms and privacy, with the required version codes", async ({ page }) => {
  const writes = await installLedger(page, {});
  await openConsent(page);
  // PL-03 (PR 19) words the button; the codes it records are those of PR 20 (0.2 / 0.8).
  await expect(agree(page)).toHaveText("Tôi đã đọc và đồng ý điều khoản sử dụng và chính sách quyền riêng tư.");
  await agree(page).click();
  await goOn(page);
  expect(sorted(writes)).toEqual(required);
});

test("record: choosing to save check-ins adds exactly one wellbeing event", async ({ page }) => {
  const writes = await installLedger(page, {});
  await openConsent(page);
  await agree(page).click();
  await card(page, "Lưu check-in cơ thể").getByRole("button").click();
  await goOn(page);
  expect(sorted(writes)).toEqual([...required, write("wellbeing_data", "granted")]);
});

test("record: optional choices that are already on stay on when the person only accepts the terms", async ({ page }) => {
  const writes = await installLedger(page, current("marketing", "ai_processing", "wellbeing_data"));
  await openConsent(page);
  await agree(page).click();
  await goOn(page);
  expect(sorted(writes)).toEqual(required);
});

// D1-10, copy A: a returning account with an older required version is told which text changed; the write is the same as before.
const older = { terms: "terms-review-0.1", privacy: "privacy-review-0.1" } as const;
const firstVisitLine = "Email của bạn đã được xác minh.";
const askAgain = "Bạn đọc lại rồi đồng ý để dùng tiếp tài khoản.";
for (const [title, stale, changed] of [
  ["both texts", ["terms", "privacy"], "Điều khoản sử dụng và chính sách quyền riêng tư"],
  ["the privacy policy only", ["privacy"], "Chính sách quyền riêng tư"],
  ["the terms only", ["terms"], "Điều khoản sử dụng"],
] as const) test(`someone who agreed to an older version of ${title} is told what changed`, async ({ page }) => {
  const ledger = current("terms", "privacy");
  for (const purpose of stale) ledger[purpose] = { granted: true, version: older[purpose] };
  const writes = await installLedger(page, ledger);
  await openConsent(page);
  await expect(page.getByTestId("consent-updated-notice")).toHaveText(`${changed} đã có bản mới. ${askAgain}`);
  await expect(page.locator(".mcy-consent-card.required")).not.toContainText(firstVisitLine);
  await agree(page).click();
  await goOn(page);
  expect(sorted(writes)).toEqual(required.filter(item => (stale as readonly string[]).includes(item.purpose)));
});

for (const [title, ledger] of [
  ["a first visit", {}],
  ["a withdrawn consent", { terms: { granted: false, version: older.terms }, privacy: { granted: false, version: older.privacy } }],
] as const) test(`${title} keeps the first-visit sentence`, async ({ page }) => {
  await installLedger(page, structuredClone(ledger) as Ledger);
  await openConsent(page);
  await expect(page.locator(".mcy-consent-card.required")).toContainText(firstVisitLine);
  await expect(page.getByTestId("consent-updated-notice")).toHaveCount(0);
});

test("the consent screen links to both public texts above the agree button and shows no AI or news choice", async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  await installLedger(page, {});
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await openConsent(page);
    const box = page.locator(".mcy-consent-card.required");
    for (const [name, path] of [["Điều khoản sử dụng (web)", "/terms.html"], ["Chính sách quyền riêng tư (web)", "/privacy.html"]]) {
      const link = box.getByRole("link", { name });
      await expect(link).toHaveAttribute("href", new RegExp(`${path.replace(".", "\\.")}$`));
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      const [linkBox, agreeBox] = [(await link.boundingBox())!, (await agree(page).boundingBox())!];
      expect(linkBox.height).toBeGreaterThanOrEqual(48);
      expect(linkBox.y + linkBox.height).toBeLessThanOrEqual(agreeBox.y + 0.5);
    }
    await expect(page.locator(".mcy-page > .mcy-lead")).toHaveText("Mỗi mục đích là một lựa chọn riêng.");
    await expect(page.locator(".mcy-consent-card > strong")).toHaveText([
      "Điều khoản dịch vụ và thông báo quyền riêng tư", "Lưu check-in cơ thể", "Chia sẻ với một giáo viên cụ thể",
    ]);
    await expect(page.locator(".mcy-page")).not.toContainText("AI");
    await expect(page.locator(".mcy-page")).toContainText("Từ chối lưu thì check-in chỉ còn trong phiên và không được ghi vào tài khoản.");
  }
});

test("someone who already turned news or AI on still sees that card and can withdraw", async ({ page }) => {
  const writes = await installLedger(page, current("marketing", "ai_processing"));
  await openConsent(page);
  for (const title of ["Nhận tin về nội dung mới", "Cho phép AI hỗ trợ trao đổi ngắn"]) {
    const button = card(page, title).getByRole("button");
    await expect(button).toHaveText(/Rút đồng ý/);
    await button.click();
    // The choice is still a draft: the card stays, so a wrong tap can be undone before Tiếp tục.
    await expect(button).toHaveText(/Không cho phép/);
  }
  await agree(page).click();
  await goOn(page);
  expect(sorted(writes)).toEqual([write("ai_processing", "revoked"), write("marketing", "revoked"), ...required]);
});

test("a refused save shows the whole reason in 12 px text and keeps the choices", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await installLedger(page, {});
  await openConsent(page);
  await page.route("**/rest/v1/rpc/record_my_consent", route => route.fulfill({ status: 500, json: { message: "fictional" } }));
  await agree(page).click();
  await page.locator(".mcy-consent-footer .mcy-action").click();
  const error = page.locator(".mcy-consent-footer-error");
  await expect(error).toBeVisible();
  const look = await error.evaluate(node => {
    const slot = node.closest(".flow-fixed-footer")!.getBoundingClientRect(), box = node.getBoundingClientRect();
    const button = node.parentElement!.querySelector(".mcy-action")!.getBoundingClientRect();
    return { size: parseFloat(getComputedStyle(node).fontSize), hidden: node.scrollHeight - node.clientHeight, top: box.top - slot.top, gap: button.top - box.bottom, bottom: window.innerHeight - button.bottom };
  });
  expect(look.size).toBeGreaterThanOrEqual(12);
  expect(look.hidden).toBeLessThanOrEqual(0);
  expect(look.top).toBeGreaterThanOrEqual(0);
  expect(look.gap).toBeGreaterThanOrEqual(0);
  expect(look.bottom).toBeGreaterThanOrEqual(0);
  await expect(agree(page)).toHaveAttribute("aria-pressed", "true");
});

// The tallest footer: a guest who came from Khám phá has a draft to accept or drop ("Bỏ nháp"), and a failed write adds the long reason.
for (const surface of ["web 320", "iphone", "pixel-10"] as const) test(`${surface}: the long reason and both draft buttons stay whole and reachable`, async ({ page }) => {
  if (surface === "web 320") await page.setViewportSize({ width: 320, height: 568 });
  const user = { id: learnerId, email: "draft@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
  const session = { access_token: "fictional-draft", refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(`${origin}/**`, route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/v1/otp")) return route.fulfill({ json: {} });
    if (path.endsWith("/auth/v1/verify")) return route.fulfill({ json: session });
    if (path.endsWith("/auth/v1/user")) return route.fulfill({ json: user });
    if (path.endsWith("/profiles")) return route.fulfill({ json: { user_id: learnerId, display_name: "Draft", locale: "vi-VN", body_display_preference: "neutral" } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: emptyConsentState });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: {} });
    if (path.endsWith("/record_my_consent")) return route.fulfill({ status: 500, json: { message: "fictional" } });
    if (path.endsWith("/checkins") || path.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    return route.fulfill({ status: 503, json: { error: "fixture_unavailable" } });
  });
  await page.goto(surface === "web 320" ? "/?mode=web" : `/?mode=review&device=${surface}`);
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  // A check-in left unsaved (the learner went back instead of saving it): this is what consent offers to move or drop.
  const flow = page.locator('[data-testid="flow-current"]').last();
  await flow.getByRole("button", { name: /^(Bắt đầu check-in|Ghi nhận hôm nay)$/ }).click();
  await flow.locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: "Khám phá", exact: true }).click();
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  await page.locator('[data-testid="flow-current"]').last().getByRole("button", { name: "Lưu bài này" }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.getByRole("button", { name: "Tạo tài khoản để giữ khi đổi máy" }).click();
  await page.getByLabel("Địa chỉ email").fill(user.email);
  await page.getByRole("button", { name: "Gửi mã xác minh", exact: true }).click();
  await page.getByLabel("Mã xác minh").fill("12345678");
  await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
  // A new account is offered a password first; consent follows once it is skipped.
  await page.getByRole("button", { name: /Để sau|Bỏ qua/ }).click();
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
  const footer = page.locator(".mcy-consent-footer");
  const buttons = [footer.locator(".mcy-action"), footer.getByRole("button", { name: "Bỏ nháp" })];
  await expect(buttons[1]).toBeVisible();
  await agree(page).click();
  await buttons[0].click();
  const error = footer.locator(".mcy-consent-footer-error");
  await expect(error).toContainText("Một lần ghi quyền chưa được xác nhận.");

  // Nothing spills out: the reason and both buttons sit inside the footer's own padding and the screen, and are on top there.
  const look = () => footer.evaluate(node => {
    const screen = (node.closest(".mobile-app-viewport") ?? document.documentElement).getBoundingClientRect();
    const own = node.getBoundingClientRect(), style = getComputedStyle(node);
    const parts = [".mcy-consent-footer-error", ".mcy-action", ".mcy-quiet-link"].map(selector => node.querySelector<HTMLElement>(selector)!);
    const rects = parts.map(part => part.getBoundingClientRect());
    return {
      cut: parts[0].scrollHeight - parts[0].clientHeight,
      above: rects[0].top - own.top - parseFloat(style.paddingTop),
      below: Math.min(own.bottom - parseFloat(style.paddingBottom), screen.bottom, window.innerHeight) - rects[2].bottom,
      gaps: [rects[1].top - rects[0].bottom, rects[2].top - rects[1].bottom],
      covered: parts.filter((part, index) => [rects[index].top + 3, rects[index].bottom - 3].some(y => !part.contains(document.elementFromPoint(rects[index].left + rects[index].width / 2, y)))).map(part => part.className),
      footerTop: own.top,
    };
  });
  const shown = await look();
  expect(shown.cut).toBeLessThanOrEqual(0);
  expect(shown.above).toBeGreaterThanOrEqual(-0.5);
  expect(shown.below).toBeGreaterThanOrEqual(-0.5);
  expect(Math.min(...shown.gaps)).toBeGreaterThanOrEqual(0);
  expect(shown.covered).toEqual([]);
  await page.screenshot({ path: `test-results/consent-draft-error-${surface.replace(" ", "-")}.png` });

  // The last line of the page can still be scrolled clear of the footer.
  const last = page.locator('[data-testid="flow-current"] .mcy-auth-page > .mcy-info-note');
  await last.evaluate(node => {
    for (let box = node.parentElement; box; box = box.parentElement) if (/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight) { box.scrollTop = box.scrollHeight; return; }
  });
  const note = (await last.boundingBox())!;
  expect(note.y + note.height).toBeLessThanOrEqual((await look()).footerTop + 0.5);
  for (const button of buttons) await button.click({ trial: true });
});

test("Quyền riêng tư hides AI and news for people who never turned them on, with the same words on the switches", async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  await installLedger(page, current("terms", "privacy", "wellbeing_data"));
  await openPrivacy(page);
  await expect(page.getByText("Dùng check-in với trợ lý AI")).toHaveCount(0);
  await expect(page.getByText("Tin nội dung và marketing")).toHaveCount(0);
  await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Lưu phản hồi để dùng về sau" }).getByRole("button")).toHaveText(/Cho phép/);
  await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Đồng ý chia sẻ với giáo viên" }).getByRole("button")).toHaveText("Không cho phép");
  // The two "review copy" lines went with PR 20, after the Owner approved the public texts.
  const panel = page.locator(".mcy-page").last();
  await expect(panel).not.toContainText("chính sách chính thức được phê duyệt");
  await expect(panel).not.toContainText("chưa phải văn bản pháp lý cuối cùng");
});

test("Quyền riêng tư lets someone who has AI or news on withdraw, and keeps the row for this visit", async ({ page }) => {
  test.skip(AI_CLIENT_ENABLED, "checks the Release 1.0 state only");
  const writes = await installLedger(page, current("terms", "privacy", "wellbeing_data", "marketing", "ai_processing"));
  await openPrivacy(page);
  for (const [title, offered] of [["Dùng check-in với trợ lý AI", "Đồng ý"], ["Tin nội dung và marketing", "Cho phép"]]) {
    const button = page.locator(".mcy-toggle-row").filter({ hasText: title }).getByRole("button");
    await expect(button).toHaveText(/Rút đồng ý/);
    await button.click();
    await expect(button).toHaveText(offered);
    await expect(button).toHaveAttribute("aria-pressed", "false");
  }
  const settings = (purpose: ConsentPurpose) => ({ ...write(purpose, "revoked"), source: "settings" });
  expect(writes).toEqual([settings("ai_processing"), settings("marketing")]);
});

test("Nhắc tập shows the same news purpose only while it is on, with its saved value and a way out", async ({ page }) => {
  const ledger = current("terms", "privacy", "wellbeing_data", "marketing", "notifications");
  const writes = await installLedger(page, ledger);
  const openReminders = async () => {
    await openProfile(page);
    await page.getByTestId("notification-bell").click();
    await page.getByTestId("open-reminder-settings").click();
    await expect(page.getByRole("heading", { name: "Nhắc tập theo lịch của bạn." })).toBeVisible();
  };
  await openReminders();
  const row = page.locator(".mcy-toggle-row").filter({ hasText: "Email cập nhật nội dung" });
  await expect(row.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await row.getByRole("button").click();
  await expect(row.getByRole("button")).toHaveText("Cho phép");
  await expect(row.getByRole("button")).toHaveAttribute("aria-pressed", "false");
  expect(writes).toEqual([{ ...write("marketing", "revoked"), source: "settings" }]);
  await openReminders();
  await expect(row).toHaveCount(0);
});

// A failed save must not show the internal code ("account_changed") or a server message; the app's own sentences stay.
const generic = "Chưa lưu được lựa chọn. Bạn thử lại sau nhé.";

test("a failed save shows a readable sentence, never the internal code", async ({ page }) => {
  await installLedger(page, {});
  await openConsent(page);
  await agree(page).click();
  // The stored session stops being usable between opening the screen and saving: the client throws "account_changed".
  await page.evaluate(() => {
    const key = "sb-mcy-playwright-auth-token";
    const session = JSON.parse(localStorage.getItem(key)!);
    session.user.email_confirmed_at = null;
    localStorage.setItem(key, JSON.stringify(session));
  });
  await page.locator(".mcy-consent-footer .mcy-action").click();
  await expect(page.locator(".mcy-consent-footer-error")).toHaveText(generic);
});

test("a failed read before saving keeps its own sentence", async ({ page }) => {
  await installLedger(page, {});
  await openConsent(page);
  await agree(page).click();
  await page.route("**/rest/v1/rpc/get_my_consent_state", route => route.fulfill({ status: 500, json: { message: "fictional" } }));
  await page.locator(".mcy-consent-footer .mcy-action").click();
  await expect(page.locator(".mcy-consent-footer-error")).toHaveText("Chưa lưu được lựa chọn: Chưa đối chiếu được quyền dữ liệu đã lưu. Hãy thử lại.");
});

test("onboarding shows a readable sentence when the profile cannot be saved", async ({ page }) => {
  await installLedger(page, {});
  await page.route("**/rest/v1/profiles*", route => route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.fulfill({ status: 500, json: { message: "account_changed" } }));
  await openConsent(page);
  await agree(page).click();
  await goOn(page);
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa hoàn tất được thiết lập tài khoản.");
});

// A save that never answers: the button must come back, with a sentence, instead of waiting for ever.
const hang = () => new Promise<void>(() => undefined);

test("a consent save with no answer ends after the limit, and trying again sends the same keys", async ({ page }) => {
  await page.clock.install();
  await installLedger(page, {});
  const keys: string[] = [];
  let answering = false;
  await page.route("**/rest/v1/rpc/record_my_consent", async route => {
    keys.push(route.request().postDataJSON().p_idempotency_key);
    if (!answering) return hang();
    return route.fallback();
  });
  await openConsent(page);
  await agree(page).click();
  const button = page.locator(".mcy-consent-footer .mcy-action");
  await button.click();
  await expect.poll(() => keys.length).toBe(2);
  await expect(button).toBeDisabled();
  await page.clock.fastForward(CONSENT_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-consent-footer-error")).toHaveText(generic);
  await expect(button).toBeEnabled();
  const first = keys.slice().sort();
  answering = true;
  await goOn(page);
  expect(keys.slice(2, 4).sort()).toEqual(first);
});

test("a session read that hangs never turns into a late consent write", async ({ page }) => {
  await page.clock.install();
  const writes = await installLedger(page, {});
  await openConsent(page);
  await agree(page).click();
  let release = () => undefined as void;
  const gate = new Promise<void>(resolve => { release = () => resolve(); });
  let reading = false;
  await page.route("**/rest/v1/rpc/get_my_consent_state", async route => { reading = true; await gate; return route.fallback(); });
  await page.locator(".mcy-consent-footer .mcy-action").click();
  await expect.poll(() => reading).toBe(true);
  await page.clock.fastForward(CONSENT_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-consent-footer-error")).toHaveText(generic);
  release();
  await page.clock.fastForward(5000);
  await page.waitForTimeout(500);
  expect(writes).toEqual([]);
});

test("a settings switch whose save has no answer gives up after the limit", async ({ page }) => {
  await page.clock.install();
  await installLedger(page, current("terms", "privacy", "wellbeing_data", "marketing"));
  await page.route("**/rest/v1/rpc/record_my_consent", hang);
  await openPrivacy(page);
  await page.locator(".mcy-toggle-row").filter({ hasText: "Tin nội dung và marketing" }).getByRole("button").click();
  await expect(page.getByText("Đang lưu lựa chọn quyền…")).toBeVisible();
  await page.clock.fastForward(CONSENT_SAVE_TIMEOUT_MS + 1000);
  await expect(page.locator(".mcy-form-error")).toContainText("Chưa xác định lựa chọn quyền đã được lưu hay chưa.");
  await expect(page.getByText("Đang lưu lựa chọn quyền…")).toHaveCount(0);
});

test("tapping again after an unanswered switch save sends the same event, not a new one", async ({ page }) => {
  await page.clock.install();
  await installLedger(page, current("terms", "privacy", "wellbeing_data", "marketing"));
  const sent: string[] = [];
  await page.route("**/rest/v1/rpc/record_my_consent", route => {
    const body = route.request().postDataJSON();
    sent.push(`${body.p_action} ${body.p_idempotency_key}`);
    return sent.length === 1 ? hang() : route.fallback();
  });
  await openPrivacy(page);
  const button = page.locator(".mcy-toggle-row").filter({ hasText: "Tin nội dung và marketing" }).getByRole("button");
  await button.click();
  await expect.poll(() => sent.length).toBe(1);
  await page.clock.fastForward(CONSENT_SAVE_TIMEOUT_MS + 1000);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(sent).toEqual([sent[0], sent[0]]);
});

test("a failed profile save and a failed sign-out show a sentence, never the server's words", async ({ page }) => {
  await installLedger(page, current("terms", "privacy", "wellbeing_data"));
  await page.route("**/rest/v1/profiles*", route => route.request().method() === "GET" ? route.fallback() : route.fulfill({ status: 500, json: { message: "fictional_server_code" } }));
  await openProfile(page);
  await page.getByRole("button", { name: /^Thông tin cá nhân/ }).first().click();
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa lưu được hồ sơ.");
  await page.getByRole("button", { name: "Hủy", exact: true }).click();
  await page.route("**/auth/v1/logout*", route => route.fulfill({ status: 500, json: { message: "fictional_server_code" } }));
  await page.getByRole("button", { name: "Đăng xuất thiết bị này", exact: true }).click();
  await page.getByTestId("sign-out-sheet").getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page.locator(".mcy-account-home .mcy-form-error")).toHaveText("Chưa đăng xuất được. Hãy thử lại.");
});
