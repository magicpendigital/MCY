import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// PL-18 / F-P2-09 (plan 2026-12-21-pl18-checkin-label-pain-link, board approved by the Owner 21/12/2026): a quiet link to the
// approved pain screen sits under the sequence controls. The YouTube embed and IFrame API are replaced by the same controllable
// fake as chut-slice1.spec.ts: this proves how MCY reacts, not real YouTube playback, audio stopping on an iPhone (iOS 15) or a
// WebView.
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const PAIN = "Tôi đang đau hoặc khó chịu";

test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
});

async function openSequence(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Cổ và vai(?! · bản ngắn)/ }).click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
}
async function play(page: Page) {
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await expect(current(page).locator("iframe")).toHaveCount(1);
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
}
async function endClip(page: Page) {
  await page.evaluate(() => {
    const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
    player.duration = 40; player.state = 1;
    for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
    player.state = 0; player.options.events.onStateChange({ data: 0 });
  });
}

test("the pain link sits under the controls, before and during playback", async ({ page }) => {
  await openSequence(page);
  const sequence = current(page).getByTestId("chut-sequence");
  const link = sequence.getByRole("button", { name: PAIN });
  await expect(link).toBeVisible();
  const stop = sequence.getByRole("button", { name: "Dừng chuỗi" });
  expect((await link.boundingBox())!.y).toBeGreaterThan((await stop.boundingBox())!.y);
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await play(page);
  await expect(link).toBeVisible();
});

test("pressing it while a clip plays opens the pain screen, removes the video and records nothing", async ({ page }) => {
  await openSequence(page);
  await play(page);
  await current(page).getByTestId("chut-sequence").getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByTestId("chut-sequence")).toHaveCount(0);
  await expect(page.getByTestId("chut-end")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("mcy.practice.log.v1"))).toBeNull();
  // The pain screen's own way home leaves no video behind.
  await current(page).getByTestId("chut-pain").getByRole("button", { name: "Về Hôm nay" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("pressing it after one clip was watched still records no session and asks no question", async ({ page }) => {
  await openSequence(page);
  await play(page);
  await endClip(page);
  await expect(current(page).getByTestId("chut-countdown")).toBeVisible();
  await current(page).getByTestId("chut-sequence").getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(page.getByTestId("chut-end")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("mcy.practice.log.v1"))).toBeNull();
});

test("pressing it during the countdown does not move on to the next clip", async ({ page }) => {
  await openSequence(page);
  await play(page);
  await endClip(page);
  await expect(current(page).getByTestId("chut-countdown")).toContainText("Bài tiếp sau");
  await current(page).getByTestId("chut-sequence").getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  // Longer than the 3-second countdown: no new clip was loaded and the pain screen is still the one shown.
  await page.waitForTimeout(3600);
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __yt?: { loaded: string | null } }).__yt?.loaded ?? null)).toBeNull();
});

test("Back from the pain screen does not return to the video", async ({ page }) => {
  await openSequence(page);
  await play(page);
  await current(page).getByTestId("chut-sequence").getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await page.goBack().catch(() => undefined);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByTestId("chut-sequence")).toHaveCount(0);
});
