import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// CL2 N1/N2 (plan 2026-12-05-chut-invite-friends, Owner answers 5/12). N1: the weekly "Rủ một người bạn tập một chút?"
// card on Hôm nay. N2: "Kèm link rủ bạn tập" on "Chia sẻ nhịp tuần". navigator.share is removed and the clipboard is
// captured, so this proves the copy path in a desktop browser, not the system share sheet, Zalo/Messenger, TalkBack or a
// real iPhone (iOS 15). Sessions are seeded in the device log with fictional ids only.
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const PROMPT_KEY = "mcy.invite.prompt.v1";
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const card = (page: Page) => current(page).getByTestId("invite-week");
const sheet = (page: Page) => page.getByTestId("share-sheet");
const readJson = (page: Page, key: string) => page.evaluate(storageKey => {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? null : JSON.parse(raw);
}, key);
const copied = (page: Page) => page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);
/** Monday of this week and of next week, device time, as the app computes them. */
const mondays = (page: Page) => page.evaluate(() => {
  const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const next = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
  const previous = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7);
  return { monday: iso(monday), next: iso(next), previous: iso(previous) };
});

test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
});

/** No system share sheet; the clipboard is captured, or refuses (`clipboard: "fail"`, the textarea fallback too). */
async function noShareSheet(page: Page, clipboard: "ok" | "fail" = "ok") {
  await page.addInitScript(mode => {
    const store = window as unknown as { __copied: string[] };
    store.__copied = [];
    try { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); } catch { /* not present */ }
    try { Object.defineProperty(Navigator.prototype, "canShare", { value: undefined, configurable: true }); } catch { /* not present */ }
    const writeText = mode === "ok" ? async (text: string) => { store.__copied.push(text); } : async () => { throw new Error("blocked"); };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    if (mode === "fail") document.execCommand = () => false;
  }, clipboard);
}

type SeedSession = { regionId: string | null; daysAgo: number; watched?: number; total?: number; answer?: string };
/** Earlier Chút sessions in the device log, their guest answers in the device journal, and the invite memory. Written
 * once per test (a reload keeps what the app stored since). */
async function seed(page: Page, sessions: SeedSession[], prompt?: string) {
  await page.addInitScript(({ items, memory }) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const day = (daysAgo: number) => { const date = new Date(); date.setDate(date.getDate() - daysAgo); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
    const id = (index: number) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    localStorage.setItem("mcy.practice.log.v1", JSON.stringify({ version: 1, entries: items.map((item, index) => ({ id: id(index), day: day(item.daysAgo), regionId: item.regionId, watched: item.watched ?? 4, total: item.total ?? 4, seconds: (item.watched ?? 4) * 40 })) }));
    const answers = items.map((item, index) => ({ item, index })).filter(({ item }) => item.answer);
    if (answers.length) localStorage.setItem("mcy.guest.journal.v1", JSON.stringify({ version: 1, entries: answers.map(({ item, index }) => ({ id: `seed-${index}`, date: day(item.daysAgo), time: "08:30", kind: "Sau tập", status: null, observations: [], lessonTitle: "Chuỗi bài ngắn", outcome: item.answer, practiceId: id(index) })) }));
    if (memory !== null) localStorage.setItem("mcy.invite.prompt.v1", memory);
  }, { items: sessions, memory: prompt ?? null });
}

async function openHome(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
}

test("a first-time guest sees no invite card; the 3-tap path to a lesson is unchanged", async ({ page }) => {
  await noShareSheet(page);
  await page.goto("/?mode=web");
  // Tap 1: the welcome; tap 2: an area on the Chút card; tap 3: play.
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  const chut = current(page).getByTestId("chut-card");
  await expect(chut).toBeVisible();
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
  const box = await chut.boundingBox();
  expect(box && box.y).toBeLessThan(844);
  await chut.getByRole("button", { name: /^Lưng/ }).click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  expect(await readJson(page, PROMPT_KEY)).toBeNull();
});

