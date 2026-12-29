import { expect, test, type Page } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

// D1-2 (Owner approved 24/12/2026): Android's Back, through a stand-in for the Capacitor bridge that only records calls and lets the
// test send "backButton". It proves the wiring in the web layer, not a real phone, gesture navigation, the on-screen keyboard or
// full-screen video in a WebView. The YouTube API is the same controllable fake as chut-sequence-pain.spec.ts.
test.use({ viewport: { width: 390, height: 844 } });
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById() { this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
type Bridge = { calls: string[]; back: ((data: unknown) => void)[] };
type BridgeWindow = { __bridge: Bridge };
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const LOG = "mcy.practice.log.v1";
const sessions = (page: Page) => page.evaluate(key => { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as { entries: { watched: number; total: number }[] }).entries : []; }, LOG);
const minimized = (page: Page) => page.evaluate(() => (window as unknown as BridgeWindow).__bridge.calls.filter(call => call === "App.minimizeApp").length);

async function android(page: Page) {
  await page.addInitScript(() => {
    const bridge: Bridge = { calls: [], back: [] };
    const target = window as unknown as Record<string, unknown>;
    target.__bridge = bridge;
    target.androidBridge = { postMessage() {} };
    const method = (name: string, rtype: string) => ({ name, rtype });
    target.Capacitor = {
      PluginHeaders: [{ name: "App", methods: [method("addListener", "callback"), method("removeListener", "none"), method("minimizeApp", "promise"), method("exitApp", "promise"), method("getInfo", "promise"), method("getLaunchUrl", "promise")] }],
      nativePromise: (plugin: string, name: string) => { bridge.calls.push(`${plugin}.${name}`); return Promise.resolve(name === "getInfo" ? { version: "1.0.0" } : {}); },
      nativeCallback: (plugin: string, name: string, options: { eventName?: string }, callback: (data: unknown) => void) => {
        bridge.calls.push(`${plugin}.${name}:${options?.eventName ?? ""}`);
        if (name === "addListener" && options.eventName === "backButton") bridge.back.push(callback);
        if (name === "removeListener" && options.eventName === "backButton") bridge.back = bridge.back.filter(item => item !== callback);
        return `callback-${bridge.calls.length}`;
      },
    };
  });
}
/** One press, delivered to every listener that is registered: two listeners would act twice. */
async function back(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as unknown as BridgeWindow).__bridge.back.length)).toBe(1);
  await page.evaluate(() => { for (const listener of (window as unknown as BridgeWindow).__bridge.back) listener({ canGoBack: false }); });
}
async function enter(page: Page) {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
}
async function openSequence(page: Page) {
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Cổ và vai(?! · bản ngắn)/ }).click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
}
async function play(page: Page) {
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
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
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true }).click();

