import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// Chút slice 1 (plan 2026-11-25, Owner approved 26/11). The YouTube embed and IFrame API are replaced by a controllable
// fake, as in video-progress.spec.ts: this proves how MCY reacts to the player's reports, not real YouTube playback,
// autoplay on a real iPhone (iOS 15) or a WebView.
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const GUEST_KEY = "mcy.guest.journal.v1";
const CHUT_KEY = "mcy.chut.v1";
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const readJson = (page: Page, key: string) => page.evaluate(storageKey => {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? null : JSON.parse(raw);
}, key);

// The published content snapshot is not part of these tests: answer it at once with 404 (the app then uses the bundled
// catalogue, as before). Without this the request goes to the fixture host mcy-playwright.invalid, whose DNS failure took
// up to ~21 s on Windows (measured 3/12 on b93b31c and on this branch), so the catalogue and the sequence screen waited.
test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
});

async function stubYouTube(page: Page) {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
}
async function enterAsGuest(page: Page) {
  await page.goto("/?mode=web");
  // K0 HV-07: the welcome shows on the first open only; a reload of a returning guest opens Hôm nay directly.
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
}
/** The full sequence of an area (CL1: not its short-version chip, which starts with the same label). */
async function openRegion(page: Page, label: string) {
  await current(page).getByTestId("chut-card").getByRole("button", { name: new RegExp(`^${label}(?! · bản ngắn)`) }).click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
}
/** The fake player plays the loaded clip for a few seconds and then reports its end. */
async function playToEnd(page: Page) {
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  await page.evaluate(() => {
    const player = (window as unknown as { __yt: { time: number; state: number; duration: number; options: { events: { onStateChange: (event: { data: number }) => void } } } }).__yt;
    player.duration = 40; player.state = 1;
    for (let t = 0; t <= 40; t += 1) { player.time = t; player.options.events.onStateChange({ data: 1 }); }
    player.state = 0; player.options.events.onStateChange({ data: 0 });
  });
}
const stubbed = new WeakSet<Page>();
/** One session, then an answer on the end screen. By default it ends early after the first clip (CL1 screen 7: the
 * question is behind the quiet link "Ghi cảm nhận về phần đã xem"); `full` watches every clip to the end. */
