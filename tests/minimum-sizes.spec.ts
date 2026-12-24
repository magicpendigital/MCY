// D1-8 (plan 2026-12-24-uiux-dot1-code, U8; Owner 24/12: G1–G3): safety, legal and navigation text is at least 12 px and the ways
// into an account are at least 44 px high, measured in the rendered page at 320 and 390 px. Not a device or iOS 15 check.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { installLearner, makeNotify, openProfile } from "./support/notificationsFake";

const current = (page: Page) => page.locator('.flow-screen[data-flow-current="true"]');
const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]').last();

/** Checks every match: font size, height, and that the words are neither cut nor wider than the screen. `oneLine` forbids wrapping. */
async function check(locator: Locator, min: { font: number; height?: number; oneLine?: boolean }) {
  await expect(locator.first()).toBeVisible();
  // A screen that is still sliding in is not where the reader sees it.
  await expect.poll(() => locator.first().evaluate(node => Math.round(node.closest(".flow-screen")?.getBoundingClientRect().left ?? 0))).toBe(0);
  const found = await locator.evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    // Only drawn words count: their smallest size and the rows they stand on; icons and empty boxes are left out.
    const sizes: number[] = [], lines = new Set<number>();
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (!walk.currentNode.textContent!.trim()) continue;
      sizes.push(parseFloat(getComputedStyle(walk.currentNode.parentElement!).fontSize));
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      for (const rect of Array.from(range.getClientRects())) if (rect.width > 1) lines.add(Math.round(rect.top));
    }
    return { text: node.textContent!.trim().slice(0, 60), font: Math.min(...sizes), height: box.height, lines: lines.size, cut: node.scrollWidth - node.clientWidth > 1 && getComputedStyle(node).display !== "inline", off: box.left < -0.5 || box.right > window.innerWidth + 0.5 };
  }));
  for (const item of found) {
    expect(item.font, `text size of "${item.text}"`).toBeGreaterThanOrEqual(min.font);
    if (min.height) expect(item.height, `height of "${item.text}"`).toBeGreaterThanOrEqual(min.height - 0.01);
    if (min.oneLine) expect(item.lines, `"${item.text}" stays on one line`).toBe(1);
    expect(item.cut, `"${item.text}" is cut`).toBe(false);
    expect(item.off, `"${item.text}" leaves the screen`).toBe(false);
  }
}
async function openGuest(page: Page) {
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
}
/** The welcome footer holds everything it shows: nothing sticks out of its slot and nothing overlaps. */
async function welcomeFits(page: Page) {
  const layout = await footer(page).evaluate(slot => {
    const box = slot.getBoundingClientRect();
    const parts = Array.from(slot.querySelectorAll(".mcy-action, .mcy-welcome-auth, small")).filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect());
    return { top: box.top, bottom: Math.min(box.bottom, window.innerHeight), parts: parts.map(part => [part.top, part.bottom]) };
  });
  layout.parts.forEach(([top, bottom], index) => {
    expect(top).toBeGreaterThanOrEqual(index ? layout.parts[index - 1][1] - 0.01 : layout.top);
    expect(bottom).toBeLessThanOrEqual(layout.bottom + 0.01);
  });
}

