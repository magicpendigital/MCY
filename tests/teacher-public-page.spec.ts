import { expect, test, type Page, type Route } from "@playwright/test";

// Wave B3: the teacher card on a course and the teacher page. A fictional snapshot on the isolated .invalid backend; UI evidence only.
test.use({ viewport: { width: 390, height: 844 } });

const ref = "t-abcdefabcdef";
const teacher = (patch: Record<string, unknown> = {}) => ({ ref, name: "Giảng viên Thử", tagline: "Tập chậm, thở đều, nghe cơ thể.", story: "Câu chuyện hư cấu của giảng viên thử.",
  style: "Nhẹ nhàng, có hướng dẫn thở.", suited_for: "Người mới bắt đầu và người ngồi nhiều.", cautions: "Dừng khi thấy đau.", years_teaching: 6, languages: ["vi"],
  expertise: ["gentle", "breath"], intro_video_id: "BBBBBBBBBBB", verified: true, verified_month: "2026-11", ...patch });
const lesson = (id: string, title: string, byline: string | null, extra: Record<string, unknown> = {}) => ({ id, title, youtube_id: "AAAAAAAAAAA", summary: "Fictional lesson summary",
  duration: "0:43", orientation: "portrait", captions_verified: false, caption_languages: [], byline, ...extra });
const manifest = (show = true, teachers: unknown[] = [teacher()]) => ({
  v: 1, generated_at: "2026-11-30T00:00:00.000Z",
  display: { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: show, ai_image_label: true }, editors_choice: ["video-demo-a"] },
  groups: [{ id: "group-demo", title: "Nhóm của giảng viên thử", summary: "Fictional group summary", lesson_ids: ["video-demo-a"], byline: show ? "Giảng viên Thử" : null, ...(show ? { teacher_ref: ref } : {}) }],
  lessons: [lesson("video-demo-a", "Bài của giảng viên thử", show ? "Giảng viên Thử" : null, show ? { teacher_ref: ref } : {})],
  ...(show ? { teachers } : {}),
});
const serve = (page: Page, body: unknown) => page.route("**/content-published/manifest.json", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }));
async function openLesson(page: Page) {
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Tìm bài phù hợp" }).click();
  await page.getByTestId("editors-choice").getByRole("button", { name: /Bài của giảng viên thử/ }).click();
  await expect(page.locator(".mcy-course-featured-copy h2")).toHaveText("Bài của giảng viên thử");
}

test("the teacher card opens the teacher page, and the badge explains what MCY checked", async ({ page }) => {
  await serve(page, manifest());
  await openLesson(page);
  const card = page.getByTestId("teacher-card");
  await expect(card.getByTestId("lesson-byline")).toHaveText("Giảng viên Thử");
  await expect(card).toContainText("Yoga nhẹ · 6 năm dạy");
  await expect(card.getByRole("img", { name: "Hồ sơ đã được MCY kiểm tra" })).toBeVisible();
  await card.click();
  const p = page.getByTestId("teacher-page");
  await expect(p.getByTestId("teacher-name")).toHaveText("Giảng viên Thử");
  await expect(p).toContainText("6 năm dạy · Tiếng Việt");
  await expect(p).toContainText("Tập chậm, thở đều, nghe cơ thể.");
  await expect(p.getByTestId("teacher-suited")).toContainText("Người mới bắt đầu");
  await expect(p.locator("iframe")).toHaveCount(0);                                            // the video loads only after a tap
  await p.getByTestId("teacher-badge").click();
  const sheet = page.getByTestId("teacher-badge-sheet");
  await expect(sheet).toContainText("MCY đã xem chứng chỉ yoga giảng viên gửi");
  await expect(sheet).toContainText("Kiểm lần gần nhất: 11/2026");
  await sheet.getByRole("button", { name: "Đã hiểu" }).click();
  await expect(sheet).toBeHidden();
  await p.getByTestId("teacher-course").click();
  await expect(page.locator(".mcy-course-featured-copy h2").last()).toHaveText("Bài của giảng viên thử");
  for (const secret of ["@", "facebook", "instagram"]) expect(await page.locator("body").innerText()).not.toContain(secret);
});

test("an unverified teacher has a card and a page but no badge", async ({ page }) => {
  await serve(page, manifest(true, [teacher({ verified: false, verified_month: null })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card")).toBeVisible();
  await expect(page.getByTestId("teacher-card").getByRole("img", { name: "Hồ sơ đã được MCY kiểm tra" })).toHaveCount(0);
  await page.getByTestId("teacher-card").click();
  await expect(page.getByTestId("teacher-badge")).toHaveCount(0);
});

test("with teacher names off there is no card and no name", async ({ page }) => {
  await serve(page, manifest(false));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card")).toHaveCount(0);
  await expect(page.getByTestId("lesson-byline")).toHaveCount(0);
});

test("a page that fails a check leaves only the plain name", async ({ page }) => {
  await serve(page, manifest(true, [teacher({ tagline: "" })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card")).toHaveCount(0);
  await expect(page.getByTestId("lesson-byline")).toHaveText("Giảng viên Thử");
});

// Wave B4: the Owner-approved portrait comes from the public bucket under its random name; a missing file falls back to the initial.
const pic = "c".repeat(32) + ".jpg";
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
test("an approved portrait shows on the card and the page; a missing file shows the initial", async ({ page }) => {
  const asked: string[] = [];
  await page.route(`**/storage/v1/object/public/teacher-public/${pic}`, route => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: "image/png", body: pixel }); });
  await serve(page, manifest(true, [teacher({ portrait: pic })]));
  await openLesson(page);
  const card = page.getByTestId("teacher-card");
  await expect(card.getByTestId("teacher-portrait").locator("img")).toBeVisible();
  await card.click();
  await expect(page.getByTestId("teacher-page").getByTestId("teacher-portrait").locator("img")).toBeVisible();
  expect(asked.length).toBeGreaterThan(0);
  for (const url of asked) expect(url).not.toContain(ref);
});

test("a portrait that fails to load shows the initial", async ({ page }) => {
  await page.route("**/storage/v1/object/public/teacher-public/**", route => route.fulfill({ status: 404, body: "" }));
  await serve(page, manifest(true, [teacher({ portrait: pic })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card").locator(".mcy-teacher-avatar")).toHaveText("G");
  await expect(page.getByTestId("teacher-card").locator(".mcy-teacher-avatar img")).toHaveCount(0);
});

test("a portrait name that is not a random file name is ignored and the initial shows", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", r => { if (r.url().includes("teacher-public")) asked.push(r.url()); });
  await serve(page, manifest(true, [teacher({ portrait: "../secret.jpg" })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card").locator(".mcy-teacher-avatar")).toHaveText("G");
  await expect(page.getByTestId("teacher-card").locator(".mcy-teacher-avatar img")).toHaveCount(0);
  expect(asked).toEqual([]);
});