async function sessionWithAnswer(page: Page, label: string, answer: string, options: { full?: boolean } = {}) {
  // K0 HV-11: the end screen asks only after at least one clip was watched, so watch the first clip with the fake player.
  if (!stubbed.has(page)) { await stubYouTube(page); stubbed.add(page); }
  await openRegion(page, label);
  // A player left from the previous session in this page must not answer for the new one.
  await page.evaluate(() => { delete (window as unknown as { __yt?: unknown }).__yt; });
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  if (options.full) {
    const end = current(page).getByTestId("chut-end");
    for (let clip = 0; clip < 10 && !(await end.isVisible()); clip += 1) {
      await current(page).getByTestId("chut-countdown").getByRole("button", { name: "Tiếp ngay" }).click();
      await playToEnd(page);
    }
    await expect(end).toBeVisible();
  } else {
    await current(page).getByTestId("chut-countdown").getByRole("button", { name: "Dừng lại" }).click();
    await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
    await expect(current(page).getByTestId("chut-end")).toBeVisible();
    await current(page).getByTestId("chut-early-feedback").click();
  }
  await current(page).getByRole("button", { name: new RegExp(`^${answer}`) }).click();
}
type SeedSession = { regionId: string | null; daysAgo: number; watched: number; total: number; short?: boolean; answer?: string };
/** CL1: earlier Chút sessions (device practice log) and their guest answers (device journal, linked by practiceId). */
async function seedGuestPractice(page: Page, sessions: SeedSession[]) {
  await page.addInitScript(items => {
    if (localStorage.getItem("mcy.practice.log.v1")) return;
    const day = (daysAgo: number) => { const date = new Date(); date.setDate(date.getDate() - daysAgo); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
    const id = (index: number) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    localStorage.setItem("mcy.practice.log.v1", JSON.stringify({ version: 1, entries: items.map((item, index) => ({ id: id(index), day: day(item.daysAgo), regionId: item.regionId, watched: item.watched, total: item.total, seconds: item.watched * 40, ...(item.short ? { short: true } : {}) })) }));
    const answers = items.map((item, index) => ({ item, index })).filter(({ item }) => item.answer);
    if (answers.length) localStorage.setItem("mcy.guest.journal.v1", JSON.stringify({ version: 1, entries: answers.map(({ item, index }) => ({ id: `seed-${index}`, date: day(item.daysAgo), time: "08:30", kind: "Sau tập", status: null, observations: [], lessonTitle: "Chuỗi", outcome: item.answer, practiceId: id(index) })) }));
  }, sessions);
}

test("Hôm nay shows the Chút card with four areas, counts and the approved copy", async ({ page }) => {
  await enterAsGuest(page);
  const card = current(page).getByTestId("chut-card");
  await expect(card.getByRole("heading", { name: /Chút/ })).toContainText("trợ lý");
  await expect(card).toContainText("Gợi ý theo quy tắc");
  await expect(card).not.toContainText("chưa dùng AI"); // D1-7 F1
  await expect(card).toContainText("Chào bạn. Hôm nay bạn muốn tập gì?");
  await expect(card).toContainText("Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.");
  await expect(card.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  const chips = card.locator(".mcy-chut-chip");
  await expect(chips).toHaveCount(4);
  await expect(chips.locator("strong")).toHaveText(["Cổ và vai", "Lưng", "Hông và chân", "Toàn thân"]);
  const summaries = card.getByTestId("chut-chip-summary");
  await expect(summaries.nth(0)).toHaveText(/^4 bài · ~\d+(,5)? phút$/);
  await expect(summaries.nth(1)).toHaveText(/^4 bài · ~\d+(,5)? phút$/);
  await expect(summaries.nth(2)).toHaveText(/^3 bài · ~\d+(,5)? phút$/);
  await expect(summaries.nth(3)).toHaveText(/^4 bài · ~\d+(,5)? phút$/);
  // A 2x2 grid that never scrolls sideways, every chip at least 48px tall.
  const boxes = await Promise.all([0, 1, 2, 3].map(index => chips.nth(index).boundingBox()));
  expect(boxes.every(box => box && box.height >= 48)).toBe(true);
  expect(boxes[0]!.y).toBe(boxes[1]!.y);
  expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y);
  expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  // The old lead paragraph is gone. X0 (Owner Q4, 29/11): the shortest-lessons list left Today; Chút is the one main
  // path, a new learner sees the photo (the step list left with D1-7 F2), and check-in is a quiet link.
  await expect(current(page).getByText("Chọn một bài ngắn bên dưới để bắt đầu ngay.", { exact: false })).toHaveCount(0);
  await expect(current(page).getByTestId("home-quick-picks")).toHaveCount(0);
  await expect(current(page).getByText("3 BÀI NGẮN NHẤT", { exact: false })).toHaveCount(0);
  await expect(current(page).getByText("Ba bài ngắn nhất trong thư viện", { exact: false })).toHaveCount(0);
  await expect(current(page).getByTestId("home-last")).toHaveCount(0);
  await expect(current(page).getByTestId("practice-week")).toHaveCount(0);
  await expect(current(page).getByRole("button", { name: "Bắt đầu check-in", exact: true })).toBeVisible();
});

test("a chip opens its sequence; the learner presses Play, a clip end counts down and the next clip loads in the same player", async ({ page }) => {
  await stubYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Cổ và vai");
  await expect(page.getByText("Cổ và vai · chuỗi 4 bài", { exact: true })).toBeVisible();
  const screen = current(page).locator("main");
  await expect(screen).toContainText("Bạn tự bấm Phát ở bài đầu");
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 1 trên 4");
  await expect(screen.getByTestId("chut-progress")).toContainText(/còn khoảng \d/);
  await expect(screen).toContainText("Chút: Vì bạn chọn cổ và vai. Gợi ý theo quy tắc. Nghỉ 3 giây giữa các bài. Dừng nếu đau tăng.");
  await expect(screen.getByRole("heading", { name: "SẮP TỚI" })).toBeVisible();
  await expect(screen.locator(".mcy-chut-upcoming li")).toHaveCount(3);
  await expect(screen.getByRole("switch", { name: /Tự chuyển sang bài tiếp/ })).toHaveAttribute("aria-checked", "true");
  await expect(screen).not.toContainText("Tắt thì Chút chờ bạn"); // D1-7 D: one sentence in the line above replaces it
  // Nothing plays until the learner presses Play.
  await expect(screen.locator("iframe")).toHaveCount(0);
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await expect(screen.locator('iframe[src*="enablejsapi=1"]')).toHaveCount(1);
  const firstSrc = await screen.locator("iframe").getAttribute("src");

  await playToEnd(page);
  const countdown = screen.getByTestId("chut-countdown");
  await expect(countdown).toContainText("Bài 1 vừa xong");
  await expect(countdown).toContainText("Bài tiếp sau 3 giây");
  await expect(countdown.locator('[aria-live="polite"]')).toHaveCount(1);
  await expect(countdown.getByRole("button", { name: "Dừng lại" })).toBeVisible();
  // No tap: after 3 seconds the next clip is loaded into the same iframe.
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 2 trên 4", { timeout: 6000 });
  await expect(screen.locator("iframe")).toHaveCount(1);
  expect(await screen.locator("iframe").getAttribute("src")).toBe(firstSrc);
  expect(await page.evaluate(() => (window as unknown as { __yt: { loaded: string | null } }).__yt.loaded)).toBeTruthy();
  await expect(screen.locator(".mcy-chut-upcoming li")).toHaveCount(2);

  // "Dừng lại" stops the countdown and leaves a manual "Bài tiếp".
  await playToEnd(page);
  await expect(countdown).toContainText("Bài 2 vừa xong");
  await countdown.getByRole("button", { name: "Dừng lại" }).click();
  await expect(countdown).toHaveCount(0);
  await screen.getByRole("button", { name: "Bài tiếp", exact: true }).click();
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 3 trên 4");

  // "Dừng chuỗi" ends early and says honestly how much was watched: clips 1 and 2 ended; clip 3 was only loaded.
  await screen.getByRole("button", { name: "Dừng chuỗi" }).click();
  const end = current(page).getByTestId("chut-end");
  await expect(end.getByRole("heading", { name: "Buổi vừa rồi" })).toBeVisible();
  await expect(end).toContainText(/^CỔ VÀ VAI · KHOẢNG \d+(,5)? PHÚT/);
  await expect(end.getByTestId("chut-summary")).toContainText(/Đã xem 2\/4 bài · khoảng \d+(,5)? phút/);

  // CL1 screen 7 (Owner 3/12): no question first as if the whole session was done. "Xong, về Hôm nay" comes first, the
  // question is a quiet link that opens exactly the five approved choices; no share, invite or "Lần sau" here.
  const early = end.getByTestId("chut-early");
  await expect(early).toContainText("Gợi ý theo quy tắc");
  await expect(early).not.toContainText("chưa dùng AI");
  await expect(early).toContainText("Dừng lúc nào cũng được. Mình ghi đây là buổi dừng sớm, không tính là tốt hơn hay kém hơn.");
  await expect(early.getByTestId("chut-early-next")).toHaveText("Lần tới, Chút sẽ gợi ý bản ngắn của vùng này. Bạn vẫn chọn vùng khác được.");
  await expect(end.locator(".mcy-chut-choice")).toHaveCount(0);
  const done = end.getByRole("button", { name: "Xong, về Hôm nay" });
  const link = end.getByRole("button", { name: "Ghi cảm nhận về phần đã xem" });
  await expect(end.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  expect((await done.boundingBox())!.y).toBeLessThan((await link.boundingBox())!.y);
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await link.click();
  await expect(end.locator(".mcy-chut-choice")).toHaveText(["Dễ chịu hơn", "Như cũ", "Khó chịu hơn", "Chưa rõ", /^Bỏ qua/]);
  await end.getByRole("button", { name: "Như cũ" }).click();
  await expect(end).toContainText("Cảm ơn bạn đã ghi lại.");
  // CL1 screen 7b (Owner 5/12, section 14 (b)): an early stop answered "Như cũ" brings back share and invite; still no
  // "Lần sau" and no account invitation.
  await expect(end.getByTestId("chut-share")).toBeVisible();
  await expect(end.getByRole("button", { name: "Rủ bạn tập cùng" })).toBeVisible();
  await expect(end.getByTestId("chut-next")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const journal = await readJson(page, GUEST_KEY);
  const log = await readJson(page, "mcy.practice.log.v1");
  expect(journal.entries[0]).toMatchObject({ outcome: "Như cũ", endedEarly: true, practiceId: log.entries[0].id });
  expect(log.entries[0]).toMatchObject({ regionId: "neck-shoulders", watched: 2, total: 4 });
  expect("short" in log.entries[0]).toBe(false);

  // Back on Hôm nay, rule R2: the 2-clip short version of the same area is suggested, with its reason and "Vì sao".
  await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
  const card = current(page).getByTestId("chut-card");
  await expect(card.getByTestId("chut-reason")).toHaveText("Lần trước bạn xem 2 trên 4 bài rồi dừng. Hôm nay có bản ngắn 2 bài, nếu bạn muốn.");
  const shortChip = card.locator('[data-short="true"]');
  await expect(shortChip).toContainText("Cổ và vai · bản ngắn");
  await expect(shortChip).toContainText("Gợi ý hôm nay");
  await expect(shortChip.getByTestId("chut-short-summary")).toHaveText(/^2 bài · ~\d+(,5)? phút$/);
  await expect(card.locator('[data-suggested="true"]')).toHaveCount(1);
  await expect(card.getByTestId("chut-chip-summary")).toHaveCount(4);
  // CL1 (c1, c2): the reason replaces the "Lần trước" line; the approved note stays in every state, R2 included.
  await expect(current(page).getByTestId("home-last")).toHaveCount(0);
  await expect(card).toContainText("Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.");
  // CL1 screen 4b (c3, d): the R2 sheet says how far the learner got, repeats their answer, gives both real lengths and
  // the R2 rules sentence instead of "Không gợi ý lại vùng vừa tập…".
  await card.getByRole("button", { name: "Vì sao gợi ý này" }).click();
  const whyBody = page.getByRole("dialog", { name: "Vì sao gợi ý này" }).getByTestId("chut-why");
  await expect(whyBody.locator("li")).toHaveText([
    /^Buổi lần trước: Cổ và vai · .+$/,
    "Bạn đã xem 2 trên 4 bài rồi dừng",
    "Bạn ghi sau buổi đó: Như cũ",
    /^Độ dài thật của Cổ và vai: Chuỗi đầy đủ: 4 bài · khoảng \d+(,5)? phút\. Bản ngắn: 2 bài · khoảng \d+(,5)? phút\.$/,
  ]);
  await expect(whyBody).toContainText("Bạn dừng giữa chừng nên Chút gợi ý lại đúng vùng đó, bản ngắn 2 bài. Câu trả lời của bạn chỉ quyết định chuỗi đủ bài, bản ngắn, hay tạm không gợi ý.");
  await expect(whyBody).not.toContainText("Không gợi ý lại vùng vừa tập");
  await whyBody.getByRole("button", { name: "Đã hiểu" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Two taps to the video: the short chip, then Phát.
  await shortChip.click();
  await expect(page.getByText("Cổ và vai · chuỗi 2 bài", { exact: true })).toBeVisible();
  await expect(current(page).locator("main")).toContainText("Chút: Bản ngắn 2 bài vì lần trước bạn dừng sớm. Gợi ý theo quy tắc. Nghỉ 3 giây giữa các bài. Dừng nếu đau tăng.");
  await expect(current(page).getByTestId("chut-progress")).toContainText("Bài 1 trên 2");
  await expect(current(page).getByRole("button", { name: /^Phát bài học/ })).toBeVisible();
});

test("CL1: a short version stopped early again is marked on this device and Chút goes back to rotation", async ({ page }) => {
  await seedGuestPractice(page, [{ regionId: "neck-shoulders", daysAgo: 1, watched: 1, total: 4 }]);
  await stubYouTube(page);
  await enterAsGuest(page);
  await current(page).getByTestId("chut-card").locator('[data-short="true"]').click();
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  await current(page).getByTestId("chut-countdown").getByRole("button", { name: "Dừng lại" }).click();
  await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
  const end = current(page).getByTestId("chut-end");
  await expect(end.getByTestId("chut-summary")).toContainText("Đã xem 1/2 bài");
  await expect(end.getByTestId("chut-early")).toBeVisible();
  await expect(end.getByTestId("chut-early-next")).toHaveCount(0);
  const log = await readJson(page, "mcy.practice.log.v1");
  expect(log.entries.at(-1)).toMatchObject({ regionId: "neck-shoulders", watched: 1, total: 2, short: true });
  await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
  const card = current(page).getByTestId("chut-card");
  await expect(card.locator('[data-short="true"]')).toHaveCount(0);
  await expect(card.getByTestId("chut-reason")).toHaveText("Gợi ý Lưng, vì lần trước bạn tập Cổ và vai.");
  await expect(card.locator('[data-suggested="true"]')).toHaveAttribute("data-region", "back");
});

test("a sequence watched to the end reaches the end screen; turning auto-advance off waits for Bài tiếp and is remembered", async ({ page }) => {
  await stubYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Hông và chân");
  const screen = current(page).locator("main");
  await screen.getByRole("switch", { name: /Tự chuyển sang bài tiếp/ }).click();
  await expect(screen.getByRole("switch", { name: /Tự chuyển sang bài tiếp/ })).toHaveAttribute("aria-checked", "false");
  expect((await readJson(page, CHUT_KEY))?.autoAdvance).toBe(false);
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  for (const step of [1, 2]) {
    await playToEnd(page);
    await expect(screen.getByTestId("chut-countdown")).toHaveCount(0);
    await screen.getByRole("button", { name: "Bài tiếp", exact: true }).click();
    await expect(screen.getByTestId("chut-progress")).toContainText(`Bài ${step + 1} trên 3`);
  }
  await playToEnd(page);
  const end = current(page).getByTestId("chut-end");
  await expect(end.getByTestId("chut-summary")).toContainText("Đã xem 3/3 bài");
  await expect(end).toContainText("Thấy thế nào sau buổi này? Bạn ghi lại hay bỏ qua đều được.");
  await expect(end).toContainText("Không ghi gì. Bỏ qua không bị tính là tốt hơn hay kém hơn.");
  await expect(end).toContainText("Đây là cảm nhận của riêng bạn về cả buổi. Chút không tính phần trăm và không so sánh bạn với ai. Nếu bạn chưa có tài khoản, câu trả lời chỉ ở trên máy này.");
  await expect(end.locator(".mcy-chut-choice")).toHaveText(["Dễ chịu hơn", "Như cũ", "Khó chịu hơn", "Chưa rõ", /^Bỏ qua/]);
  // The switch stays off after a reload (this device only).
  await page.reload();
  await enterAsGuest(page);
  await openRegion(page, "Lưng");
  await expect(current(page).getByRole("switch", { name: /Tự chuyển sang bài tiếp/ })).toHaveAttribute("aria-checked", "false");
});

test("under reduced motion the countdown is text only", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await stubYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Toàn thân");
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  const countdown = current(page).getByTestId("chut-countdown");
  await expect(countdown).toContainText("Bài tiếp sau 3 giây");
  await expect(countdown.locator(".mcy-chut-countdown-bar")).toHaveCount(0);
  await countdown.getByRole("button", { name: "Tiếp ngay" }).click();
  await expect(current(page).getByTestId("chut-progress")).toContainText("Bài 2 trên 4");
});

test("offline Play shows the retry copy instead of a broken player", async ({ page, context }) => {
  await stubYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Lưng");
  await context.setOffline(true);
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  // PL-14 (board PL17-23-14-31, Owner 24/12): the offline line is short and has the retry button only.
  await expect(current(page).getByRole("alert")).toContainText("Chưa có mạng. Kết nối rồi thử lại.");
  await expect(current(page).getByRole("link", { name: "Mở trên YouTube" })).toHaveCount(0);
  await expect(current(page).locator("iframe")).toHaveCount(0);
  await context.setOffline(false);
  await current(page).getByRole("button", { name: "Thử lại" }).click();
  await expect(current(page).locator("iframe")).toHaveCount(1);
});

// PL-14: the player never answers while the network is up (YouTube blocked or slow). After ~3 s a status line says the video is opening;
// after 12 s the cause is named and the learner can retry or open the video on YouTube.
async function hangYouTube(page: Page) {
  await page.route("https://www.youtube-nocookie.com/embed/**", () => undefined);
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
}
test("a video that is slow to open says so after 3 seconds, then names YouTube after 12", async ({ page }) => {
  await page.clock.install();
  await hangYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Lưng");
  await current(page).getByRole("button", { name: /^Phát bài học/ }).click();
  await expect(current(page).getByText("Đang mở video…")).toHaveCount(0);
  await page.clock.runFor(3100);
  await expect(current(page).getByRole("status").filter({ hasText: "Đang mở video…" })).toBeVisible();
  await expect(current(page).getByText("Chưa mở được video từ YouTube.")).toHaveCount(0);
  await page.clock.runFor(9000);
  const alert = current(page).getByRole("alert");
  await expect(alert).toContainText("Chưa mở được video từ YouTube.");
  await expect(alert).not.toContainText("Chưa có mạng");
  await expect(current(page).getByText("Đang mở video…")).toHaveCount(0);
  const open = alert.getByRole("link", { name: "Mở trên YouTube" });
  await expect(open).toHaveAttribute("href", /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", /noopener/);
  await expect(alert.getByRole("button", { name: "Thử lại" })).toBeVisible();
  // The way out stays reachable.
  await expect(current(page).getByRole("button", { name: /Dừng chuỗi/ }).or(current(page).getByText(/đau hoặc khó chịu/i)).first()).toBeVisible();
  await page.unroute("https://www.youtube-nocookie.com/embed/**");
  await stubYouTube(page);
  await alert.getByRole("button", { name: "Thử lại" }).click();
  await expect(current(page).locator("iframe")).toHaveCount(1);
  await expect(current(page).getByRole("alert")).toHaveCount(0);
});

test("a guest answer goes to the device journal and shows in Hành trình; Bỏ qua writes nothing", async ({ page }) => {
  await enterAsGuest(page);
  // Bỏ qua: nothing is written, no thanks line, only the way home.
  await sessionWithAnswer(page, "Cổ và vai", "Bỏ qua");
  await expect(current(page).getByText("Cảm ơn bạn đã ghi lại.")).toHaveCount(0);
  expect(await readJson(page, GUEST_KEY)).toBeNull();
  // CL1 screen 7b: an early stop then "Bỏ qua" gets neither share nor invite.
  await expect(current(page).getByTestId("chut-share")).toHaveCount(0);
  await expect(current(page).getByTestId("chut-invite-friend")).toHaveCount(0);
  await current(page).getByRole("button", { name: "Xong, về Hôm nay" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();

  await sessionWithAnswer(page, "Cổ và vai", "Dễ chịu hơn");
  await expect(current(page).getByText("Cảm ơn bạn đã ghi lại.")).toBeVisible();
  // CL1 screen 7b: "Dễ chịu hơn" after an early stop brings share and invite back.
  await expect(current(page).getByTestId("chut-share")).toBeVisible();
  await expect(current(page).getByTestId("chut-invite-friend")).toBeVisible();
  const stored = await readJson(page, GUEST_KEY);
  expect(stored.entries).toHaveLength(1);
  expect(stored.entries[0]).toMatchObject({ kind: "Sau tập", lessonTitle: "Chuỗi Cổ và vai", outcome: "Dễ chịu hơn", endedEarly: true });
  // CL1 (Owner 3/12, question 9): the answer keeps the id of its session in the device practice log, on this device only.
  expect(stored.entries[0].practiceId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect((await readJson(page, "mcy.practice.log.v1")).entries.map((entry: { id: string }) => entry.id)).toContain(stored.entries[0].practiceId);
  // K0 HV-13: the week card on the end screen is ivory text on dark forest green (readable, WCAG AA), and says "buổi tập".
  const week = current(page).getByTestId("chut-end").getByTestId("practice-week");
  await expect(week).toContainText(/Tuần này: \d+ buổi tập/);
  expect(await week.evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector(".mcy-week-line") as Element).color])).toEqual(["rgb(37, 55, 45)", "rgb(243, 241, 233)"]);
  // CL1 screen 7: a session stopped early never opens the account invitation, even as the 2nd session.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await current(page).getByRole("button", { name: "Xong, về Hôm nay" }).click();
  await nav(page, "Hành trình").click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  await expect(current(page).locator(".mcy-snapshot-heading")).toContainText("Chuỗi Cổ và vai");
  await expect(current(page).locator(".mcy-snapshot-meta").first()).toContainText("Dễ chịu hơn");
  // K0 HV-12: Journey names a "lần ghi cảm nhận", and a session entry with an answer shows one sentence, not "no level" beside it.
  await expect(current(page).locator(".mcy-timeline-carousel")).toContainText("1 lần ghi cảm nhận");
  await expect(current(page).getByText("Chưa có mức cảm nhận cho bản ghi này.")).toHaveCount(0);
  // The Chút memory holds counters only and never touches the guest journal key.
  const memory = await readJson(page, CHUT_KEY);
  expect(Object.keys(memory).sort()).toEqual(["autoAdvance", "invitesShown", "nextInviteAt", "sessions", "version"]);
  expect(memory.sessions).toBe(2);
});

test("the account invitation opens after the 2nd session, at most once per run, and not on the next session after Để sau", async ({ page }) => {
  await enterAsGuest(page);
  await sessionWithAnswer(page, "Hông và chân", "Như cũ", { full: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // CL1 screen 10: after a full session answered "Như cũ", one line says why the next area.
  await expect(current(page).getByTestId("chut-next-reason")).toHaveText("Vì hôm nay bạn tập Hông và chân. Bạn ghi “Như cũ”, nên chuỗi vẫn đủ bài.");
  await current(page).getByRole("button", { name: "Xong, về Hôm nay" }).click();

  await sessionWithAnswer(page, "Hông và chân", "Chưa rõ", { full: true });
  await expect(current(page).getByTestId("chut-next")).toBeVisible();
  await expect(current(page).getByTestId("chut-next-reason")).toHaveCount(0);
  const dialog = page.getByRole("dialog", { name: "Lưu cảm nhận và Hành trình của bạn" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Tạo tài khoản để lưu cảm nhận và Hành trình của bạn khi đổi điện thoại. Bạn vẫn xem bài mà không cần tài khoản.");
  await expect(dialog).toContainText("Xác minh bằng mã gửi qua email. Bạn xóa được tài khoản trong Cá nhân.");
  await expect(dialog.getByRole("button", { name: "Tạo tài khoản" })).toBeVisible();
  await dialog.getByRole("button", { name: "Để sau" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await readJson(page, CHUT_KEY)).toMatchObject({ sessions: 2, invitesShown: 1, nextInviteAt: 5 });
  await current(page).getByRole("button", { name: "Xong, về Hôm nay" }).click();

  // A new app run: the 3rd session is inside the wait after "Để sau".
  await page.reload();
  await enterAsGuest(page);
  await sessionWithAnswer(page, "Hông và chân", "Như cũ", { full: true });
  await expect(current(page).getByText("Cảm ơn bạn đã ghi lại.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await readJson(page, CHUT_KEY)).toMatchObject({ sessions: 3, invitesShown: 1 });
});

test("Tạo tài khoản in the invitation opens account creation", async ({ page }) => {
  await page.addInitScript(key => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, sessions: 1, invitesShown: 0, nextInviteAt: 2, autoAdvance: true })); }, CHUT_KEY);
  await enterAsGuest(page);
  // D1-3 C2 (Owner 24/12/2026): "Khó chịu hơn" no longer opens the invitation, so this session answers "Như cũ".
  await sessionWithAnswer(page, "Hông và chân", "Như cũ", { full: true });
  await page.getByRole("dialog").getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Tài khoản" })).toBeVisible();
});

// U2 (board AI9, Owner approved 6/12): the stop copy changed from "Dừng ở đây / Tự xem thư viện" to the facility line, a
// map search and one collapsed "Bài nhẹ" list. The fixed sentence, the no-network rule and "no phone number" stay checked.
test("the pain screen is fixed copy, sends no request before Bài nhẹ is opened, offers a map search and a collapsed gentle list", async ({ page }, testInfo) => {
  await enterAsGuest(page);
  await page.waitForLoadState("networkidle");
  // Today's Chút card reads the catalogue once per session; wait until that read has finished (the chips show their
  // counts) so only what the pain screen itself sends is recorded below.
  await expect(current(page).getByTestId("chut-chip-summary").first()).toContainText("bài");
  await page.waitForLoadState("networkidle");
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await current(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).click();
  const pain = current(page).getByTestId("chut-pain");
  await expect(pain).toContainText("Câu cố định · không do AI viết");
  await expect(pain).toContainText("Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.");
  await expect(pain).toContainText("Hãy đến cơ sở y tế gần nhất để được kiểm tra.");
  await expect(pain.getByRole("alert")).toContainText("Mình không thay được người hướng dẫn.");
  // No phone number at all on the medical stop (115 is only for the self-harm stop), and no AI text.
  expect(await pain.innerText()).not.toMatch(/\d{3,}/);
  const map = pain.getByRole("link", { name: "Tìm cơ sở y tế gần nhất" });
  await expect(map).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=c%C6%A1%20s%E1%BB%9F%20y%20t%E1%BA%BF");
  await expect(map).toHaveAttribute("target", "_blank");
  await expect(map).toHaveAttribute("rel", "noopener noreferrer");
  const gentle = pain.getByRole("button", { name: "Bài nhẹ" });
  await expect(gentle).toHaveAttribute("aria-expanded", "false");
  await expect(pain.getByTestId("chut-stop-gentle-list")).toBeHidden();
  expect(requests.filter(url => !url.startsWith("http://127.0.0.1"))).toEqual([]);
  expect(requests.filter(url => !/\.(js|css|woff2?|webp|png|svg)(\?|$)/.test(url))).toEqual([]);
  const layout = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.width);
  // Wait for the push transition to settle so the screenshot shows only the stop screen.
  await expect.poll(() => page.locator('.flow-screen[data-flow-current="true"]').evaluate(screen => Math.round(screen.getBoundingClientRect().left - screen.parentElement!.getBoundingClientRect().left))).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("stop-medical-collapsed-390.png") });

  // Keyboard: the toggle is a real button, so Enter opens and closes it.
  await gentle.focus();
  await page.keyboard.press("Enter");
  await expect(gentle).toHaveAttribute("aria-expanded", "true");
  const list = pain.getByTestId("chut-stop-gentle-list");
  await expect(list.locator(".mcy-stop-gentle-row")).toHaveCount(2);
  // Opening the list may read the (cached) catalogue from this app and load YouTube preview images; nothing else.
  expect(requests.filter(url => !url.startsWith("http://127.0.0.1") && !/^https:\/\/i\.ytimg\.com\//.test(url))).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("stop-medical-expanded-390.png") });
  await page.keyboard.press("Enter");
  await expect(gentle).toHaveAttribute("aria-expanded", "false");
  await gentle.click();
  await list.locator(".mcy-stop-gentle-row").first().click();
  await expect(current(page).getByTestId("course-video")).toBeVisible();
  await page.getByRole("button", { name: "Quay lại" }).click();

  await current(page).getByTestId("chut-pain").getByRole("button", { name: "Về Hôm nay" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
});

test("the stop screen fits the frameless web surface at 1280 px", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await enterAsGuest(page);
  await current(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" }).click();
  const pain = current(page).getByTestId("chut-pain");
  await expect(pain.getByRole("link", { name: "Tìm cơ sở y tế gần nhất" })).toBeVisible();
  await pain.getByRole("button", { name: "Bài nhẹ" }).click();
  await expect(pain.locator(".mcy-stop-gentle-row")).toHaveCount(2);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("stop-medical-expanded-1280.png") });
});

test("a clip skipped with Bài tiếp is not counted as watched", async ({ page }) => {
  await stubYouTube(page);
  await enterAsGuest(page);
  await openRegion(page, "Hông và chân");
  const screen = current(page).locator("main");
  await screen.getByRole("switch", { name: /Tự chuyển sang bài tiếp/ }).click();
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  for (const step of [1, 2]) {
    await screen.getByRole("button", { name: "Bài tiếp", exact: true }).click();
    await expect(screen.getByTestId("chut-progress")).toContainText(`Bài ${step + 1} trên 3`);
  }
  await playToEnd(page);
  const end = current(page).getByTestId("chut-end");
  await expect(end.getByTestId("chut-summary")).toContainText("Đã xem 1/3 bài");
  await expect(end).not.toContainText("Đã xem 3/3 bài");
});

test("without the YouTube API the learner moves on and finishes with their own taps", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.abort());
  await enterAsGuest(page);
  await openRegion(page, "Hông và chân");
  const screen = current(page).locator("main");
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  for (const step of [1, 2]) {
    await screen.getByRole("button", { name: "Bài tiếp", exact: true }).click();
    await expect(screen.getByTestId("chut-progress")).toContainText(`Bài ${step + 1} trên 3`);
  }
  await screen.getByRole("button", { name: "Xong chuỗi", exact: true }).click();
  await expect(current(page).getByTestId("chut-end").getByTestId("chut-summary")).toContainText("Đã xem 3/3 bài");
});

test("stopping before the first clip ends goes back to Hôm nay without asking (K0 HV-11), with one status line (CL1 screen 8)", async ({ page }) => {
  await enterAsGuest(page);
  await openRegion(page, "Cổ và vai");
  await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("chut-end")).toHaveCount(0);
  await expect(current(page).last()).not.toContainText("Đã xem 0/");
  const status = current(page).getByTestId("chut-zero-stop");
  await expect(status).toHaveAttribute("role", "status");
  await expect(status).toHaveText("Chưa xong bài nào nên Chút không ghi buổi này.");
  expect(await readJson(page, "mcy.practice.log.v1")).toBeNull();
  await expect(current(page).getByTestId("chut-card").locator('[data-suggested="true"]')).toHaveCount(0);
  // Gone at the next touch.
  await current(page).getByRole("heading", { level: 1 }).click();
  await expect(status).toHaveText("");
});

test("CL1 R3 and “Vì sao gợi ý này”: the learner's own answer keeps the full sequence; the sheet lists what was used", async ({ page }) => {
  await seedGuestPractice(page, [{ regionId: "neck-shoulders", daysAgo: 2, watched: 4, total: 4, answer: "Như cũ" }]);
  await enterAsGuest(page);
  const card = current(page).getByTestId("chut-card");
  await expect(card).toHaveAttribute("data-rule", "R3");
  await expect(card).toContainText("Chào bạn. Hôm nay bạn muốn tập gì?");
  // CL1 (c1): no "Lần trước" line while a rule gives its reason.
  await expect(current(page).getByTestId("home-last")).toHaveCount(0);
  await expect(card.getByTestId("chut-reason")).toHaveText("Gợi ý Lưng, vì lần trước bạn tập Cổ và vai. Bạn ghi “Như cũ”, nên chuỗi vẫn đủ bài như thường.");
  const suggested = card.locator('[data-suggested="true"]');
  await expect(suggested).toHaveCount(1);
  await expect(suggested).toHaveAttribute("data-region", "back");
  await expect(suggested).toContainText("Gợi ý hôm nay");
  // Not colour alone: a thicker border than the other chips.
  const [strong, plain] = await Promise.all([suggested.evaluate(el => getComputedStyle(el).borderTopWidth), card.locator('.mcy-chut-chip[data-region="hips-legs"]').evaluate(el => getComputedStyle(el).borderTopWidth)]);
  expect(parseFloat(strong)).toBeGreaterThan(parseFloat(plain));
  await expect(card.getByTestId("chut-chip-summary")).toHaveCount(4);
  await expect(card.getByTestId("chut-chip-summary").first()).toContainText("bài");
  const why = card.getByRole("button", { name: "Vì sao gợi ý này" });
  expect((await why.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await why.click();
  const sheet = page.getByRole("dialog", { name: "Vì sao gợi ý này" });
  await expect(sheet).toBeVisible();
  const body = sheet.getByTestId("chut-why");
  await expect(body).toContainText("Gợi ý theo quy tắc");
  await expect(body).not.toContainText("chưa dùng AI");
  await expect(body.locator("h3")).toHaveText(["CHÚT ĐÃ DÙNG", "QUY TẮC", "CHÚT KHÔNG DÙNG"]);
  // CL1 (d, Owner 5/12): both real lengths in one line, rounded to the half minute like the chips.
  await expect(body.locator("li")).toHaveText([/^Buổi lần trước: Cổ và vai · (Thứ .+|Chủ nhật) \d+\/\d+$/, "Bạn ghi sau buổi đó: Như cũ", /^Độ dài thật của Lưng: Chuỗi đầy đủ: 4 bài · khoảng \d+(,5)? phút\. Bản ngắn: 2 bài · khoảng \d+(,5)? phút\.$/]);
  await expect(body).toContainText("Không gợi ý lại vùng vừa tập, ưu tiên vùng lâu chưa tập. Câu trả lời của bạn chỉ quyết định chuỗi đủ bài, bản ngắn, hay tạm không gợi ý.");
  await expect(body).toContainText("Ghi nhận cơ thể (check-in), AI, dữ liệu của người khác.");
  await expect(body).toContainText("Các thông tin trên chỉ đọc trên máy này. Gợi ý theo quy tắc, chưa phải chỉ định.");
  await body.getByRole("button", { name: "Đã hiểu" }).click();
  await expect(sheet).toHaveCount(0);
  // Two taps to the video from the suggested area.
  await stubYouTube(page);
  await suggested.click();
  await expect(page.getByText("Lưng · chuỗi 4 bài", { exact: true })).toBeVisible();
  await expect(current(page).getByRole("button", { name: /^Phát bài học/ })).toBeVisible();
});

test("CL1 R1: after “Khó chịu hơn” no area is suggested and the pain path comes first", async ({ page }) => {
  await seedGuestPractice(page, [{ regionId: "back", daysAgo: 1, watched: 4, total: 4, answer: "Khó chịu hơn" }]);
  await enterAsGuest(page);
  const card = current(page).getByTestId("chut-card");
  await expect(card).toHaveAttribute("data-rule", "R1");
  await expect(card).toContainText("Câu cố định · không do AI viết");
  await expect(card.getByTestId("chut-rest-note")).toHaveText("Nghỉ ngơi cũng là một lựa chọn tốt. Nếu khó chịu kéo dài, hãy hỏi ý kiến người có chuyên môn.");
  await expect(current(page).getByTestId("home-last")).toHaveCount(0);
  await expect(card).toContainText("Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.");
  await expect(card).toContainText("Nếu hôm nay bạn vẫn muốn tập, chọn vùng nào cũng được. Chút tạm không gợi ý vùng nào.");
  await expect(card).not.toContainText("Chào bạn. Hôm nay bạn muốn tập gì?");
  await expect(card.locator('[data-suggested="true"]')).toHaveCount(0);
  await expect(card.getByTestId("chut-reason")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Vì sao gợi ý này" })).toHaveCount(0);
  const pain = card.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" });
  await expect(pain).toHaveCount(1);
  expect((await pain.boundingBox())!.y).toBeLessThan((await card.locator(".mcy-chut-chip").first().boundingBox())!.y);
  await expect(card.locator(".mcy-chut-chip")).toHaveCount(4);
  await pain.click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
});

test("CL1 R5 and R6: all four areas today, or a last session older than 7 days, suggest nothing", async ({ page }) => {
  await seedGuestPractice(page, ["neck-shoulders", "back", "hips-legs", "whole-body"].map(regionId => ({ regionId, daysAgo: 0, watched: 2, total: 2, answer: "Dễ chịu hơn" })));
  await enterAsGuest(page);
  const card = current(page).getByTestId("chut-card");
  await expect(card).toHaveAttribute("data-rule", "R5");
  await expect(card).toContainText("Hôm nay bạn đã tập cả 4 vùng. Bạn có thể nghỉ, hoặc chọn lại vùng nào cũng được.");
  await expect(card.locator('[data-suggested="true"]')).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Vì sao gợi ý này" })).toHaveCount(0);
  await expect(card.locator(".mcy-chut-chip")).toHaveCount(4);
  await expect(current(page).getByTestId("home-last")).toHaveCount(0);

  await page.evaluate(() => {
    const date = new Date(); date.setDate(date.getDate() - 8);
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    localStorage.setItem("mcy.practice.log.v1", JSON.stringify({ version: 1, entries: [{ id: "00000000-0000-4000-8000-000000000009", day, regionId: "back", watched: 1, total: 4, seconds: 40 }] }));
    localStorage.removeItem("mcy.guest.journal.v1");
  });
  await page.reload();
  await enterAsGuest(page);
  await expect(current(page).getByTestId("chut-card")).toHaveAttribute("data-rule", "R6");
  await expect(current(page).getByTestId("chut-card")).toContainText("Chào bạn. Hôm nay bạn muốn tập gì?");
  await expect(current(page).getByTestId("chut-card").locator('[data-suggested="true"]')).toHaveCount(0);
  await expect(current(page).getByTestId("chut-reason")).toHaveCount(0);
  // CL1 (c1): R6 keeps the "Lần trước" line as before.
  await expect(current(page).getByTestId("home-last")).toContainText("Lần trước: Lưng · ");
});

test("CL1 (a, Owner 5/12): all four areas today wins over a short version, even when the last session stopped early", async ({ page }) => {
  await seedGuestPractice(page, [
    ...["neck-shoulders", "back", "hips-legs"].map(regionId => ({ regionId, daysAgo: 0, watched: 2, total: 2 })),
    { regionId: "whole-body", daysAgo: 0, watched: 1, total: 4 },
  ]);
  await enterAsGuest(page);
  const card = current(page).getByTestId("chut-card");
  await expect(card).toHaveAttribute("data-rule", "R5");
  await expect(card).toContainText("Hôm nay bạn đã tập cả 4 vùng. Bạn có thể nghỉ, hoặc chọn lại vùng nào cũng được.");
  await expect(card.locator('[data-short="true"]')).toHaveCount(0);
  await expect(card.locator('[data-suggested="true"]')).toHaveCount(0);
});

// D1-3 (board approved by the Owner 24/12/2026): after "Khó chịu hơn" the way to the pain screen sits right under the rest
// sentence, and no account invitation covers it (C2). The other answers stay as they were.
test("D1-3: “Khó chịu hơn” shows the pain link under the rest sentence, keeps the answer, and opens no account invitation", async ({ page }) => {
  await page.addInitScript(key => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, sessions: 1, invitesShown: 0, nextInviteAt: 2, autoAdvance: true })); }, CHUT_KEY);
  await page.setViewportSize({ width: 320, height: 568 });
  await enterAsGuest(page);
  await sessionWithAnswer(page, "Hông và chân", "Khó chịu hơn", { full: true });
  const end = current(page).getByTestId("chut-end");
  const link = end.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" });
  await expect(link).toBeVisible();
  const box = (await link.boundingBox())!, rest = (await end.getByTestId("chut-rest").boundingBox())!, week = (await end.getByTestId("practice-week").boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y).toBeGreaterThanOrEqual(rest.y + rest.height);
  expect(box.y + box.height).toBeLessThanOrEqual(week.y);
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The invitation was not used up either: it may still come after another session.
  expect(await readJson(page, CHUT_KEY)).toMatchObject({ sessions: 2, invitesShown: 0, nextInviteAt: 2 });

  const before = await readJson(page, "mcy.guest.journal.v1");
  await link.click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await expect(end).toContainText("Cảm ơn bạn đã ghi lại.");
  await expect(end.getByTestId("chut-rest")).toBeVisible();
  expect(await readJson(page, "mcy.guest.journal.v1")).toEqual(before);
  expect(before.entries.map((entry: { outcome: string }) => entry.outcome)).toEqual(["Khó chịu hơn"]);
});

test("D1-3: the pain link also follows “Khó chịu hơn” after an early stop, and no other answer", async ({ page }) => {
  await enterAsGuest(page);
  for (const answer of ["Dễ chịu hơn", "Chưa rõ", "Bỏ qua", "Khó chịu hơn"]) {
    await sessionWithAnswer(page, "Lưng", answer);
    const end = current(page).getByTestId("chut-end");
    await expect(end.getByRole("button", { name: "Xem Hành trình" })).toBeVisible();
    await expect(end.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toHaveCount(answer === "Khó chịu hơn" ? 1 : 0);
    await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
  }
});

test("CL1 (b, Owner 5/12): an early stop answered “Chưa rõ” or “Khó chịu hơn” gets neither share nor invite", async ({ page }) => {
  await enterAsGuest(page);
  for (const answer of ["Chưa rõ", "Khó chịu hơn"]) {
    await sessionWithAnswer(page, "Lưng", answer);
    const end = current(page).getByTestId("chut-end");
    await expect(end).toContainText("Cảm ơn bạn đã ghi lại.");
    await expect(end.getByTestId("chut-share")).toHaveCount(0);
    await expect(end.getByTestId("chut-invite-friend")).toHaveCount(0);
    await expect(end.getByTestId("chut-next")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
  }
});
