import { expect, test, type Page } from "@playwright/test";

// K0 HV-07: the welcome shows on the first open only; a second visit in the same test opens Hôm nay directly.
async function startAsGuest(page: Page) {
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
}

test.use({ viewport: { width: 390, height: 844 } });

async function openDiscover(page: Page) {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Xem bài học" }).click();
  await expect(page.getByTestId("lesson-finder")).toBeVisible();
}
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });

test("the finder lists matching lessons by area and length and opens the chosen lesson", async ({ page }) => {
  await openDiscover(page);
  const finder = page.getByTestId("lesson-finder");
  await expect(finder.locator(".mcy-finder-row")).toHaveCount(0);
  await finder.getByRole("button", { name: "Cổ và vai", exact: true }).click();
  await expect(finder.getByRole("button", { name: "Cổ và vai", exact: true })).toHaveAttribute("aria-pressed", "true");
  const rows = finder.locator(".mcy-finder-row");
  expect(await rows.count()).toBeGreaterThanOrEqual(3);
  await expect(finder.locator(".mcy-finder-count")).toContainText("bài phù hợp");
  await finder.getByRole("button", { name: "Dưới 30 giây", exact: true }).click();
  const short = await finder.locator(".mcy-finder-time").allInnerTexts();
  expect(short.length).toBeGreaterThan(0);
  for (const text of short) expect(Number.parseInt(text, 10)).toBeLessThan(30);
  await finder.getByRole("button", { name: "Cổ và vai", exact: true }).click(); // toggles the area off
  await finder.getByRole("button", { name: "Cổ và vai", exact: true }).click();
  await rows.filter({ hasText: "06 · Chuyển động cổ và lưng trên" }).click();
  await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  await expect(page.locator(".mcy-course-featured-copy h2")).toHaveText("06 · Chuyển động cổ và lưng trên");
  // Position is counted inside this group, and the tags repeat the finder's title-based labels and the clip length.
  await expect(page.locator(".mcy-course-featured-copy .mcy-course-lesson-number")).toHaveText("BÀI 4 / 14 · 0:17");
  const tags = page.locator(".mcy-course-lesson-tags li");
  await expect(tags).toHaveText(["Cổ và vai", "Lưng", "Dưới 30 giây"]);
  // The video leads the page (board AI13): the privacy note is no longer in the lesson card; it sits behind the title's "i".
  await expect(page.locator(".mcy-course-featured .mcy-course-source-note")).toHaveCount(0);
  await expect(page.locator('[data-flow-current="true"]').getByRole("button", { name: "Về bài học, nguồn video và quyền riêng tư" })).toBeVisible();
});

test("Today keeps Chút as the one main path (no shortest-lessons list) and a guest's empty Journey invites a first record", async ({ page }) => {
  await openDiscover(page);
  await nav(page, "Hôm nay").click();
  // X0 (Owner Q4, 29/11): the "3 bài ngắn nhất" block left Today; the Discover finder keeps lesson lengths.
  const today = page.getByTestId("flow-current");
  await expect(today.getByTestId("chut-card")).toBeVisible();
  await expect(today.getByTestId("home-quick-picks")).toHaveCount(0);
  await nav(page, "Hành trình").click();
  await expect(page.locator(".mcy-journey-empty")).toBeVisible();
  await expect(page.getByRole("button", { name: /Ghi nhận cơ thể hôm nay/ })).toBeVisible();
  await expect(page.locator(".mcy-timeline-carousel")).toHaveCount(0);
  await page.getByRole("button", { name: /Ghi nhận cơ thể hôm nay/ }).click();
  await expect(page.locator("[data-flow-active='true'] .mcy-step-count").last()).toBeVisible();
});

test("welcome shows the Owner-approved benefit lines (2026-10-23)", async ({ page }) => {
  await page.goto("/?mode=web");
  const benefits = page.locator(".mcy-welcome-benefits > div");
  await expect(benefits).toHaveText(["Khám phá cơ thể qua từng chuyển động", "Lắng nghe cơ thể, thấu hiểu chính mình", "Chọn lộ trình riêng, tập theo nhịp của bạn"]);
});

