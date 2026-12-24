// D1-6 (plan 2026-12-24-uiux-dot1-code, U4): the consent screen links to the public texts, hides AI (off in 1.0) and "Nhận tin"
// for people who never turned them on, and keeps a way to withdraw for people who did. The consent RPCs are answered by a small
// fictional ledger on the .invalid backend, so every write the screen makes is recorded here. UI evidence only: it proves
// nothing about the SQL consent check. The "record" tests describe what was sent BEFORE this change and must keep passing.
import { expect, test, type Page } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState, type ConsentPurpose } from "../src/backend/learnerData";
import { installLearner, makeNotify, openProfile } from "./support/notificationsFake";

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
const required = [write("privacy", "granted", "privacy-review-0.1"), write("terms", "granted", "terms-review-0.1")];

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

test("record: agreeing writes only terms and privacy, with the same version codes as before", async ({ page }) => {
  const writes = await installLedger(page, {});
  await openConsent(page);
  await expect(agree(page)).toHaveText(/phiên bản 0\.1/);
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

test("the consent screen links to both public texts above the agree button and shows no AI or news choice", async ({ page }) => {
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
    // The public texts are not confirmed by the Owner yet (E1), so their numbers are not claimed here.
    await expect(box).not.toContainText(/0\.2|0\.8/);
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

test("Quyền riêng tư hides AI and news for people who never turned them on, with the same words on the switches", async ({ page }) => {
  await installLedger(page, current("terms", "privacy", "wellbeing_data"));
  await openPrivacy(page);
  await expect(page.getByText("Dùng check-in với trợ lý AI")).toHaveCount(0);
  await expect(page.getByText("Tin nội dung và marketing")).toHaveCount(0);
  await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Lưu phản hồi để dùng về sau" }).getByRole("button")).toHaveText(/Cho phép/);
  await expect(page.locator(".mcy-toggle-row").filter({ hasText: "Đồng ý chia sẻ với giáo viên" }).getByRole("button")).toHaveText("Không cho phép");
  // E1: these two lines go only when the Owner confirms that the public texts are approved.
  const panel = page.locator(".mcy-page").last();
  await expect(panel).toContainText("Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt.");
  await expect(panel).toContainText("Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng");
});

test("Quyền riêng tư lets someone who has news on withdraw once, and do not offer it again", async ({ page }) => {
  const writes = await installLedger(page, current("terms", "privacy", "wellbeing_data", "marketing", "ai_processing"));
  await openPrivacy(page);
  for (const title of ["Dùng check-in với trợ lý AI", "Tin nội dung và marketing"]) {
    const button = page.locator(".mcy-toggle-row").filter({ hasText: title }).getByRole("button");
    await expect(button).toHaveText(/Rút đồng ý/);
    await button.click();
    await expect(button).toHaveText("Không cho phép");
    await expect(button).toBeDisabled();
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
  await expect(row.getByRole("button")).toHaveText("Không cho phép");
  await expect(row.getByRole("button")).toBeDisabled();
  expect(writes).toEqual([{ ...write("marketing", "revoked"), source: "settings" }]);
  await openReminders();
  await expect(row).toHaveCount(0);
});
