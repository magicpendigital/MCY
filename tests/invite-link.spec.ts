import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// X2 invite links (plan 2026-11-29-x2-invite-links, Owner approved 29/11). The YouTube player is the same controllable
// fake as share-card.spec.ts; navigator.share is removed and the clipboard is captured, so this proves the copy path in
// a desktop browser. It does not prove Zalo/Messenger link previews, the system share sheet, the Android app or a real
// iPhone (iOS 15).
const fakeApi = `
window.YT = { Player: class {
  constructor(frame, options) { this.options = options; this.state = -1; this.time = 0; this.duration = 0; this.loaded = null; window.__yt = this; setTimeout(() => options.events.onReady && options.events.onReady(), 0); }
  getCurrentTime() { return this.time; } getDuration() { return this.duration; } getPlayerState() { return this.state; }
  loadVideoById(id) { this.loaded = id; this.state = -1; this.time = 0; }
} };
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const sheet = (page: Page) => page.getByTestId("share-sheet");
const LINK = /^https:\/\/motchutyoga\.magicpendigital\.com\/tap\/co-vai\?k=(s1|s4)&m=[a-z0-9]{8}$/;

// No published snapshot in these tests: answer at once instead of waiting on the fixture host's DNS failure (see chut-slice1).
test.beforeEach(async ({ page }) => {
  await page.route("**/content-published/manifest.json", route => route.fulfill({ status: 404, body: "" }));
});

async function prepare(page: Page) {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: fakeApi }));
  await page.addInitScript(() => {
    const store = window as unknown as { __copied: string[] };
    store.__copied = [];
    try { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); } catch { /* not present */ }
    try { Object.defineProperty(Navigator.prototype, "canShare", { value: undefined, configurable: true }); } catch { /* not present */ }
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { store.__copied.push(text); } } });
  });
}
const copied = (page: Page) => page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);

/** Plays every clip to its end. CL1 (Owner 3/12): the invite follows a session watched to the end; a session stopped
 * early shows screen 7 without it. */
async function playWholeSequence(page: Page) {
  const screen = current(page);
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

test("the /tap page opens its own sequence for a guest, with the greeting; Back goes to Hôm nay", async ({ page }) => {
  await prepare(page);
  await page.goto("/tap/co-vai.html?k=s4&m=ab12cd34");
  await page.waitForURL(url => url.pathname === "/" && !url.search.includes("chuoi"));
  const screen = current(page);
  await expect(screen.getByTestId("chut-sequence")).toBeVisible();
  await expect(page.getByText(/^Cổ và vai · chuỗi \d+ bài$/)).toBeVisible();
  await expect(screen.getByTestId("chut-invited")).toHaveText("Bạn được rủ tập một chút. Không cần tài khoản.");
  // The invite parameters leave the address bar at once.
  expect(new URL(page.url()).search).toBe("");
  await expect(screen.getByRole("button", { name: /^Phát bài học/ })).toBeVisible();
  await page.screenshot({ path: "test-results/invite-link-opened.png" });

  await page.getByRole("button", { name: "Quay lại" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toHaveCount(0);
});

test("the /tap page drops counting parameters of the wrong shape", async ({ page }) => {
  await prepare(page);
  const target = page.waitForRequest(request => request.isNavigationRequest() && new URL(request.url()).pathname === "/");
  await page.goto("/tap/lung.html?k=s4&m=<script>&name=An");
  const url = new URL((await target).url());
  expect(url.search).toBe("?chuoi=lung");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
});

test("X2b: opening an invite link counts once, anonymously, and never waits for the count", async ({ page }) => {
  await prepare(page);
  const opens: { body: unknown; headers: Record<string, string> }[] = [];
  let answer: "ok" | "fail" = "fail";
  await page.route("https://mcy-playwright.invalid/functions/v1/invite-open", route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" } });
    opens.push({ body: request.postDataJSON(), headers: request.headers() });
    return answer === "ok" ? route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } }) : route.abort("internetdisconnected");
  });
  // The count fails: the sequence still opens.
  await page.goto("/tap/co-vai.html?k=s4&m=ab12cd34");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await expect.poll(() => opens.length).toBe(1);
  expect(opens[0].body).toEqual({ topic: "co-vai", kind: "s4", code: "ab12cd34" });
  expect(opens[0].headers.authorization).toBeUndefined();
  expect(opens[0].headers.apikey).toBeUndefined();
  // The same code on this device is never counted twice; a new code is.
  answer = "ok";
  await page.goto("/tap/co-vai.html?k=s4&m=ab12cd34");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await page.goto("/tap/lung.html?k=s1&m=zz99yy88");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await expect.poll(() => opens.length).toBe(2);
  expect(opens[1].body).toEqual({ topic: "lung", kind: "s1", code: "zz99yy88" });
  // A topic-only link (no kind or code) sends nothing.
  await page.goto("/?chuoi=hong-chan");
  await expect(current(page).getByTestId("chut-invited")).toBeVisible();
  await page.waitForTimeout(300);
  expect(opens).toHaveLength(2);
});

test("an unknown topic opens the usual welcome, a reload after an invite opens Hôm nay without the greeting", async ({ page }) => {
  await prepare(page);
  await page.goto("/?chuoi=abc");
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toBeVisible();
  await expect(page.getByTestId("chut-sequence")).toHaveCount(0);

  await page.goto("/?chuoi=hong-chan");
  await expect(current(page).getByTestId("chut-invited")).toBeVisible();
  await page.reload();
  await expect(current(page).getByTestId("chut-sequence")).toHaveCount(0);
  await expect(page.getByTestId("chut-invited")).toHaveCount(0);
});

test("S4: Rủ bạn tập cùng copies the approved invite and a topic-only link when there is no share sheet", async ({ page }) => {
  await prepare(page);
  await page.goto("/?chuoi=co-vai");
  const screen = current(page);
  await expect(screen.getByTestId("chut-sequence")).toBeVisible();
  // On the sequence screen too.
  await screen.getByTestId("chut-invite-friend").click();
  await expect(screen.getByTestId("invite-toast")).toHaveText("Đã chép link rủ bạn.");
  const [first] = await copied(page);
  const [message, link] = first.split("\n");
  expect(message).toMatch(/^Tập cùng mình \d+(,5)? phút cổ và vai không\? Không cần cài app\.$/);
  expect(link).toMatch(LINK);
  expect(link).toContain("k=s4");

  // At the end, only after a good or unchanged answer.
  await playWholeSequence(page);
  await expect(current(page).getByTestId("chut-invite-friend")).toHaveCount(0);
  await current(page).getByRole("button", { name: /^Khó chịu hơn/ }).click();
  await expect(current(page).getByTestId("chut-invite-friend")).toHaveCount(0);
});

test("S4: the end screen offers the invite after a good answer; each link gets a fresh code", async ({ page }) => {
  await prepare(page);
  await page.goto("/?chuoi=co-vai");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await playWholeSequence(page);
  await current(page).getByRole("button", { name: /^Dễ chịu hơn/ }).click();
  const invite = current(page).getByTestId("chut-invite-friend");
  await expect(invite).toHaveText("Rủ bạn tập cùng");
  await invite.click();
  await expect(current(page).getByTestId("invite-toast")).toHaveText("Đã chép link rủ bạn.");
  await invite.click();
  const texts = await copied(page);
  expect(texts).toHaveLength(2);
  const links = texts.map(text => text.split("\n")[1]);
  links.forEach(link => expect(link).toMatch(LINK));
  expect(links[0]).not.toBe(links[1]);
  await page.screenshot({ path: "test-results/invite-link-end.png" });
});

test("S1 sheet: Kèm link rủ bạn tập is on by default, hides with the topic, and its link joins the caption", async ({ page }) => {
  await prepare(page);
  await page.goto("/?chuoi=co-vai");
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
  await playWholeSequence(page);
  await current(page).getByRole("button", { name: /^Dễ chịu hơn/ }).click();
  await current(page).getByTestId("chut-share").click();
  await expect(sheet(page)).toBeVisible();

  const toggle = sheet(page).getByRole("switch", { name: "Kèm link rủ bạn tập" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(sheet(page).getByTestId("share-invite-link")).toHaveText(LINK);
  await expect(sheet(page).getByTestId("share-invite-link")).toContainText("k=s1");
  await page.screenshot({ path: "test-results/invite-link-sheet.png" });

  // The link names the topic, so hiding the topic hides the link switch too.
  await sheet(page).getByRole("switch", { name: "Hiện chủ đề" }).click();
  await expect(sheet(page).getByTestId("share-invite")).toHaveCount(0);
  await sheet(page).getByRole("switch", { name: "Hiện chủ đề" }).click();
  await expect(sheet(page).getByTestId("share-invite")).toBeVisible();

  // "Tải ảnh" copies the caption; with the switch on, the link is on its own line.
  const caption = await sheet(page).getByLabel("Chữ đi kèm").inputValue();
  let download = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Tải ảnh" }).click();
  await download;
  await expect.poll(async () => (await copied(page)).length).toBe(1);
  const [withLink] = await copied(page);
  const lines = withLink.split("\n");
  expect(lines[0]).toBe(caption.trim());
  expect(lines[1]).toMatch(LINK);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(sheet(page).getByTestId("share-invite-link")).toHaveCount(0);
  download = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Tải ảnh" }).click();
  await download;
  await expect.poll(async () => (await copied(page)).length).toBe(2);
  expect((await copied(page))[1]).toBe(caption.trim());
});
