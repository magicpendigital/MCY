import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// "7 ngày làm quen" (plan 2026-12-15-seven-day-programme, drawing CP1 approved by the Owner 15/12). The YouTube embed and IFrame
// API are replaced by the same controllable fake as chut-slice1.spec.ts: this proves how MCY reacts to the player's reports on
// a desktop browser, not real YouTube playback, autoplay on an iPhone (iOS 15), a WebView or TalkBack.
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const KEY = "mcy.program7.v1";
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const stored = (page: Page) => page.evaluate(key => localStorage.getItem(key), KEY);
const day = (offset: number) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

// No published snapshot in these tests: answer at once instead of waiting on the fixture host's DNS failure (see chut-slice1).
test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
  await page.addInitScript(() => {
    const store = window as unknown as { __copied: string[] };
    store.__copied = [];
    try { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); } catch { /* not present */ }
    try { Object.defineProperty(Navigator.prototype, "canShare", { value: undefined, configurable: true }); } catch { /* not present */ }
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { store.__copied.push(text); } } });
  });
});

/** Puts a raw value in the programme key before the app starts (only the first load of this browser context, so a reload keeps
 * what the app wrote, even when it removed the key). */
async function seed(page: Page, raw: string) {
  await page.addInitScript(({ key, value }) => {
    if (localStorage.getItem("__programme_seeded") !== null) return;
    localStorage.setItem("__programme_seeded", "1");
    localStorage.setItem(key, value);
  }, { key: KEY, value: raw });
}
const progress = (done: number[]) => JSON.stringify({ v: 1, startedDay: day(10), done: Object.fromEntries(done.map((value, index) => [String(value), day(9 - index)])) });

