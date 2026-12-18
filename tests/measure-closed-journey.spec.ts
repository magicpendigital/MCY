import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate";

// Release 1.0 shipped state: collection is closed (MEASURE_OFFER_OPEN = false) and the AI client is off. A whole guest journey
// (open -> lesson -> reflection -> check-in) must produce ZERO requests to mcy-measure and ZERO to mcy-ai-assistant.
// DELIBERATE-EDIT MARKER: when the Owner opens collection (or AI at M3) this spec is expected to fail at the guard below; the person
// flipping the constant must then replace this spec with the consented-flow coverage in measure-consent.spec.ts, not delete the guard silently.
// UI evidence only: it proves nothing about the real Edge, the server switch or a device.
// measure.ts pulls in the Supabase client (import.meta.env), which Node cannot load, so the constant is read from the source text.
const MEASURE_OFFER_OPEN = /export const MEASURE_OFFER_OPEN = true;/.test(readFileSync("src/measure/measure.ts", "utf8"));
test.use({ viewport: { width: 390, height: 844 } });

const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const isGated = (url: string) => /\/functions\/v1\/(mcy-measure|mcy-ai-assistant)(\/|\?|$)/.test(url) || /mcy-measure|mcy-ai-assistant/.test(url);

async function playToEnd(page: Page) {
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  await page.evaluate(() => {
    const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
    player.duration = 40; player.state = 1;
    for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
    player.state = 0; player.options.events.onStateChange({ data: 0 });
  });
}

test("shipped constants: a full guest journey sends nothing to mcy-measure or mcy-ai-assistant", async ({ page }) => {
  test.slow(); // a whole journey (two clips, reflection, check-in) takes about 15 s alone
  // The guard: this spec describes the closed state only.
  expect(MEASURE_OFFER_OPEN, "collection is open: replace this spec deliberately (see header)").toBe(false);
  expect(AI_CLIENT_ENABLED, "AI client is on: replace this spec deliberately (see header)").toBe(false);

  const all: string[] = [];
  page.on("request", request => all.push(request.url()));
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
  await page.addInitScript(() => {
    // No dev switch: the shipped constants decide (the dev-only offer key is deliberately removed).
    localStorage.removeItem("mcy.measure.devOffer");
  });

  // Open as a guest.
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();

  // Lesson: programme day 1, both clips to the end.
  await nav(page, "Khám phá").click();
  await current(page).getByTestId("programme-discover-card").getByTestId("programme-discover-start").click();
  const screen = current(page);
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 1 trên 2");
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  await screen.getByTestId("chut-countdown").getByRole("button", { name: "Tiếp ngay" }).click();
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 2 trên 2");
  await playToEnd(page);
  const end = current(page).getByTestId("chut-end");
  await expect(end).toBeVisible();

  // Reflection (honest, one of the five answers).
  await end.getByRole("button", { name: "Như cũ" }).click();
  await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();

  // Check-in, saved on the device only.
  await page.getByRole("button", { name: /^(Bắt đầu check-in|Ghi nhận hôm nay)$/ }).first().click();
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await page.getByRole("button", { name: "Chỉ ghi lại", exact: true }).click();
  const invite = page.getByTestId("checkin-invite");
  const journey = page.getByRole("heading", { name: "Hành trình của bạn" });
  await expect(journey.or(invite)).toBeVisible();
  if (await invite.isVisible()) await invite.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(journey).toBeVisible();
  await page.waitForTimeout(800);

  expect(all.length, "the journey made requests at all").toBeGreaterThan(20);
  expect(all.filter(isGated), "requests to mcy-measure or mcy-ai-assistant").toEqual([]);
});