test("Back closes an open sheet first, then goes back one screen, then leaves the app from Hôm nay without asking", async ({ page }) => {
  await android(page);
  await enter(page);
  await current(page).locator(".mcy-home-checkin-link").click();
  await current(page).getByRole("button", { name: "Cổ: Chạm để ghi" }).click();
  await page.getByRole("button", { name: "Đau nhức", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  await current(page).locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Đổi lựa chọn vùng cơ thể" })).toBeVisible();
  await back(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(current(page).locator(".mcy-region-list button.selected")).toContainText("Cổ");
  expect(await minimized(page)).toBe(0);
  await back(page);
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  expect(await minimized(page)).toBe(0);
  await back(page);
  await expect.poll(() => minimized(page)).toBe(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
});

test("Back on another tab goes to Hôm nay, even with screens under it", async ({ page }) => {
  await android(page);
  await enter(page);
  await current(page).locator(".mcy-home-checkin-link").click();
  await page.getByRole("button", { name: "Xem bài học", exact: true }).click();
  await expect(current(page).getByTestId("free-course-catalog")).toBeVisible();
  await back(page);
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  for (const tab of ["Hành trình", "Cá nhân"]) {
    await nav(page, tab);
    await expect(page.getByTestId("chut-card")).toHaveCount(0);   // Hôm nay has finished sliding out
    await back(page);
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
  }
  expect(await minimized(page)).toBe(0);
});

test("the first Back in the countdown only stops it; the next one keeps the session like Dừng chuỗi; then Hôm nay", async ({ page }) => {
  await android(page);
  await enter(page);
  await openSequence(page);
  await play(page);
  await endClip(page);
  await expect(page.getByTestId("chut-countdown")).toBeVisible();
  await back(page);
  await expect(page.getByTestId("chut-countdown")).toHaveCount(0);
  await expect(current(page).getByRole("button", { name: "Bài tiếp", exact: true })).toBeVisible();
  expect(await sessions(page)).toEqual([]);
  await back(page);
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
  await expect.poll(async () => (await sessions(page)).map(entry => entry.watched)).toEqual([1]);
  await back(page);
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  expect(await sessions(page)).toHaveLength(1);
});

test("Back before any clip is finished leaves the sequence and records nothing", async ({ page }) => {
  await android(page);
  await enter(page);
  await openSequence(page);
  await play(page);
  await back(page);
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await sessions(page)).toEqual([]);
});

test("Back on the welcome screen sends the app to the background", async ({ page }) => {
  await android(page);
  await page.goto("/?mode=web");
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toBeVisible();
  await back(page);
  await expect.poll(() => minimized(page)).toBe(1);
});

// A deletion in progress keeps its sheet; Back then does nothing (board screen 17). Fictional account and backend.
test("Back does nothing while a record is being deleted, and closes the sheet otherwise", async ({ page }) => {
  await android(page);
  const id = "77777777-7777-4777-8777-777777777777";
  const session = { access_token: "fictional-android-back-token", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "fictional-refresh", user: { id, aud: "authenticated", role: "authenticated", email: "android-back@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } };
  await page.addInitScript(auth => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(auth)), session);
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/delete_my_checkin")) { await gate; return route.fulfill({ json: true }); }
    if (path.endsWith("/profiles")) return route.fulfill({ json: { user_id: id, display_name: "Android Back", locale: "vi-VN", body_display_preference: "neutral" } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (path.endsWith("/rest/v1/checkins")) return route.fulfill({ json: [{ id: "77000000-0000-4000-8000-000000000001", user_id: id, local_date: day, local_timezone: "Asia/Ho_Chi_Minh", energy_level: null, overall_note: null, body_status: "tired", capture_type: "standalone", idempotency_key: "77000000-0000-4000-8000-000000000002", created_at: now.toISOString(), updated_at: now.toISOString() }] });
    return route.fulfill({ json: path.endsWith("/user") ? session.user : [] });
  });
  await page.goto("/?mode=web");
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await nav(page, "Hành trình");
  await page.getByRole("button", { name: "Xóa bản ghi này" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await back(page);
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Xóa bản ghi này" })).toBeVisible();
  await page.getByRole("button", { name: "Xóa bản ghi này" }).click();
  await sheet.getByRole("button", { name: "Xóa bản ghi", exact: true }).click();
  await expect(sheet.locator("[aria-busy='true']")).toBeVisible();
  await back(page);
  await page.waitForTimeout(400);
  await expect(sheet).toBeVisible();
  release();
  await expect(sheet).toHaveCount(0);
});

// ---- The web: only the header arrow changes (B3) ----
test("on the web the header arrow keeps the session once a clip is finished", async ({ page }) => {
  await enter(page);
  await openSequence(page);
  await play(page);
  await endClip(page);
  await expect(page.getByTestId("chut-countdown")).toBeVisible();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
  await expect.poll(async () => (await sessions(page)).map(entry => entry.watched)).toEqual([1]);
});

test("Đổi vùng keeps the session once a clip is finished, asks nothing and goes back to the area choice", async ({ page }) => {
  await enter(page);
  await openSequence(page);
  await play(page);
  await endClip(page);
  await expect(page.getByTestId("chut-countdown")).toBeVisible();
  await current(page).getByRole("button", { name: "Đổi vùng" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("chut-end")).toHaveCount(0);
  expect((await sessions(page)).map(entry => entry.watched)).toEqual([1]);
});

test("Đổi vùng before any clip is finished records nothing", async ({ page }) => {
  await enter(page);
  await openSequence(page);
  await play(page);
  await current(page).getByRole("button", { name: "Đổi vùng" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  expect(await sessions(page)).toEqual([]);
});

test("on the web the header arrow still just leaves when no clip is finished", async ({ page }) => {
  await enter(page);
  await openSequence(page);
  await play(page);
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("chut-zero-stop")).toBeEmpty();
  expect(await sessions(page)).toEqual([]);
});

test("opening a screen on the web still adds nothing to the browser history", async ({ page }) => {
  await page.addInitScript(() => {
    const pushed: string[] = [];
    (window as unknown as { __history: string[] }).__history = pushed;
    const original = History.prototype.pushState;
    History.prototype.pushState = function (...args) { pushed.push(String(args[2] ?? "")); return original.apply(this, args as Parameters<typeof original>); };
  });
  await enter(page);
  await current(page).locator(".mcy-home-checkin-link").click();
  await expect(current(page).locator(".mcy-checkin-page")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __history: string[] }).__history)).toEqual([]);
});