test("a guest goes from the body map straight to the finder, with a shortcut the learner can take or ignore", async ({ page }) => {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await expect(page.locator(".mcy-step-count")).not.toContainText("Bước");
  await expect(page.locator(".mcy-checkin-progress")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tiếp: năng lượng và thời gian" })).toHaveCount(0);
  const footer = page.locator('[data-testid="flow-fixed-footer"]');
  // X0: the footer has one main and one secondary button; the account offer comes only after a save, skipping is a body link.
  await expect(footer.getByRole("button")).toHaveText(["Xem bài học", "Chỉ ghi lại"]);
  await expect(footer.getByRole("button", { name: "Lưu bằng tài khoản" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bỏ qua ghi nhận cơ thể", exact: true })).toBeVisible();
  // Nothing chosen yet: nothing to record on its own.
  await expect(footer.getByRole("button", { name: "Chỉ ghi lại", exact: true })).toBeDisabled();

  await page.getByRole("button", { name: "Cổ: Chạm để ghi" }).click();
  await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  await expect(footer.getByRole("button", { name: "Chỉ ghi lại", exact: true })).toBeEnabled();
  await footer.getByRole("button", { name: "Xem bài học" }).click();

  const finder = page.getByTestId("lesson-finder");
  await expect(finder).toBeVisible();
  const suggestion = page.getByTestId("finder-checkin-suggestion");
  await expect(suggestion).toContainText("Xem bài: Cổ và vai");
  await expect(finder.locator(".mcy-finder-row")).toHaveCount(0); // never pre-filtered
  await suggestion.getByRole("button", { name: "Xem bài: Cổ và vai" }).click();
  await expect(finder.getByRole("button", { name: "Cổ và vai", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await finder.locator(".mcy-finder-row").count()).toBeGreaterThan(0);
  await expect(suggestion).toHaveCount(0);
});

test("a guest can skip the body check-in and land on the finder, or save a note without choosing a lesson", async ({ page }) => {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Bỏ qua ghi nhận cơ thể", exact: true }).click();
  await expect(page.getByTestId("lesson-finder")).toBeVisible();
  await expect(page.getByTestId("finder-checkin-suggestion")).toHaveCount(0);

  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await page.getByRole("button", { name: "Chỉ ghi lại", exact: true }).click();
  // Saved first, then the account invitation (the first one may come with the first save).
  const invite = page.getByTestId("checkin-invite");
  await expect(invite).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Đã lưu trên máy này. Tạo tài khoản để các lần check-in sau được lưu cả trong tài khoản?");
  await expect(page.getByRole("dialog")).not.toContainText("khi đổi điện thoại");
  await expect(invite).toContainText("Xác minh bằng mã gửi qua email. Bạn xóa được tài khoản trong Cá nhân.");
  await invite.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
});

test("the invitation after a guest save opens account creation and returns to Journey", async ({ page }) => {
  await page.goto("/?mode=web");
  await startAsGuest(page);
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  await page.getByRole("button", { name: "Chỉ ghi lại", exact: true }).click();
  await page.getByTestId("checkin-invite").getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tạo tài khoản nhanh bằng email" })).toBeVisible();
  // The entry was saved before the invitation, so leaving account creation loses nothing.
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("mcy.guest.journal.v1") ?? "{\"entries\":[]}") as { entries: unknown[] }).entries.length)).toBe(1);
});

test("choosing another lesson, or Next, brings its poster back into view and playback state stays beside the player", async ({ page }) => {
  await openDiscover(page);
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  const detail = page.locator('[data-testid="flow-current"]').last();
  await expect(detail.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  // Previous/Next sit under the player, not under the lesson copy.
  const placement = await detail.locator(".mcy-course-featured").evaluate(card => ({ video: card.querySelector(".mcy-course-video")!.getBoundingClientRect().bottom, nav: card.querySelector(".mcy-course-lesson-navigation")!.getBoundingClientRect().top, copy: card.querySelector(".mcy-course-featured-copy")!.getBoundingClientRect().top }));
  expect(placement.nav).toBeGreaterThanOrEqual(placement.video - 1);
  expect(placement.nav).toBeLessThan(placement.copy);

  // Play: the loading status appears right under the player, in the same view.
  await detail.locator(".mcy-course-play").click();
  const status = detail.getByTestId("course-player-status");
  await expect(status).toBeVisible();
  const state = await detail.locator(".mcy-course-featured").evaluate(card => ({ video: card.querySelector(".mcy-course-video")!.getBoundingClientRect().bottom, status: card.querySelector("[data-testid=course-player-status]")!.getBoundingClientRect().top }));
  expect(state.status - state.video).toBeLessThan(40);

  // A lesson far down the list: after choosing it the new poster is on screen again. (PL-05: the fallback list has 14 clips, so the 10th row is lesson 12.)
  const row = detail.locator(".mcy-course-lesson").nth(9);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(detail.locator(".mcy-course-featured-copy h2")).toContainText("12 ·");
  await expect(detail.locator(".mcy-course-play")).toBeInViewport({ ratio: 0.6 });
  await expect.poll(async () => (await detail.locator(".mcy-course-video").boundingBox())!.y, { timeout: 5_000 }).toBeGreaterThan(0);

  // Next works from where the player is and keeps the new poster and the buttons in view together.
  await detail.getByTestId("course-lesson-navigation").getByRole("button", { name: /Video tiếp theo|Next video/ }).click();
  await expect(detail.locator(".mcy-course-featured-copy h2")).toContainText("13 ·");
  await expect(detail.locator(".mcy-course-play")).toBeInViewport({ ratio: 0.6 });
  await expect(detail.getByTestId("course-lesson-navigation")).toBeInViewport();
});

test("a guest's saved lessons stay on this device (board R2c): open and unsave are separate buttons", async ({ page }) => {
  await openDiscover(page);
  await expect(page.getByTestId("my-lessons")).toHaveCount(0);
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  const detail = page.locator('[data-testid="flow-current"]').last();
  await detail.getByRole("button", { name: "Lưu bài này" }).click();
  await expect(detail.getByRole("button", { name: "Đã lưu trên máy này" })).toHaveAttribute("aria-pressed", "true");
  // Pressing Play counts as "opened", never as "watched".
  await detail.locator(".mcy-course-play").click();
  const firstRow = detail.locator(".mcy-course-lesson").first();
  await expect(firstRow).toContainText("đã lưu");
  await expect(firstRow).toContainText("đã mở");
  const stored = await page.evaluate(() => window.localStorage.getItem("mcy.lessonMemory.v1"));
  expect(JSON.parse(stored!)).toMatchObject({ saved: [{ courseId: "gentle", lessonId: "01" }], opened: [{ courseId: "gentle", lessonId: "01" }], last: { courseId: "gentle", lessonId: "01" } });

  await page.getByRole("button", { name: "Quay lại" }).click();
  const mine = page.getByTestId("my-lessons");
  await expect(mine.getByRole("heading", { name: "Bài đã lưu trên máy này" })).toBeVisible();
  await expect(mine.getByRole("button", { name: "Tạo tài khoản để giữ khi đổi máy" })).toBeVisible();
  await expect(mine.getByTestId("saved-row")).toHaveCount(1);
  await expect(mine.getByTestId("saved-row")).toContainText("đã lưu hôm nay");
  await expect(mine).toContainText("MCY không biết bạn có xem hết hay không");
  await mine.getByRole("button", { name: /^01 · Thư giãn nhẹ/ }).click();
  await expect(page.locator(".mcy-course-featured-copy h2")).toHaveText("01 · Thư giãn nhẹ");
  await page.getByRole("button", { name: "Quay lại" }).click();
  await page.getByTestId("my-lessons").getByRole("button", { name: "Bỏ lưu 01 · Thư giãn nhẹ" }).click();
  await expect(page.getByTestId("my-lessons")).toHaveCount(0);
  expect(JSON.parse((await page.evaluate(() => window.localStorage.getItem("mcy.lessonMemory.v1")))!)).toMatchObject({ saved: [], opened: [{ courseId: "gentle", lessonId: "01" }] });
});