test("N1: after a good session this week the card sits under the Chút card and Tuần này, and copies the s4 invite", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "back", daysAgo: 0, answer: "Dễ chịu hơn" }]);
  await openHome(page);
  const chut = current(page).getByTestId("chut-card");
  const week = current(page).getByTestId("practice-week");
  await expect(card(page)).toBeVisible();
  await expect(week).toContainText("Tuần này: 1 buổi tập");
  await expect(card(page)).toContainText("TẬP CÙNG BẠN");
  await expect(card(page).getByRole("heading", { name: "Rủ một người bạn tập một chút?" })).toBeVisible();
  await expect(card(page).getByText(/^Gửi link chuỗi Lưng khoảng \d+(,5)? phút\. Bạn ấy mở là tập, không cần cài app\.$/)).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Không hiện thẻ này nữa" })).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Để tuần sau" })).toBeVisible();

  // Order and position: the Chút card stays on the first screen, above "Tuần này", above the invite card.
  const [chutBox, weekBox, cardBox] = [await chut.boundingBox(), await week.boundingBox(), await card(page).boundingBox()];
  expect(chutBox && weekBox && cardBox).toBeTruthy();
  expect(chutBox!.y).toBeLessThan(844);
  expect(weekBox!.y).toBeGreaterThan(chutBox!.y + chutBox!.height - 1);
  expect(cardBox!.y).toBeGreaterThan(weekBox!.y + weekBox!.height - 1);
  for (const name of ["Rủ bạn tập cùng", "Để tuần sau", "Không hiện thẻ này nữa"]) {
    const button = await card(page).getByRole("button", { name }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(44);
  }
  await card(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/invite-more-card.png" });

  const { monday } = await mondays(page);
  expect(await readJson(page, PROMPT_KEY)).toEqual({ version: 1, shownWeek: monday, snoozedUntil: null, invitedWeek: null, dismissed: false });

  await card(page).getByRole("button", { name: "Rủ bạn tập cùng" }).click();
  await expect(card(page).getByTestId("invite-toast")).toHaveText("Đã chép link rủ bạn.");
  const [text] = await copied(page);
  const [message, link] = text.split("\n");
  expect(message).toMatch(/^Tập cùng mình \d+(,5)? phút lưng không\? Không cần cài app\.$/);
  expect(link).toMatch(/^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/lung\?k=s4&m=[a-z0-9]{8}$/);
  // Only Monday dates and the hide flag on this device.
  expect(await readJson(page, PROMPT_KEY)).toEqual({ version: 1, shownWeek: monday, snoozedUntil: null, invitedWeek: monday, dismissed: false });
  // The card stays for this visit; once Hôm nay is opened again this week it does not come back.
  await expect(card(page)).toBeVisible();
  await page.reload();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(current(page).getByTestId("practice-week")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
});

test("N1: Để tuần sau hides the card until next Monday, says so, and moves focus to Tuần này", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "neck-shoulders", daysAgo: 0, answer: "Như cũ" }]);
  await openHome(page);
  await expect(card(page)).toBeVisible();
  // Hiding moves focus (and so the scroll) to "Tuần này"; the Chút card keeps its place above it.
  const gap = async () => {
    const [chut, week] = [await current(page).getByTestId("chut-card").boundingBox(), await current(page).getByTestId("practice-week").boundingBox()];
    return Math.round(week!.y - chut!.y);
  };
  await page.waitForTimeout(400);
  const gapBefore = await gap();
  expect(gapBefore).toBeGreaterThan(0);
  await card(page).getByRole("button", { name: "Để tuần sau" }).click();
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
  const status = current(page).getByTestId("invite-week-hidden");
  await expect(status).toHaveText("Đã ẩn. Nút “Rủ bạn tập cùng” vẫn có ở cuối mỗi buổi.");
  await expect(status).toHaveAttribute("role", "status");
  expect(await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe("practice-week");
  expect(await gap()).toBe(gapBefore);
  const { monday, next } = await mondays(page);
  expect(await readJson(page, PROMPT_KEY)).toEqual({ version: 1, shownWeek: monday, snoozedUntil: next, invitedWeek: null, dismissed: false });
  await expect(status).toHaveCount(0, { timeout: 6000 });
  await page.reload();
  await expect(current(page).getByTestId("practice-week")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
});

test("N1: Không hiện thẻ này nữa hides it for good on this device", async ({ page }) => {
  await noShareSheet(page);
  // Shown in an earlier week (a Monday long ago): this week it may show again.
  const previous = "2000-01-03";
  await seed(page, [{ regionId: "hips-legs", daysAgo: 0 }], JSON.stringify({ version: 1, shownWeek: previous, snoozedUntil: null, invitedWeek: null, dismissed: false }));
  await openHome(page);
  await expect(card(page)).toContainText("Gửi link chuỗi Hông và chân");
  await card(page).getByRole("button", { name: "Không hiện thẻ này nữa" }).click();
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
  await expect(current(page).getByTestId("invite-week-hidden")).toBeVisible();
  expect((await readJson(page, PROMPT_KEY)).dismissed).toBe(true);
  await page.reload();
  await expect(current(page).getByTestId("practice-week")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
});

test("N1: no card when the latest answer was Khó chịu hơn", async ({ page }) => {
  await noShareSheet(page);
  // The latest answer was "Khó chịu hơn" (an earlier good one does not count).
  await seed(page, [{ regionId: "back", daysAgo: 0, answer: "Dễ chịu hơn" }, { regionId: "neck-shoulders", daysAgo: 0, answer: "Khó chịu hơn" }]);
  await openHome(page);
  await expect(current(page).getByTestId("chut-rest-note")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
  expect(await readJson(page, PROMPT_KEY)).toBeNull();
});

test("N1: no card when the only session was last week", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "back", daysAgo: 7, answer: "Dễ chịu hơn" }]);
  await openHome(page);
  await expect(current(page).getByTestId("practice-week")).toContainText("Tuần này chưa có buổi tập nào.");
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
});