async function enterAsGuest(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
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
/** Both clips of the open programme day, to their end; the end screen follows. */
async function watchBothClips(page: Page) {
  const screen = current(page);
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 1 trên 2");
  await page.evaluate(() => { delete (window as unknown as { __yt?: unknown }).__yt; });
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  await expect(screen.getByTestId("chut-countdown")).toContainText("Bài 1 vừa xong");
  await screen.getByTestId("chut-countdown").getByRole("button", { name: "Tiếp ngay" }).click();
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 2 trên 2");
  await playToEnd(page);
  await expect(current(page).getByTestId("chut-end")).toBeVisible();
}
const rows = (page: Page) => current(page).getByTestId("programme-list").locator("li button");

test("a guest starts day 1 from Khám phá, watches both clips, and Hôm nay then shows Ngày 2 trong 7", async ({ page }) => {
  await enterAsGuest(page);
  // Not started: nothing on Hôm nay, a one-line intro on Khám phá, Chút stays where it is.
  await expect(current(page).getByTestId("programme-home-card")).toHaveCount(0);
  await expect(current(page).getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  await nav(page, "Khám phá").click();
  const intro = current(page).getByTestId("programme-discover-card");
  await expect(intro.getByRole("heading", { name: "7 ngày làm quen" })).toBeVisible();
  await expect(intro).toContainText("Miễn phí · mỗi ngày hai bài ngắn · làm theo nhịp của bạn");
  // The lessons stay the focus: the free-lesson heading and the first video group are still on this first screen.
  await expect(current(page).getByRole("heading", { name: "Bài học yoga miễn phí" })).toBeVisible();
  expect((await intro.boundingBox())!.height).toBeLessThan(190);

  await intro.getByTestId("programme-discover-start").click();
  await expect(page.getByText("Ngày 1 trong 7", { exact: true })).toBeVisible();
  const sequence = current(page).getByTestId("chut-sequence");
  await expect(sequence).toBeVisible();
  await expect(sequence.getByTestId("chut-progress")).toContainText("Bài 1 trên 2");
  await expect(sequence.getByTestId("chut-sequence-reason")).toContainText("7 ngày làm quen: Ngày 1, cổ và vai.");
  await expect(sequence.getByRole("button", { name: "Đổi vùng" })).toHaveCount(0);
  // PL-18 / F-P2-09: the programme day has the same way to the pain screen as an area's sequence.
  await expect(sequence.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  await expect(sequence.getByRole("heading", { name: "SẮP TỚI" })).toBeVisible();
  await expect(sequence.locator(".mcy-chut-upcoming li")).toHaveCount(1);
  // Nothing is recorded just by opening the day.
  expect(await stored(page)).toBeNull();

  await watchBothClips(page);
  const end = current(page).getByTestId("chut-end");
  await expect(end.getByTestId("chut-summary")).toContainText(/Đã xem 2\/2 bài/);
  const block = end.getByTestId("programme-end");
  await expect(block.getByRole("heading", { name: "Đã ghi ngày 1." })).toBeVisible();
  // Until the learner has answered (or skipped) the reflection, only the record and the honesty note show: no next day, no invite.
  await expect(block.getByTestId("programme-next-day")).toHaveCount(0);
  await expect(end.getByTestId("programme-invite")).toHaveCount(0);
  await expect(block).toContainText("“Đã tập” được ghi trên máy này khi trình phát báo đã xem xong cả hai bài; nếu trình phát không báo được, ứng dụng dựa vào nút “Bài tiếp” hay “Xong chuỗi” bạn bấm. Không phải bạn đã khá hơn.");
  // The reflection question is Chút's own, unchanged.
  await expect(end.getByRole("heading", { name: "Thấy thế nào sau buổi này? Bạn ghi lại hay bỏ qua đều được." })).toBeVisible();
  await expect(end.locator(".mcy-chut-choice")).toHaveText(["Dễ chịu hơn", "Như cũ", "Khó chịu hơn", "Chưa rõ", /^Bỏ qua/]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), KEY)).toEqual({ v: 1, startedDay: day(0), done: { 1: day(0) } });

  // After "Bỏ qua" the next day and the one-time invite appear.
  await end.getByRole("button", { name: /^Bỏ qua/ }).click();
  await expect(block).toContainText("Ngày tiếp theo khi bạn muốn: Ngày 2 · Lưng");
  // The one-time invite after day 1, with the existing share path; it carries no progress.
  const invite = end.getByTestId("programme-invite");
  await expect(invite.getByRole("heading", { name: "Rủ một người bạn cùng bắt đầu 7 ngày?" })).toBeVisible();
  await invite.getByTestId("programme-invite-send").click();
  await expect(invite.getByTestId("invite-toast")).toHaveText("Đã chép link rủ bạn.");
  const [copied] = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);
  const [message, link] = copied.split("\n");
  expect(message).toMatch(/^Tập cùng mình \d+(,5)? phút cổ và vai không\? Không cần cài app\.$/);
  expect(link).toMatch(/^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/co-vai\?k=s4&m=[a-z0-9]{8}$/);
  expect(link).not.toMatch(/program|ngay|day|progress/i);
  await invite.getByRole("button", { name: "Để sau" }).click();
  await expect(end.getByTestId("programme-invite")).toHaveCount(0);

  // The way home.
  await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
  const card = current(page).getByTestId("programme-home-card");
  await expect(card.getByRole("heading", { name: "Ngày 2 trong 7 · Lưng" })).toBeVisible();
  await expect(card).toContainText("Đã tập 1 trong 7 ngày.");
  // The card sits below the Chút card and does not replace it.
  const chutBox = (await current(page).getByTestId("chut-card").boundingBox())!;
  const cardBox = (await card.boundingBox())!;
  expect(cardBox.y).toBeGreaterThan(chutBox.y + chutBox.height - 1);
  await expect(current(page).getByTestId("chut-card").getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();

  // The programme page: seven rows, status in words, name before status in the accessible name.
  await card.getByRole("button", { name: "Xem cả chương trình" }).click();
  const page7 = current(page).getByTestId("programme");
  await expect(page7.getByRole("heading", { name: "7 ngày làm quen" })).toBeVisible();
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).nth(0)).toHaveAccessibleName(/^Ngày 1 · Cổ và vai 2 bài · khoảng \d+(,5)? phút Đã tập$/);
  await expect(rows(page).nth(1)).toHaveAccessibleName(/^Ngày 2 · Lưng 2 bài · khoảng \d+(,5)? phút Tiếp theo$/);
  await expect(rows(page).nth(2)).toHaveAccessibleName(/^Ngày 3 · Hông và chân .* Chưa tập$/);
  await expect(rows(page).nth(6)).toHaveAccessibleName(/^Ngày 7 · Toàn thân, nhẹ nhàng khép lại .* Chưa tập$/);
  for (let index = 0; index < 7; index += 1) expect((await rows(page).nth(index).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page7.getByTestId("programme-health")).toHaveText("Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.");
  await expect(page7.getByTestId("programme-local-note")).toContainText("Ghi trên máy này.");
  await expect(page7.getByTestId("programme-local-note")).not.toContainText("chưa đồng bộ");
  await expect(page7.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  expect(await page7.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("stopping after one clip is not a done day and records nothing", async ({ page }) => {
  await seed(page, progress([1]));
  await enterAsGuest(page);
  await current(page).getByTestId("programme-home-start").click();
  await expect(page.getByText("Ngày 2 trong 7", { exact: true })).toBeVisible();
  const screen = current(page);
  await screen.getByRole("button", { name: /^Phát bài học/ }).click();
  await playToEnd(page);
  await screen.getByTestId("chut-countdown").getByRole("button", { name: "Dừng lại" }).click();
  await screen.getByRole("button", { name: "Dừng chuỗi" }).click();
  const end = current(page).getByTestId("chut-end");
  await expect(end).toBeVisible();
  await expect(end.getByTestId("chut-summary")).toContainText(/Đã xem 1\/2 bài/);
  await expect(end.getByTestId("programme-end")).toHaveCount(0);
  await expect(end).not.toContainText("Đã ghi ngày");
  expect(JSON.parse((await stored(page))!).done).toEqual({ 1: expect.any(String) });
  await end.getByRole("button", { name: "Xong, về Hôm nay" }).click();
  // Day 2 is still the next day; nothing was lost or penalised.
  await expect(current(page).getByTestId("programme-home-card").getByRole("heading", { name: "Ngày 2 trong 7 · Lưng" })).toBeVisible();
});

test("a stop before the first clip ends goes back to Hôm nay and records nothing", async ({ page }) => {
  await enterAsGuest(page);
  await nav(page, "Khám phá").click();
  await current(page).getByTestId("programme-discover-start").click();
  await current(page).getByRole("button", { name: "Dừng chuỗi" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  expect(await stored(page)).toBeNull();
  await expect(current(page).getByTestId("programme-home-card")).toHaveCount(0);
});

test("unreadable or hostile saved values mean not started, with no error and no card", async ({ page }) => {
  await seed(page, '{"v":1,"startedDay":"2026-12-10","done":{"__proto__":"2026-12-10","9":"x"}}');
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await enterAsGuest(page);
  await expect(current(page).getByTestId("programme-home-card")).toHaveCount(0);
  await nav(page, "Khám phá").click();
  await expect(current(page).getByTestId("programme-discover-start")).toHaveText("Bắt đầu ngày 1");
  await current(page).getByTestId("programme-discover-all").click();
  await expect(current(page).getByTestId("programme-primary")).toHaveText("Bắt đầu ngày 1");
  await expect(rows(page).nth(0)).toHaveAccessibleName(/Tiếp theo$/);
  await expect(current(page).getByTestId("programme-restart")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("days may be practised in any order: Next stays the first day not done", async ({ page }) => {
  await seed(page, progress([1, 4]));
  await enterAsGuest(page);
  const card = current(page).getByTestId("programme-home-card");
  await expect(card.getByRole("heading", { name: "Ngày 2 trong 7 · Lưng" })).toBeVisible();
  await expect(card).toContainText("Đã tập 2 trong 7 ngày.");
  await card.getByRole("button", { name: "Xem cả chương trình" }).click();
  await expect(rows(page)).toHaveCount(7);
  expect(await rows(page).evaluateAll(buttons => buttons.map(button => button.getAttribute("data-status")))).toEqual(["done", "next", "todo", "done", "todo", "todo", "todo"]);
  // Tapping day 3 (not the next one) plays day 3.
  await rows(page).nth(2).click();
  await expect(page.getByText("Ngày 3 trong 7", { exact: true })).toBeVisible();
  await expect(current(page).getByTestId("chut-sequence-reason")).toContainText("Ngày 3, hông và chân.");
});

test("after day 7 the end card shows three ways forward, the Hôm nay card is gone and nothing nags", async ({ page }) => {
  await seed(page, progress([1, 2, 3, 4, 5, 6]));
  await enterAsGuest(page);
  await expect(current(page).getByTestId("programme-home-card").getByRole("heading", { name: "Ngày 7 trong 7 · Toàn thân, nhẹ nhàng khép lại" })).toBeVisible();
  await current(page).getByTestId("programme-home-start").click();
  await watchBothClips(page);
  const end = current(page).getByTestId("chut-end");
  const finished = end.getByTestId("programme-finished");
  await expect(end.getByRole("heading", { name: "Đã ghi ngày 7." })).toBeVisible();
  // The three ways forward wait for the learner's own answer (here: skip).
  await expect(finished).toHaveCount(0);
  await end.getByRole("button", { name: /^Bỏ qua/ }).click();
  await expect(finished.getByRole("heading", { name: "Bạn đã xem hết 7 ngày làm quen." })).toBeVisible();
  await expect(finished.getByRole("button")).toHaveText(["Để Chút gợi ý theo vùng", "Xem khóa và giảng viên", "Rủ một người bạn bắt đầu"]);
  await expect(end.getByTestId("programme-invite")).toHaveCount(0);
  const wording = (await end.getByTestId("programme-end").innerText()).toLowerCase();
  expect(wording).not.toMatch(/giá|đồng|vnd|giảm|đếm ngược|chưa hoàn thành|bạn chưa|chuỗi ngày|bỏ lỡ/);
  await expect(end.getByTestId("chut-next")).toHaveCount(0);
  expect(JSON.parse((await stored(page))!).done).toEqual(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(value => [String(value), expect.any(String)])));
  // Way forward 1: Chút, which is Hôm nay, with no programme card any more.
  await finished.getByRole("button", { name: "Để Chút gợi ý theo vùng" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(current(page).getByTestId("programme-home-card")).toHaveCount(0);
  // The page remains reachable from Khám phá and shows the same card, with every day done.
  await nav(page, "Khám phá").click();
  await expect(current(page).getByTestId("programme-discover-start")).toHaveCount(0);
  await current(page).getByTestId("programme-discover-all").click();
  await expect(current(page).getByTestId("programme-finished")).toBeVisible();
  expect(await rows(page).evaluateAll(buttons => buttons.map(button => button.getAttribute("data-status")))).toEqual(Array(7).fill("done"));
  // Way forward 2 goes to Khám phá.
  await current(page).getByTestId("programme-finished").getByRole("button", { name: "Xem khóa và giảng viên" }).click();
  await expect(current(page).getByRole("heading", { name: "Bài học yoga miễn phí" })).toBeVisible();
});

test("Bắt đầu lại từ ngày 1 asks first, then forgets the progress on this device", async ({ page }) => {
  await seed(page, progress([1, 2, 3]));
  await enterAsGuest(page);
  await current(page).getByTestId("programme-home-card").getByRole("button", { name: "Xem cả chương trình" }).click();
  await current(page).getByTestId("programme-restart").click();
  const ask = current(page).getByTestId("programme-restart-confirm");
  await expect(ask).toContainText("Xóa tiến độ 7 ngày trên máy này và bắt đầu lại từ ngày 1?");
  await ask.getByRole("button", { name: "Giữ nguyên" }).click();
  await expect(ask).toHaveCount(0);
  expect(await stored(page)).not.toBeNull();
  await current(page).getByTestId("programme-restart").click();
  await current(page).getByTestId("programme-restart-confirm").getByRole("button", { name: "Bắt đầu lại" }).click();
  expect(await stored(page)).toBeNull();
  await expect(current(page).getByTestId("programme-primary")).toHaveText("Bắt đầu ngày 1");
  await expect(current(page).getByTestId("programme-restart")).toHaveCount(0);
  // A reload keeps it forgotten.
  await page.reload();
  await expect(page.getByTestId("chut-card")).toBeVisible();
  await expect(page.getByTestId("programme-home-card")).toHaveCount(0);
});

test("a day with a clip missing from the catalogue says so, plays two gentle clips and counts when both are watched", async ({ page }) => {
  // A fictional published snapshot that has only the two gentle fallback clips: day 1's own clips (06, 07) are missing.
  const lessonOf = (n: string, youtube: string) => ({ id: `video-gentle-${n}`, title: `Bài nhẹ ${n}`, youtube_id: youtube, summary: "Fictional lesson summary", duration: "0:40", orientation: "portrait", captions_verified: false, caption_languages: [], byline: null, visibility: "public" });
  const lessons = [lessonOf("01", "AAAAAAAAAAA"), lessonOf("10", "BBBBBBBBBBB")];
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
    v: 1, generated_at: "2026-12-15T00:00:00.000Z",
    display: { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [] },
    groups: [{ id: "group-gentle", title: "Nhóm thử", summary: "Fictional group summary", lesson_ids: lessons.map(item => item.id), byline: null }], lessons,
  }) }));
  await enterAsGuest(page);
  await nav(page, "Khám phá").click();
  await current(page).getByTestId("programme-discover-start").click();
  await expect(current(page).getByTestId("chut-fallback")).toHaveText("Hôm nay dùng hai bài nhẹ thay cho bài chưa mở được.");
  await watchBothClips(page);
  await expect(current(page).getByTestId("programme-end").getByRole("heading", { name: "Đã ghi ngày 1." })).toBeVisible();
  expect(JSON.parse((await stored(page))!).done).toEqual({ 1: day(0) });
});

test("with the bundled catalogue nothing is missing: no fallback note and no repeat note on day 1", async ({ page }) => {
  await enterAsGuest(page);
  await nav(page, "Khám phá").click();
  await current(page).getByTestId("programme-discover-start").click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await expect(current(page).getByTestId("chut-fallback")).toHaveCount(0);
  await expect(current(page).getByTestId("programme-repeated")).toHaveCount(0);
});

test("after “Khó chịu hơn” the programme offers no next day and no invite, only the record and the honesty note", async ({ page }) => {
  await enterAsGuest(page);
  await nav(page, "Khám phá").click();
  await current(page).getByTestId("programme-discover-start").click();
  await watchBothClips(page);
  const end = current(page).getByTestId("chut-end");
  await end.getByRole("button", { name: "Khó chịu hơn" }).click();
  // D1-3 (Owner 24/12/2026): the way to the pain screen, as after any other session.
  await expect(end.getByRole("button", { name: "Tôi đang đau hoặc khó chịu" })).toBeVisible();
  const block = end.getByTestId("programme-end");
  await expect(block.getByRole("heading", { name: "Đã ghi ngày 1." })).toBeVisible();
  await expect(block.getByTestId("programme-next-day")).toHaveCount(0);
  await expect(end.getByTestId("programme-invite")).toHaveCount(0);
  await expect(block).toContainText("“Đã tập” được ghi trên máy này khi trình phát báo đã xem xong cả hai bài;");
  expect(JSON.parse((await stored(page))!).done).toEqual({ 1: day(0) });
});
