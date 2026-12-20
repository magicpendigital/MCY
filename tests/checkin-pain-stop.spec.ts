import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// PL-01 (plans/active/2026-12-20-pl01-checkin-pain-stop.md; board "PL-01 · Check-in nhắc dừng khi đau", Owner 20/12/2026):
// when the learner picks "Đau nhức" on a body area or the overall state "Khó chịu", the check-in shows the approved stop
// sentence and the existing "Tôi đang đau hoặc khó chịu" button. The card informs; it never blocks the main button, writes nothing and
// is gone as soon as the choice changes. Fixture evidence only: it proves MCY's own screen, not a device or a clinician's reading.
const SENTENCE = "Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.";

async function openCheckin(page: Page) {
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hôm nay, cơ thể bạn cảm thấy thế nào?" })).toBeVisible();
}

async function recordRegion(page: Page, region: string, level: "Bình thường" | "Hơi mỏi" | "Đau nhức") {
  await page.locator(".mcy-region-list button").filter({ hasText: region }).first().click();
  await page.locator(".mcy-editor-options").getByRole("button", { name: level, exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
}

const notice = (page: Page) => page.getByTestId("checkin-pain-notice");

test("no notice before any choice, for Hơi mỏi, Bình thường and Mệt", async ({ page }) => {
  await openCheckin(page);
  await expect(notice(page)).toHaveCount(0);

  await recordRegion(page, "Cổ", "Hơi mỏi");
  await expect(page.locator(".mcy-region-list button").filter({ hasText: "Cổ" })).toContainText("Hơi mỏi");
  await expect(notice(page)).toHaveCount(0);

  await recordRegion(page, "Vai", "Bình thường");
  await expect(notice(page)).toHaveCount(0);

  const status = page.locator(".mcy-body-status-actions");
  await status.getByRole("button", { name: "Mệt", exact: true }).click();
  // Choosing an overall state with areas recorded asks first; confirm it.
  await page.getByRole("button", { name: "Đổi lựa chọn" }).click();
  await expect(status.getByRole("button", { name: "Mệt", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(notice(page)).toHaveCount(0);
});

test("Đau nhức on one area shows the approved sentence and the button; it stays while another area is only Hơi mỏi and goes when the pain is changed", async ({ page }) => {
  await openCheckin(page);
  await recordRegion(page, "Cổ", "Hơi mỏi");
  await expect(notice(page)).toHaveCount(0);

  await recordRegion(page, "Vai", "Đau nhức");
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText(SENTENCE);
  await expect(notice(page)).toHaveAttribute("role", "status");
  await expect(notice(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  // The notice sits in the screen body, above the fixed footer, and the button is a real 44 px target.
  const box = await notice(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).boundingBox();
  expect(box && box.height).toBeGreaterThanOrEqual(44);

  // Changing that area to Hơi mỏi removes the notice at once.
  await recordRegion(page, "Vai", "Hơi mỏi");
  await expect(notice(page)).toHaveCount(0);
});

test("the notice button opens the existing stop screen", async ({ page }) => {
  await openCheckin(page);
  await recordRegion(page, "Cổ", "Đau nhức");
  await notice(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).click();
  await expect(page.getByTestId("chut-pain")).toBeVisible();
  await expect(page.getByTestId("chut-pain")).toContainText(SENTENCE);
});

test("overall state Khó chịu shows the notice; Bình thường and Mệt remove it", async ({ page }) => {
  await openCheckin(page);
  const status = page.locator(".mcy-body-status-actions");
  await status.getByRole("button", { name: "Khó chịu", exact: true }).click();
  await expect(page.locator(".mcy-status-caption")).toContainText("Đã chọn: Khó chịu");
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText(SENTENCE);

  await status.getByRole("button", { name: "Mệt", exact: true }).click();
  await expect(notice(page)).toHaveCount(0);
  await status.getByRole("button", { name: "Khó chịu", exact: true }).click();
  await expect(notice(page)).toBeVisible();
  await status.getByRole("button", { name: "Bình thường", exact: true }).click();
  await expect(notice(page)).toHaveCount(0);
});

test("the notice does not block the main button; showing it changes no stored data and sends no write request", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", request => { if (request.method() !== "GET" && request.method() !== "OPTIONS" && !request.url().startsWith("data:")) writes.push(`${request.method()} ${request.url()}`); });
  await openCheckin(page);
  const storage = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])));
  const before = await storage();
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Khó chịu", exact: true }).click();
  await expect(notice(page)).toBeVisible();
  await page.waitForTimeout(500);
  // A regression guard, not proof by itself: the code path has no write; this fails if one is added later.
  expect(writes).toEqual([]);
  expect(await storage()).toBe(before);

  const main = page.getByRole("button", { name: "Tìm bài phù hợp" });
  await expect(main).toBeEnabled();
  await main.click();
  await expect(page.getByRole("heading", { name: "Hôm nay, cơ thể bạn cảm thấy thế nào?" })).toHaveCount(0);
});

test("the notice fits a 360 px screen with its text enlarged to about 150% and leaves the main button visible", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openCheckin(page);
  // The card text is in px, so scale it directly (about 150%) instead of relying on rem.
  await page.addStyleTag({ content: ".mcy-checkin-pain-notice p{font-size:22px !important}.mcy-checkin-pain-notice button{font-size:21px !important;min-height:64px !important}" });
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Khó chịu", exact: true }).click();
  await expect(notice(page)).toBeVisible();
  await notice(page).scrollIntoViewIfNeeded();
  const geometry = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="checkin-pain-notice"]')!.getBoundingClientRect();
    return { left: card.left, right: card.right, width: window.innerWidth, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  expect(geometry.left).toBeGreaterThanOrEqual(0);
  expect(geometry.right).toBeLessThanOrEqual(geometry.width);
  expect(geometry.overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: "Tìm bài phù hợp" })).toBeVisible();
});