test("N1: an invite tapped elsewhere this week keeps the card away; a corrupted memory counts as empty", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "back", daysAgo: 0, answer: "Dễ chịu hơn" }], "{not json");
  await openHome(page);
  // Corrupted value: the card shows and the value is written again in the right shape.
  await expect(card(page)).toBeVisible();
  const { monday } = await mondays(page);
  expect(await readJson(page, PROMPT_KEY)).toEqual({ version: 1, shownWeek: monday, snoozedUntil: null, invitedWeek: null, dismissed: false });
  // An invite from the sequence screen this week, then a new week begins for the shown flag only.
  await page.evaluate(([key, week]) => localStorage.setItem(key, JSON.stringify({ version: 1, shownWeek: null, snoozedUntil: null, invitedWeek: week, dismissed: false })), [PROMPT_KEY, monday]);
  await page.reload();
  await expect(current(page).getByTestId("practice-week")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(current(page).getByTestId("invite-week")).toHaveCount(0);
});

test("N1: when nothing can be copied the link itself is shown to select by hand", async ({ page }) => {
  await noShareSheet(page, "fail");
  await seed(page, [{ regionId: "whole-body", daysAgo: 0 }]);
  await openHome(page);
  await card(page).getByRole("button", { name: "Rủ bạn tập cùng" }).click();
  await expect(card(page).getByTestId("invite-toast")).toHaveText(/^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/toan-than\?k=s4&m=[a-z0-9]{8}$/);
});

test("N2: Chia sẻ nhịp tuần carries the link of the most practised area; a tie opens whole body; off means no link", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "back", daysAgo: 0 }, { regionId: "back", daysAgo: 0 }, { regionId: "neck-shoulders", daysAgo: 0 }]);
  await openHome(page);
  await nav(page, "Hành trình").click();
  await current(page).getByTestId("journey-share-week").click();
  await expect(sheet(page)).toHaveAttribute("data-kind", "s2");
  const toggle = sheet(page).getByRole("switch", { name: /^Kèm link rủ bạn tập/ });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(sheet(page).getByTestId("share-invite-hint")).toHaveText("Link mở chuỗi Lưng, chủ đề bạn tập nhiều nhất tuần này.");
  const LINK = /^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/lung\?k=s1&m=[a-z0-9]{8}$/;
  await expect(sheet(page).getByTestId("share-invite-link")).toHaveText(LINK);
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/invite-more-s2.png" });

  // Hiding the topic hides the link switch, as on S1.
  await sheet(page).getByRole("switch", { name: "Hiện chủ đề" }).click();
  await expect(sheet(page).getByTestId("share-invite")).toHaveCount(0);
  await sheet(page).getByRole("switch", { name: "Hiện chủ đề" }).click();

  const caption = (await sheet(page).getByLabel("Chữ đi kèm").inputValue()).trim();
  let download = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Tải ảnh" }).click();
  await download;
  await expect.poll(async () => (await copied(page)).length).toBe(1);
  const lines = (await copied(page))[0].split("\n");
  expect(lines[0]).toBe(caption);
  expect(lines[1]).toMatch(LINK);

  await toggle.click();
  await expect(sheet(page).getByTestId("share-invite-link")).toHaveCount(0);
  download = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Tải ảnh" }).click();
  await download;
  await expect.poll(async () => (await copied(page)).length).toBe(2);
  expect((await copied(page))[1]).toBe(caption);
});

test("N2: on a tie the week link opens whole body and names no topic", async ({ page }) => {
  await noShareSheet(page);
  await seed(page, [{ regionId: "back", daysAgo: 0 }, { regionId: "neck-shoulders", daysAgo: 0 }]);
  await openHome(page);
  await nav(page, "Hành trình").click();
  await current(page).getByTestId("journey-share-week").click();
  await expect(sheet(page).getByTestId("share-invite-link")).toHaveText(/^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/toan-than\?k=s1&m=[a-z0-9]{8}$/);
  await expect(sheet(page).getByTestId("share-invite-hint")).toHaveCount(0);
});