for (const width of [320, 390]) {
  const size = { width, height: width === 320 ? 568 : 844 };
  test.describe(`${width} px`, () => {
    test.use({ viewport: size });

    test("welcome: both account buttons are 44 px targets and the note is readable", async ({ page }) => {
      await page.goto("/?mode=web");
      await check(page.locator(".mcy-welcome-auth button"), { font: 13, height: 44, oneLine: true });
      await check(page.locator(".mcy-welcome-footer small"), { font: 12 });
      await welcomeFits(page);
    });

    test("guest: navigation, account card, security and privacy", async ({ page }) => {
      await openGuest(page);
      await check(page.locator(".mcy-bottom-nav button"), { font: 12, height: 44, oneLine: true });
      await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
      const account = page.locator(".mcy-account-home");
      await expect(account.locator(".mcy-lead")).toHaveText("Bạn có thể xem nội dung mà không cần tài khoản.");
      await expect(account.locator(".mcy-profile-card p")).toHaveText("Có tài khoản, bạn xem lại được check-in đã đồng ý lưu khi đổi sang máy khác.");
      await check(account.getByRole("button", { name: "Tạo tài khoản", exact: true }), { font: 14, height: 52, oneLine: true });
      await check(account.getByRole("button", { name: "Đăng nhập", exact: true }), { font: 14, height: 44, oneLine: true });
      await check(account.locator(".mcy-info-note"), { font: 12 });

      await account.getByRole("button", { name: /Bảo mật tài khoản/ }).click();
      const security = current(page).locator(".mcy-account-detail");
      await expect(security.getByRole("heading", { level: 1 })).toHaveText("Bạn chưa đăng nhập.");
      await expect(security).not.toContainText("Email đăng nhập");
      await expect(security).not.toContainText("Thiết bị này");
      await check(security.getByRole("button"), { font: 14, height: 48, oneLine: true });
      await check(security.getByRole("link", { name: "Trang yêu cầu xóa tài khoản trên web" }), { font: 12, height: 44 });
      await page.getByRole("button", { name: "Quay lại", exact: true }).click();

      await account.getByRole("button", { name: /Quyền riêng tư và đồng ý/ }).click();
      const privacy = current(page).locator(".mcy-account-detail");
      await check(privacy.locator(".mcy-toggle-row > button"), { font: 12, height: 44 });
      // The large list (PR 20) puts the version after the name and lets it wrap: the name stays on one line.
      await check(privacy.locator(".mcy-policy-links a"), { font: 12, height: 44 });
      await check(privacy.locator(".mcy-policy-links a u"), { font: 12, oneLine: true });
      await check(privacy.locator(".mcy-policy-meta, .mcy-info-note, .mcy-consent-card"), { font: 12 });
    });

    test("consent: every word is at least 12 px and every choice is 48 px high", async ({ page }) => {
      await page.goto("/?mode=web&review-screen=consent");
      const consent = page.locator(".mcy-auth-page");
      await check(consent.locator(".mcy-consent-card, .mcy-form-error, .mcy-info-note"), { font: 12 });
      await check(consent.locator(".mcy-consent-card button, .mcy-consent-card a"), { font: 12, height: 48 });
    });

    test("safety: the fixed-text label, the check-in states and the reflection hint", async ({ page }) => {
      await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Mock</title>" }));
      await openGuest(page);
      await page.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).click();
      await check(page.locator(".mcy-chut-fixed-label"), { font: 12, oneLine: true });
      await page.getByRole("button", { name: "Về Hôm nay" }).click();
      await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
      await check(page.locator(".mcy-body-status-actions .mcy-choice"), { font: 12 });
      await page.locator(".mcy-checkin-skip").click();
      await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
      await page.locator(".mcy-course-play").click();
      // Scroll first: a click sent in the same frame as the scroll still lands on the video frame that was there before.
      const reflect = page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận" });
      await reflect.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await reflect.click();
      await expect(page.getByRole("heading", { name: "Sau buổi tập, cơ thể bạn thế nào?" })).toBeVisible();
      await check(page.locator(".mcy-reflection-hint"), { font: 12 });
    });

    test("signed in: sign out, email, password and deletion are 44 px targets", async ({ page }) => {
      await installLearner(page, makeNotify());
      await openProfile(page);
      await check(page.getByRole("button", { name: "Đăng xuất thiết bị này" }), { font: 13, height: 44, oneLine: true });
      await page.getByRole("button", { name: /Bảo mật tài khoản/ }).click();
      const security = current(page).locator(".mcy-account-detail");
      await expect(security.getByRole("heading", { level: 1 })).toHaveText("Kiểm soát email và phiên đang mở.");
      for (const name of ["Đổi email có xác minh", "Đặt hoặc đổi mật khẩu", "Xóa tài khoản và dữ liệu"]) await check(security.getByRole("button", { name }), { font: 12, height: 44 });
      await check(security.getByRole("link", { name: "Trang yêu cầu xóa tài khoản trên web" }), { font: 12, height: 44 });
      await check(security.locator(".mcy-inline-note, .mcy-info-note"), { font: 12 });
    });
  });
}

for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) test(`welcome in short landscape (${viewport.width} x ${viewport.height}) keeps 44 px account buttons`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto("/?mode=web");
  await check(page.locator(".mcy-welcome-auth button"), { font: 13, height: 44, oneLine: true });
  await expect(page.locator(".mcy-welcome-footer small")).toBeHidden();
  await welcomeFits(page);
});

test("the guest account buttons open the step they name", async ({ page }) => {
  await openGuest(page);
  for (const [name, heading] of [["Tạo tài khoản", "Tạo tài khoản nhanh bằng email"], ["Đăng nhập", "Chào mừng bạn quay lại"]]) {
    for (const place of ["profile", "security"]) {
      await page.goto("/?mode=web");
      if (await page.getByRole("button", { name: "Trải nghiệm thử" }).isVisible()) await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
      await footer(page).getByRole("button", { name: "Cá nhân", exact: true }).click();
      if (place === "security") await page.getByRole("button", { name: /Bảo mật tài khoản/ }).click();
      await current(page).getByRole("button", { name, exact: true }).last().click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }
  }
});
