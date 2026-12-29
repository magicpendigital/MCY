import { expect, test, type Page } from "@playwright/test";
import { readingUnitCandidates } from "../supabase/functions/_shared/readingUnitCandidates";
import { projectUnit } from "../supabase/functions/_shared/readingPublication";

// G2/G3 (board docs/design/2026-12-25-g2-g3-de-xuat.html, Owner 28/12/2026): practice reminder, text in the installed app and
// reading offline. The installed app is a stand-in for the Capacitor bridge that records calls; the network is faked. This
// proves the wiring in the web layer, not a phone's permission box, notification, system font or text size.
test.use({ viewport: { width: 390, height: 844 } });

type Phone = {
  calls: { plugin: string; method: string; options: unknown }[];
  permission: string; answer: string; failures: number; channelImportance: number; textSize: number; hold: boolean;
  release: (() => void) | null; listeners: Record<string, (() => void)[]>;
};
type PhoneWindow = { __phone: Phone };

async function installedApp(page: Page, platform: "android" | "ios", initial: Partial<Pick<Phone, "permission" | "answer" | "failures" | "textSize" | "hold">> = {}) {
  await page.addInitScript(({ platform, initial }) => {
    const phone: Phone = { calls: [], permission: "prompt", answer: "granted", failures: 0, channelImportance: 3, textSize: 1, hold: false, release: null, listeners: {}, ...initial };
    const target = window as unknown as Record<string, unknown>;
    target.__phone = phone;
    if (platform === "android") target.androidBridge = { postMessage() {} };
    else target.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
    const header = (name: string, methods: string[], callbacks: string[] = []) => ({
      name, methods: [...methods.map(method => ({ name: method, rtype: "promise" })), ...callbacks.map(method => ({ name: method, rtype: "callback" }))],
    });
    target.Capacitor = {
      PluginHeaders: [
        header("App", ["removeListener", "minimizeApp", "getInfo", "getLaunchUrl"], ["addListener"]),
        header("LocalNotifications", ["checkPermissions", "requestPermissions", "schedule", "cancel", "createChannel", "listChannels"]),
        header("TextZoom", platform === "android" ? ["getPreferred", "set", "get"] : ["getPreferred"]),
      ],
      nativePromise: async (plugin: string, method: string, options: unknown) => {
        phone.calls.push({ plugin, method, options });
        if (method === "getInfo") return { version: "1.0.0" };
        if (plugin === "TextZoom" && method === "getPreferred") return { value: phone.textSize };
        if (method === "checkPermissions") return { display: phone.permission };
        if (method === "requestPermissions") { phone.permission = phone.answer; return { display: phone.permission }; }
        if (method === "listChannels") return { channels: [{ id: "mcy-reminder", importance: phone.channelImportance }] };
        if (method === "schedule") {
          if (phone.hold) await new Promise<void>(resolve => { phone.release = resolve; });
          if (phone.failures > 0) { phone.failures -= 1; throw new Error("fake schedule failure"); }
          return { notifications: [] };
        }
        return {};
      },
      nativeCallback: (_plugin: string, method: string, options: { eventName?: string }, callback: () => void) => {
        if (method === "addListener" && options.eventName) (phone.listeners[options.eventName] ??= []).push(callback);
        return `callback-${phone.calls.length}`;
      },
    };
  }, { platform, initial });
}

