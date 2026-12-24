// D1-7 (plan 2026-12-24-uiux-dot1-code, U7; Owner 24/12: F1–F5): shorter copy, and no AI offers while the AI client is off.
// The stop warnings, the pain buttons and "chưa phải chỉ định" stay; those are checked where they already were.
import { expect, test, type Page } from "@playwright/test";
import { installLearner, makeNotify, openProfile } from "./support/notificationsFake";

const current = (page: Page) => page.locator('.flow-screen[data-flow-current="true"]');
const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');
async function openGuest(page: Page) {
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
}

test("Hôm nay (guest): the rule label has no AI tail, the step list and the sign-in note are gone, check-in stays", async ({ page }) => {
  await openGuest(page);
  const home = page.locator(".mcy-home-page");
  await expect(page.getByTestId("chut-card").locator("small").first()).toHaveText("Gợi ý theo quy tắc");
  await expect(home).not.toContainText("chưa dùng AI");
  await expect(home).not.toContainText("BẠN SẼ ĐI QUA");
  await expect(home).not.toContainText("Khi đăng nhập, hồ sơ");
  await expect(home).toContainText("chưa phải chỉ định");
  await expect(home.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  await expect(home.getByRole("button", { name: "Bắt đầu check-in", exact: true })).toBeVisible();
});

test("a sequence says the pause once, only while lessons move on by themselves", async ({ page }) => {
  await openGuest(page);
  await page.getByRole("button", { name: /^Cổ và vai/ }).click();
  const reason = page.getByTestId("chut-sequence-reason");
  await expect(reason).toHaveText("Chút: Vì bạn chọn cổ và vai. Gợi ý theo quy tắc. Nghỉ 3 giây giữa các bài. Dừng nếu đau tăng.");
  const toggle = page.getByRole("switch", { name: "Tự chuyển sang bài tiếp", exact: true });
  await expect(current(page)).not.toContainText("chỉ lưu trên máy này");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(reason).toHaveText("Chút: Vì bạn chọn cổ và vai. Gợi ý theo quy tắc. Dừng nếu đau tăng.");
});

test("AI is off: no help article, no assistant block and no early-access row", async ({ page }) => {
  await openGuest(page);
  await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.getByRole("button", { name: /Hướng dẫn và liên hệ/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dùng thử sớm/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Hướng dẫn và liên hệ/ }).click();
  await expect(current(page).locator(".mcy-help-results button")).toHaveCount(3);
  await expect(current(page)).not.toContainText("AI dùng check-in");
  // Searching must not bring the hidden article back.
  await page.getByRole("textbox", { name: "Tìm hướng dẫn" }).fill("trợ lý");
  await expect(current(page).getByRole("status")).toContainText("Chưa tìm thấy hướng dẫn phù hợp.");
});

test("AI is off: Điều được nhớ keeps the memory block and the way to the consent list, without the assistant block", async ({ page }) => {
  await installLearner(page, makeNotify());
  await openProfile(page);
  await page.getByRole("button", { name: /được nhớ/ }).first().click();
  await expect(current(page)).toContainText("Chưa có ghi nhớ đang bật");
  await expect(current(page)).not.toContainText("Trợ lý");
  await expect(current(page).getByRole("button", { name: /Xem quyền theo mục đích/ })).toBeVisible();
});

test("Cách chọn bài học video is three points and keeps the medical note", async ({ page }) => {
  await openGuest(page);
  await footer(page).getByRole("button", { name: "Khám phá", exact: true }).click();
  await page.getByRole("button", { name: /Cách chọn bài học video/ }).click();
  await expect(current(page).locator(".mcy-article-body li")).toHaveText([
    "Bạn tự chọn: một chuỗi Chút hoặc từng bài trong Khám phá.",
    "MCY chưa chọn bài theo check-in; video chưa được đánh giá theo sức khỏe riêng của bạn.",
    "Tập theo nhịp của bạn, dừng nếu không phù hợp; ghi cảm nhận nếu bạn muốn.",
  ]);
  await expect(current(page).locator(".mcy-article-body p, .mcy-lead")).toHaveCount(0);
  await expect(current(page)).toContainText("không phải tư vấn y tế");
});
