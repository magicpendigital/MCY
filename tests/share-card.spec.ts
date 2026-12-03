import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// X1 share cards (plan 2026-11-29-x1-share-cards, mock approved by the Owner 29/11). The YouTube player is the same
// controllable fake as chut-slice1.spec.ts. This proves the sheet, its choices and the device-only storage in a desktop
// browser; it does not prove the system share sheet, Instagram/Facebook, the Android app or a real iPhone (iOS 15).
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const PREFS_KEY = "mcy.share.v1";
const PHOTO_KEY = "mcy.share.photo.v1";
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
// 2×2 red PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==", "base64");

async function stubYouTube(page: Page) {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
}

// No published snapshot in these tests: answer at once instead of waiting on the fixture host's DNS failure (see chut-slice1).
test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
});

async function enterAsGuest(page: Page) {
  await stubYouTube(page);
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
}

/** Plays every clip of "Cổ và vai" to its end. CL1 (Owner 3/12): sharing follows a session watched to the end; a session
 * stopped early shows screen 7 without the share button. */
async function watchSequence(page: Page) {
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Cổ và vai/ }).first().click();
  const screen = current(page);
  await expect(screen.getByTestId("chut-sequence")).toBeVisible();
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  await page.evaluate(() => {
    const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
    player.duration = 40; player.state = 1;
    for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
    player.state = 0; player.options.events.onStateChange({ data: 0 });
  });
  await expect(screen.getByTestId("chut-countdown")).toContainText("Bài 1 vừa xong");
  const end = current(page).getByTestId("chut-end");
  for (let clip = 0; clip < 10 && !(await end.isVisible()); clip += 1) {
    await screen.getByTestId("chut-countdown").getByRole("button", { name: "Tiếp ngay" }).click();
    await page.evaluate(() => {
      const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
      player.duration = 40; player.state = 1;
      for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
      player.state = 0; player.options.events.onStateChange({ data: 0 });
    });
  }
  await expect(end).toBeVisible();
}

async function answer(page: Page, label: string) {
  await current(page).getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

const sheet = (page: Page) => page.getByTestId("share-sheet");

test("S1: the share button follows a good answer and opens the approved sheet", async ({ page }) => {
  await enterAsGuest(page);
  await watchSequence(page);
  await expect(current(page).getByTestId("chut-share")).toHaveCount(0);
  await answer(page, "Dễ chịu hơn");
  const button = current(page).getByTestId("chut-share");
  await expect(button).toHaveText("Chia sẻ buổi này");
  await button.click();

  await expect(page.getByRole("dialog", { name: "Xem lại trước khi đăng" })).toBeVisible();
  await expect(sheet(page)).toHaveAttribute("data-kind", "s1");
  await expect(sheet(page).getByTestId("share-preview")).toBeVisible();
  // Defaults (Owner Q4): Ngà, Story, topic shown; "Nhớ ảnh" off (Q3); a guest has no name, so no name switch.
  await expect(sheet(page).getByRole("button", { name: "Ngà" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet(page).getByRole("button", { name: "Story" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet(page).getByRole("switch", { name: "Hiện chủ đề" })).toHaveAttribute("aria-checked", "true");
  await expect(sheet(page).getByRole("switch", { name: "Nhớ ảnh này trên máy này" })).toHaveAttribute("aria-checked", "false");
  await expect(sheet(page).getByRole("switch", { name: "Hiện tên" })).toHaveCount(0);
  await expect(sheet(page)).toContainText("Ảnh chỉ dùng để vẽ thẻ trên máy, không được tải lên.");
  await expect(sheet(page).getByTestId("share-line-tag")).toHaveText("máy chọn · sửa được");
  await expect(sheet(page).getByTestId("share-caption-tag")).toHaveText("máy soạn sẵn");
  // A first session on this device uses the "Buổi đầu tiên" group.
  const line = sheet(page).getByLabel("Câu trên thẻ");
  await expect(line).toHaveValue(/^(Buổi đầu tiên\. Một chút thôi\.|Bắt đầu từ một chút\.)$/);
  const caption = sheet(page).getByLabel("Chữ đi kèm");
  await expect(caption).toHaveValue(/^(Lần đầu thử tập \d+(,5)? phút cùng Một chút yoga\.|Vạn chút an yên, bắt đầu từ một chút hôm nay\.)$/);
  await expect(line).toHaveAttribute("maxlength", "60");

  // "Đổi câu khác" moves to the other line and its caption.
  const firstLine = await line.inputValue();
  await sheet(page).getByRole("button", { name: "Đổi câu khác" }).click();
  await expect(line).not.toHaveValue(firstLine);

  // An edited caption is never overwritten; "Dùng lại chữ máy soạn" brings the machine caption back.
  await caption.fill("Chữ của mình.");
  await expect(sheet(page).getByTestId("share-caption-tag")).toHaveText("bạn đã sửa");
  await sheet(page).getByRole("button", { name: "Đổi câu khác" }).click();
  await expect(caption).toHaveValue("Chữ của mình.");
  await sheet(page).getByRole("button", { name: "Dùng lại chữ máy soạn" }).click();
  await expect(sheet(page).getByTestId("share-caption-tag")).toHaveText("máy soạn sẵn");
  await expect(caption).not.toHaveValue("Chữ của mình.");

  // Free text on the card, with the character count.
  await line.fill("Một chút của riêng mình");
  await expect(sheet(page).getByTestId("share-line-tag")).toHaveText("bạn đã sửa · 23/60");
  await expect(sheet(page).getByTestId("share-preview")).toHaveAttribute("alt", "Thẻ xem trước: Một chút của riêng mình");

  // Background and format are remembered on this device.
  await sheet(page).getByRole("button", { name: "Xanh rừng" }).click();
  await sheet(page).getByRole("button", { name: "Bài đăng" }).click();
  await expect(sheet(page)).toHaveAttribute("data-background", "forest");
  await expect(sheet(page)).toHaveAttribute("data-format", "post");
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/share-card-s1-sheet.png" });
  const prefs = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), PREFS_KEY);
  expect(prefs).toMatchObject({ background: "forest", format: "post" });

  // "Tải ảnh" downloads a PNG and says so.
  const download = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Tải ảnh" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^mot-chut-yoga-\d{4}-\d{2}-\d{2}\.png$/);
  await file.saveAs("test-results/share-card-s1-forest-post.png");
  await expect(sheet(page).getByTestId("share-toast")).toContainText("Đã lưu ảnh thẻ.");
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), PREFS_KEY);
  expect(saved.lastLineId).toMatch(/^first\.[12]$/);
});

test("S1: no share button after Khó chịu hơn", async ({ page }) => {
  await enterAsGuest(page);
  await watchSequence(page);
  await answer(page, "Khó chịu hơn");
  await expect(current(page).getByTestId("chut-rest")).toBeVisible();
  await expect(current(page).getByTestId("chut-share")).toHaveCount(0);
});

test("S1: no share button when no clip was watched (K0 HV-11: stopping at 0 goes straight back to Hôm nay)", async ({ page }) => {
  await enterAsGuest(page);
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Cổ và vai/ }).click();
  await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("chut-end")).toHaveCount(0);
  await expect(page.getByTestId("chut-share")).toHaveCount(0);
});