const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const sheet = (page: Page) => page.getByTestId("reminder-sheet");
const phone = <T>(page: Page, read: (value: Phone) => T) => page.evaluate(`(${read.toString()})(window.__phone)`) as Promise<T>;
const methods = (page: Page, plugin: string) => page.evaluate(name => (window as unknown as PhoneWindow).__phone.calls.filter(call => call.plugin === name).map(call => call.method), plugin);
const optionsOf = (page: Page, method: string) => page.evaluate(name => (window as unknown as PhoneWindow).__phone.calls.filter(call => call.method === name).map(call => call.options), method);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/g3-${name}.png` });

async function startAsGuest(page: Page) {
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible({ timeout: 30_000 });
  if (await start.isVisible()) await start.click();
}
async function openProfile(page: Page) {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bạn kiểm soát tài khoản và dữ liệu." })).toBeVisible();
}
const reminderRow = (page: Page) => current(page).getByRole("button", { name: /^Nhắc tập/ });

test("the web has no reminder row and keeps its own font", async ({ page }) => {
  await openProfile(page);
  await expect(current(page).getByRole("button", { name: /^Thông tin cá nhân/ })).toBeVisible();
  await expect(reminderRow(page)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-mcy-app", /./);
});

test("off by default: nothing is asked until Bật nhắc, then three inexact weekly notifications are set", async ({ page }) => {
  await installedApp(page, "android");
  await openProfile(page);
  await expect(reminderRow(page)).toContainText("Đang tắt");
  expect(await methods(page, "LocalNotifications")).toEqual([]);
  await reminderRow(page).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Nhắc tôi tập");
  await expect(sheet(page).getByLabel("Giờ nhắc")).toHaveValue("07:00");
  await expect(sheet(page).locator("[aria-pressed='true']")).toHaveText(["T2", "T4", "T6"]);
  const sizes = () => sheet(page).getByRole("group", { name: "Ngày nhắc" }).getByRole("button")
    .evaluateAll(buttons => buttons.map(button => { const box = button.getBoundingClientRect(); return Math.floor(Math.min(box.width, box.height)); }));
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(async () => Math.min(...await sizes())).toBeGreaterThanOrEqual(44);
  }
  await shot(page, "sheet");
  expect(await methods(page, "LocalNotifications")).toEqual([]);
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(reminderRow(page)).toContainText("Đang bật · 07:00, T2, T4, T6");
  expect(await methods(page, "LocalNotifications")).toContain("requestPermissions");
  const [scheduled] = await optionsOf(page, "schedule") as { notifications: { id: number; body: string; isExactNotification: boolean; schedule: { on: { weekday: number; hour: number; minute: number } } }[] }[];
  expect(scheduled.notifications.map(item => item.schedule.on.weekday)).toEqual([2, 4, 6]);
  expect(scheduled.notifications.every(item => item.isExactNotification === false && item.body === "Đến giờ bạn đã hẹn. Một chút là đủ.")).toBe(true);
});

test("the reminder screen changes the time, and Tắt nhắc cancels every day", async ({ page }) => {
  await installedApp(page, "android", { permission: "granted" });
  await page.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("mcy.reminder.v1", JSON.stringify({ hour: 6, minute: 30, days: [2, 7] })); } });
  await openProfile(page);
  // A saved reminder is set again on start, without asking for anything.
  await expect.poll(async () => (await optionsOf(page, "schedule")).length).toBeGreaterThan(0);
  expect(await methods(page, "LocalNotifications")).not.toContain("requestPermissions");
  await expect(reminderRow(page)).toContainText("Đang bật · 06:30, T3, CN");
  await reminderRow(page).click();
  const screen = page.getByTestId("reminder-screen");
  await expect(screen).toContainText("Đang bật");
  await expect(screen).toContainText("Đến giờ bạn đã hẹn. Một chút là đủ.");
  await shot(page, "screen");
  await screen.getByRole("button", { name: "Đổi ngày giờ" }).click();
  await expect(sheet(page).getByLabel("Giờ nhắc")).toHaveValue("06:30");
  await sheet(page).getByLabel("Giờ nhắc").fill("19:05");
  await sheet(page).getByRole("button", { name: "Chủ nhật" }).click();
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(screen).toContainText("19:05");
  await screen.getByRole("button", { name: "Tắt nhắc" }).click();
  await expect(reminderRow(page)).toContainText("Đang tắt");
  const cancels = await optionsOf(page, "cancel") as { notifications: { id: number }[] }[];
  expect(cancels[cancels.length - 1].notifications.map(item => item.id)).toEqual([7101, 7102, 7103, 7104, 7105, 7106, 7107]);
  expect(await page.evaluate(() => localStorage.getItem("mcy.reminder.v1"))).toBeNull();
});

test("no day chosen locks the button; a refused permission says so and saves nothing", async ({ page }) => {
  await installedApp(page, "android", { answer: "denied" });
  await openProfile(page);
  await reminderRow(page).click();
  for (const name of ["Thứ Hai", "Thứ Tư", "Thứ Sáu"]) await sheet(page).getByRole("button", { name }).click();
  await expect(sheet(page).getByRole("button", { name: "Bật nhắc" })).toBeDisabled();
  await sheet(page).getByRole("button", { name: "Thứ Hai" }).click();
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(page.getByRole("dialog")).toContainText("Chưa bật được nhắc");
  await expect(sheet(page)).toContainText("Máy đang chặn thông báo của Một chút yoga.");
  await shot(page, "blocked");
  expect(await methods(page, "LocalNotifications")).not.toContain("schedule");
  await sheet(page).getByRole("button", { name: "Đã hiểu" }).click();
  await expect(reminderRow(page)).toContainText("Đang tắt");
});

test("while it is being set the button waits; a failure offers Thử lại", async ({ page }) => {
  await installedApp(page, "android", { permission: "granted", failures: 1, hold: true });
  await openProfile(page);
  await reminderRow(page).click();
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(sheet(page).getByRole("button", { name: "Đang đặt…" })).toBeDisabled();
  await expect(sheet(page)).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeVisible();
  await page.evaluate(() => { const value = (window as unknown as PhoneWindow).__phone; value.hold = false; value.release?.(); });
  await expect(sheet(page)).toContainText("Chưa đặt được nhắc. Bạn thử lại.");
  await shot(page, "failed");
  await sheet(page).getByRole("button", { name: "Thử lại" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(reminderRow(page)).toContainText("Đang bật");
});

test("when the phone later blocks notifications the screen says so instead of Đang bật", async ({ page }) => {
  await installedApp(page, "android", { permission: "granted" });
  await openProfile(page);
  await reminderRow(page).click();
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await page.evaluate(() => { const value = (window as unknown as PhoneWindow).__phone; value.channelImportance = 0; for (const listener of value.listeners.resume ?? []) listener(); });
  await expect(reminderRow(page)).toContainText("Máy đang chặn");
  await reminderRow(page).click();
  await expect(page.getByTestId("reminder-screen")).toContainText("Máy đang chặn thông báo của Một chút yoga.");
  await expect(page.getByTestId("reminder-screen")).not.toContainText("Đang bật");
  await page.evaluate(() => { const value = (window as unknown as PhoneWindow).__phone; value.channelImportance = 3; for (const listener of value.listeners.resume ?? []) listener(); });
  await expect(page.getByTestId("reminder-screen")).toContainText("Đang bật");
});

test("a change that fails halfway is cleared and the reminder that was on is set again", async ({ page }) => {
  await installedApp(page, "android", { permission: "granted" });
  await page.addInitScript(() => { localStorage.setItem("mcy.reminder.v1", JSON.stringify({ hour: 6, minute: 30, days: [2] })); });
  await openProfile(page);
  await expect.poll(async () => (await optionsOf(page, "schedule")).length).toBeGreaterThan(0);
  await reminderRow(page).click();
  await page.getByTestId("reminder-screen").getByRole("button", { name: "Đổi ngày giờ" }).click();
  await sheet(page).getByLabel("Giờ nhắc").fill("19:05");
  await page.evaluate(() => { const value = (window as unknown as PhoneWindow).__phone; value.calls.length = 0; value.failures = 1; });
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(sheet(page)).toContainText("Chưa đặt được nhắc. Bạn thử lại.");
  const calls = await page.evaluate(() => (window as unknown as PhoneWindow).__phone.calls.filter(call => call.method === "schedule" || call.method === "cancel")
    .map(call => { const list = (call.options as { notifications: { id: number; schedule?: { on: { hour: number } } }[] }).notifications; return `${call.method} ${list.length} ${list[0].schedule?.on.hour ?? ""}`.trim(); }));
  expect(calls).toEqual(["schedule 1 19", "cancel 7", "schedule 1 6", "cancel 6"]);
  expect(await page.evaluate(() => localStorage.getItem("mcy.reminder.v1"))).toContain('"hour":6');
});

test("on an iPhone the notification has a sound and no Android channel", async ({ page }) => {
  await installedApp(page, "ios", { permission: "granted" });
  await openProfile(page);
  await reminderRow(page).click();
  await sheet(page).getByRole("button", { name: "Bật nhắc" }).click();
  await expect(reminderRow(page)).toContainText("Đang bật");
  const [scheduled] = await optionsOf(page, "schedule") as { notifications: { sound?: string; channelId?: string }[] }[];
  expect(scheduled.notifications.every(item => item.sound === "default" && item.channelId === undefined)).toBe(true);
  expect(await methods(page, "LocalNotifications")).not.toContain("createChannel");
});

test("Android follows a large text size up to 130% and keeps Roboto", async ({ page }) => {
  await installedApp(page, "android", { textSize: 2 });
  await openProfile(page);
  await expect.poll(async () => (await optionsOf(page, "set")).length).toBeGreaterThan(0);
  expect((await optionsOf(page, "set"))[0]).toEqual({ value: 1.3 });
  await expect(page.locator("html")).toHaveAttribute("data-mcy-app", "android");
  expect(await current(page).locator(".mcy-scroll").last().evaluate(element => getComputedStyle(element).fontFamily)).toContain("Roboto");
});

test("iOS reads body text and buttons in the system face, headings stay serif, size up to 130%", async ({ page }) => {
  await installedApp(page, "ios", { textSize: 1.8 });
  await openProfile(page);
  const family = (selector: string) => current(page).locator(selector).last().evaluate(element => getComputedStyle(element).fontFamily);
  expect(await family(".mcy-scroll")).toContain("-apple-system");
  expect(await family(".mcy-scroll")).not.toContain("Roboto");
  expect(await family("h1")).toContain("Source Serif 4");
  await expect.poll(() => page.evaluate(() => (document.body.style as unknown as { webkitTextSizeAdjust?: string }).webkitTextSizeAdjust)).toBe("130%");
});

// ---- reading offline ----
const base = "https://mcy-playwright.invalid/storage/v1/object/public/reading-published";
const projection = projectUnit(readingUnitCandidates.find(candidate => candidate.id === "reading-cobra")!);
if (!projection.ok) throw new Error("fixture unit must project");
const first = projection.unit;
const second = { ...first, id: "reading-low-crow", version: "b".repeat(64), title: "Quạ thấp · bài chỉ chữ", steps: first.steps.map(step => ({ ...step, images: [] })) };
const filePath = (unit: typeof first) => `units/${unit.id}/${unit.version}.json`;
const manifestOf = (...units: (typeof first)[]) => ({ v: 1, generatedAt: "2026-12-28T00:00:00.000Z", units: units.map(unit => ({ id: unit.id, version: unit.version, title: unit.title, steps: unit.steps.length, images: unit === second ? "none" : "complete", imageHashes: [], path: filePath(unit) })) });

type Network = { online: boolean; listed: (typeof first)[] };
async function network(page: Page, state: Network) {
  await page.route("https://mcy-playwright.invalid/**", route => route.fulfill({ status: 404, json: { error: "unexpected" } }));
  await page.route(base + "/**", route => {
    if (!state.online) return route.abort("internetdisconnected");
    const path = new URL(route.request().url()).pathname.split("/reading-published/")[1];
    if (path === "manifest.json") return route.fulfill({ json: manifestOf(...state.listed) });
    const unit = state.listed.find(item => filePath(item) === path);
    return unit ? route.fulfill({ json: unit }) : route.fulfill({ status: 404, json: { error: "not_found" } });
  });
}
async function openDiscover(page: Page) {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Khám phá", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bài học yoga miễn phí" })).toBeVisible({ timeout: 30_000 });
}
const lessonRow = (page: Page, unit: typeof first) => page.getByTestId("reading-entry").getByRole("button", { name: new RegExp(unit.title.slice(0, 8)) });
const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');

test("a lesson opened before is readable offline with its date; an unopened one asks for the network", async ({ page }) => {
  const state: Network = { online: true, listed: [first, second] };
  await network(page, state);
  await openDiscover(page);
  await lessonRow(page, first).click();
  await expect(page.getByRole("heading", { level: 1, name: first.title })).toBeVisible();
  await expect(page.locator(".mcy-rl-offline")).toHaveCount(0);

  state.online = false;
  await openDiscover(page);
  await lessonRow(page, first).click();
  await expect(page.getByRole("heading", { level: 1, name: first.title })).toBeVisible();
  await expect(page.locator(".mcy-rl-offline")).toHaveText(/^Đang mất mạng\. Đây là bản đã lưu trên máy ngày \d\d\/\d\d; hình sẽ hiện khi có mạng\.$/);
  await shot(page, "offline-saved");
  await footer(page).getByRole("button", { name: /Bắt đầu · bước 1/ }).click();
  await expect(page.locator(".mcy-rl-body")).toContainText(first.steps[0].body.slice(0, 20));

  await openDiscover(page);
  await lessonRow(page, second).click();
  await expect(page.locator(".mcy-rl-offline")).toHaveText("Cần mạng để mở bài này lần đầu.");
  await shot(page, "offline-first-time");
  state.online = true;
  await footer(page).getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByRole("heading", { level: 1, name: second.title })).toBeVisible();
  await expect(page.locator(".mcy-rl-offline")).toHaveCount(0);
});

const kept = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("mcy.readingOffline.v1") ?? "{}") as { lessons?: { id: string; version: string }[] }).lessons?.map(item => `${item.id} ${item.version}`) ?? []);
const keyOf = (unit: typeof first) => `${unit.id} ${unit.version}`;
async function keepFirst(page: Page) {
  await openDiscover(page);
  await lessonRow(page, first).click();
  await expect(page.getByRole("heading", { level: 1, name: first.title })).toBeVisible();
  expect(await kept(page)).toEqual([keyOf(first)]);
}

test("a lesson switched off loses its saved copy when the network returns, without being opened", async ({ page }) => {
  const state: Network = { online: true, listed: [first, second] };
  await network(page, state);
  await keepFirst(page);

  state.listed = [second];
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => kept(page)).toEqual([]);
  state.online = false;
  await openDiscover(page);
  await expect(lessonRow(page, second)).toBeVisible();
  await expect(lessonRow(page, first)).toHaveCount(0);
});

test("the next start removes a switched-off copy; a file that is gone removes it on opening", async ({ page }) => {
  const state: Network = { online: true, listed: [first, second] };
  await network(page, state);
  await keepFirst(page);
  // The file is gone but the list still names it.
  await page.route(`${base}/${filePath(first)}`, route => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await openDiscover(page);
  await lessonRow(page, first).click();
  await expect.poll(() => kept(page)).toEqual([]);

  await page.unroute(`${base}/${filePath(first)}`);
  await keepFirst(page);
  state.listed = [second];
  await openDiscover(page);
  await expect(lessonRow(page, second)).toBeVisible();
  await expect.poll(() => kept(page)).toEqual([]);
});

test("a list read before a lesson was replaced still opens the new version", async ({ page }) => {
  const replaced = { ...first, version: "c".repeat(64), title: "Rắn hổ mang · bản sửa" };
  const state: Network = { online: true, listed: [first, second] };
  await network(page, state);
  await openDiscover(page);
  await expect(lessonRow(page, first)).toBeVisible();
  state.listed = [replaced, second];
  await lessonRow(page, first).click();
  await expect(page.getByRole("heading", { level: 1, name: replaced.title })).toBeVisible();
  expect(await kept(page)).toEqual([keyOf(replaced)]);
});

test("a saved lesson with the teacher's pictures stays readable offline; each picture says it did not load", async ({ page }) => {
  const picture = { sha256: "d".repeat(64), width: 800, height: 600, alt: "Người tập nằm sấp, khuỷu tay gần sườn", ai: false };
  const pictured = { ...first, steps: first.steps.map((step, index) => index === 0 ? { ...step, images: [], uploads: [picture] } : step) };
  const state: Network = { online: true, listed: [pictured] };
  await network(page, state);
  await openDiscover(page);
  await lessonRow(page, pictured).click();
  await expect(page.getByRole("heading", { level: 1, name: pictured.title })).toBeVisible();
  // The shelf holds what names the picture, never the picture file.
  const saved = await page.evaluate(() => localStorage.getItem("mcy.readingOffline.v1") ?? "");
  expect(saved).toContain(picture.sha256);
  expect(saved).not.toContain("data:image");

  state.online = false;
  await openDiscover(page);
  await lessonRow(page, pictured).click();
  await expect(page.locator(".mcy-rl-offline")).toContainText("Đang mất mạng.");
  await footer(page).getByRole("button", { name: /Bắt đầu · bước 1/ }).click();
  await expect(page.locator(".mcy-rl-body")).toContainText(pictured.steps[0].body.slice(0, 20));
  // Scroll the frame, not the picture: the <img> is swapped for the placeholder as soon as it fails.
  const figure = current(page).locator(".mcy-rl-figure");
  await figure.scrollIntoViewIfNeeded();
  await expect(figure.getByRole("img", { name: picture.alt })).toContainText("Chưa tải được hình");
});

test("the installed app opens a guest's Hành trình with no server at all", async ({ page }) => {
  await installedApp(page, "android");
  await page.addInitScript(() => {
    const entry = { id: "guest-offline-entry", date: "2026-12-28", time: "08:30", kind: "Ghi riêng", status: "uncertain", observations: [] };
    if (!localStorage.getItem("mcy.guest.journal.v1")) localStorage.setItem("mcy.guest.journal.v1", JSON.stringify({ version: 1, entries: [entry] }));
    Object.defineProperty(Navigator.prototype, "onLine", { get: () => false });
  });
  // The app's own files come from the dev server, standing in for the files inside the installed app; nothing else answers.
  await page.route(url => !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), route => route.abort("internetdisconnected"));
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: /Hành trình/ }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible({ timeout: 30_000 });
  // The entry's own day may not be today: "latest" brings it up.
  await page.getByRole("button", { name: "Đến gần nhất", exact: true }).click();
  await expect(current(page)).toContainText("CHỈ LƯU TRÊN MÁY NÀY");
  await expect(current(page)).toContainText("28/12/2026 · 08:30 · Ghi riêng");
});
