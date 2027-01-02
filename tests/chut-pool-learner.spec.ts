import { expect, test, type Page, type Route } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

// CL4 (board "Kho bài cho Chút", Owner approved 14/12/2026): the learner side of the pool against a fictional public snapshot.
// UI evidence only: not real YouTube playback, not the real Edge function, not an iPhone (iOS 15) or a WebView.
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const ids = ["AAAAAAAAAAA", "BBBBBBBBBBB", "CCCCCCCCCCC", "DDDDDDDDDDD"];
const lesson = (n: number, patch: Record<string, unknown> = {}) => ({
  id: `video-pool-${n}`, title: `Bài kho số ${n}`, youtube_id: ids[n - 1], summary: "Fictional lesson summary", duration: `0:${40 + n}`, orientation: "portrait",
  captions_verified: false, caption_languages: [], byline: null, visibility: "public", areas: ["back"],
  labels: { pace: n === 3 ? "steady" : "slow", floorContact: false, guidance: "less" }, ...patch,
});
const manifest = (lessons: unknown[]) => ({
  v: 1, generated_at: "2026-12-14T00:00:00.000Z",
  display: { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [] },
  groups: [{ id: "group-pool", title: "Nhóm kho thử", summary: "Fictional group summary", lesson_ids: (lessons as { id: string }[]).map(l => l.id), byline: null }],
  lessons,
});
const serve = (page: Page, body: unknown | null) => page.route("**/content-published/manifest.json", (route: Route) => body === null
  ? route.fulfill({ status: 404, contentType: "application/json", body: "{}" }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }));

async function openBack(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
  await current(page).getByTestId("chut-card").getByRole("button", { name: /^Lưng(?! · bản ngắn)/ }).click();
  await expect(current(page).getByTestId("chut-sequence")).toBeVisible();
}

test("an area with enough labelled lessons plays a sequence from the pool and explains why", async ({ page }) => {
  await serve(page, manifest([lesson(1), lesson(2), lesson(3), lesson(4)]));
  await openBack(page);
  const screen = current(page).getByTestId("chut-sequence");
  await expect(screen.getByTestId("chut-sequence-reason")).toContainText("Chút chọn các bài hợp vùng bạn vừa chọn, bài nhẹ nhàng đứng trước.");
  await expect(screen.getByTestId("chut-sequence-reason")).toContainText("Gợi ý theo quy tắc.");
  await expect(screen.getByTestId("chut-fallback")).toHaveCount(0);
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 1 trên 4");
  await expect(screen.locator(".mcy-chut-upcoming li")).toHaveCount(3);
  // slow lessons first: the one lesson with a steady pace is last
  await expect(screen.locator(".mcy-chut-upcoming li").last()).toContainText("Bài kho số 3");
  await screen.getByTestId("chut-pool-why-link").click();
  const why = page.getByTestId("chut-pool-why");
  await expect(why).toContainText("Vùng bạn chọn hôm nay: Lưng.");
  await expect(why).toContainText("bài giảng viên đã khai vùng và nhịp, Owner đã xem lại.");
  await expect(why).toContainText("Không dùng AI ở bước này.");
  await why.getByRole("button", { name: "Đã hiểu" }).click();
  await expect(why).toHaveCount(0);
});

test("with fewer than three labelled lessons the area keeps its fixed list and says nothing about a pool", async ({ page }) => {
  await serve(page, manifest([lesson(1), lesson(2), lesson(3, { labels: undefined }), lesson(4, { labels: { pace: "slow", guidance: "less" } })]));
  await openBack(page);
  const screen = current(page).getByTestId("chut-sequence");
  await expect(screen.getByTestId("chut-pool-why-link")).toHaveCount(0);
  // This fictional snapshot has none of the fixed list's lessons either, so nothing can play: the screen says so and does not
  // promise "a few gentle clips" (plan 2/1/2027, P2). The point here is that two labelled lessons never form a pool.
  await expect(screen.getByTestId("chut-empty")).toBeVisible();
  await expect(screen.getByTestId("chut-fallback")).toHaveCount(0);
  await expect(screen.getByText("Chút chọn các bài hợp vùng bạn vừa chọn")).toHaveCount(0);
});

test("a catalogue without labels (pool switched off) is exactly today's fixed sequence", async ({ page }) => {
  await serve(page, null);
  await openBack(page);
  const screen = current(page).getByTestId("chut-sequence");
  await expect(screen.getByTestId("chut-progress")).toContainText("Bài 1 trên 4");
  await expect(screen.getByTestId("chut-pool-why-link")).toHaveCount(0);
  await expect(screen.getByTestId("chut-sequence-reason")).toContainText("Vì bạn chọn lưng.");
});