test("S1: hiding the topic drops it from the sheet; the photo stays on the device only when asked", async ({ page }) => {
  await enterAsGuest(page);
  await watchSequence(page);
  await answer(page, "Như cũ");
  await current(page).getByTestId("chut-share").click();
  await expect(sheet(page).getByTestId("share-preview")).toBeVisible();
  await sheet(page).getByRole("switch", { name: "Hiện chủ đề" }).click();
  await expect(sheet(page).getByRole("switch", { name: "Hiện chủ đề" })).toHaveAttribute("aria-checked", "false");
  await expect(sheet(page).getByLabel("Chữ đi kèm")).not.toHaveValue(/cổ và vai/);

  // A photo that cannot be read gives the approved message.
  const input = sheet(page).getByTestId("share-photo-input");
  await input.setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(sheet(page).getByTestId("share-toast")).toHaveText("Không mở được ảnh này. Bạn thử ảnh khác nhé.");

  // A real photo: not stored while "Nhớ ảnh" is off.
  await input.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
  await expect(sheet(page).getByRole("button", { name: "Đổi ảnh" })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), PHOTO_KEY)).toBeNull();
  await sheet(page).getByRole("switch", { name: "Nhớ ảnh này trên máy này" }).click();
  await expect.poll(() => page.evaluate(key => (localStorage.getItem(key) ?? "").slice(0, 15), PHOTO_KEY)).toBe("data:image/jpeg");
  // "Bỏ ảnh" removes it from the card and from the device.
  await sheet(page).getByRole("button", { name: "Bỏ ảnh" }).click();
  await expect(sheet(page).getByRole("button", { name: "Thêm ảnh của bạn" })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), PHOTO_KEY)).toBeNull();
});

test("S2: Journey offers Chia sẻ nhịp tuần after a session, with the week card", async ({ page }) => {
  await enterAsGuest(page);
  await nav(page, "Hành trình").click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  await expect(current(page).getByTestId("journey-share-week")).toHaveCount(0);
  await nav(page, "Hôm nay").click();
  await watchSequence(page);
  await answer(page, "Bỏ qua");
  await current(page).getByRole("button", { name: "Xem Hành trình" }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  const link = current(page).getByTestId("journey-share-week");
  await expect(link).toHaveText("Chia sẻ nhịp tuần");
  await link.click();
  await expect(sheet(page)).toHaveAttribute("data-kind", "s2");
  await expect(sheet(page)).toContainText("Chia sẻ nhịp tuần");
  await expect(sheet(page).getByLabel("Câu trên thẻ")).toHaveValue("1 lần một chút.");
  await expect(sheet(page).getByLabel("Chữ đi kèm")).toHaveValue(/^(Tuần này mình quay lại 1 lần\. Nhẹ thôi, nhưng đều\.|Một chút mỗi ngày, tuần này được 1 lần\. #motchutyoga)$/);
  await expect(sheet(page).getByRole("button", { name: "Đổi câu khác" })).toHaveCount(0);
  await expect(sheet(page).getByTestId("share-preview")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/share-card-s2-sheet.png" });
});
