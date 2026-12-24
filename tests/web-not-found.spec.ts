import { expect, test } from "@playwright/test";

// S1 (board D1-9, Owner 24/12): the page a mistyped or old address gets, and what the root page shows before the app has drawn.
// Vercel is what answers with this file and status 404; that part is checked on the Preview URL.

for (const width of [320, 390, 1120]) {
  test(`404 page fits ${width}px, in light and dark, with controls of at least 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/404.html", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang" })).toBeVisible();
      await expect(page.getByText("Đường dẫn này không có hoặc đã đổi.")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const links = page.getByRole("link");
      await expect(links).toHaveText(["Mở Một chút yoga", "Điều khoản sử dụng", "Chính sách quyền riêng tư", "Yêu cầu xóa tài khoản"]);
      for (const link of await links.all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const open = (await links.first().boundingBox())!;
      if (width < 600) expect(open.width).toBe(width - 48);
      const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(background).toBe(colorScheme === "dark" ? "rgb(23, 33, 27)" : "rgb(255, 252, 247)");
      await page.screenshot({ path: `test-results/web-404-${width}-${colorScheme}.png` });
    }
  });
}

test("404 page button opens the app, and the app keeps the approved page title", async ({ page }) => {
  await page.goto("/404.html", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Mở Một chút yoga" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#root > *").first()).toBeAttached();
  await expect(page).toHaveTitle("Một chút yoga: bài yoga ngắn, miễn phí, tập tại nhà");
  await expect(page.locator(".mcy-boot")).toBeHidden();
});

test("the loading placeholder still draws the forest mark, name and slogan while the app loads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/src/main.tsx*", route => route.abort());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const boot = page.locator(".mcy-boot");
  await expect(boot).toBeVisible();
  await expect(boot).toHaveText("Một chút yogaVạn chút an yên");
  const mark = (await boot.locator("svg").boundingBox())!;
  expect([mark.width, mark.height]).toEqual([56, 56]);
  await page.screenshot({ path: "test-results/web-boot-390.png" });
});
