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
  await expect(card.getByRole("img", { name: "Đã xem chứng chỉ" })).toBeVisible();
  await card.click();
  const p = page.getByTestId("teacher-page");
  await expect(p.getByTestId("teacher-name")).toHaveText("Giảng viên Thử");
  await expect(p).toContainText("6 năm dạy · Tiếng Việt");
  await expect(p).toContainText("Tập chậm, thở đều, nghe cơ thể.");
  await expect(p.getByTestId("teacher-suited")).toContainText("Người mới bắt đầu");
  await expect(p.locator("iframe")).toHaveCount(0);                                            // the video loads only after a tap
  await p.getByTestId("teacher-badge").click();
  const sheet = page.getByTestId("teacher-badge-sheet");
  await expect(sheet).toContainText("Chúng tôi đã xem chứng chỉ yoga giảng viên gửi");
  await expect(sheet).toContainText("Duyệt lần gần nhất: 11/2026");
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
  await expect(page.getByTestId("teacher-card").getByRole("img", { name: "Đã xem chứng chỉ" })).toHaveCount(0);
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

// Slice C3 (Owner 2/12): certificates the teacher chose to show. Fictional names and files on the isolated .invalid backend; UI evidence only.
const certJpg = "a".repeat(32) + ".jpg", certPdf = "b".repeat(32) + ".pdf";
const certs = () => [
  { title: "Chứng chỉ giáo viên yoga 200 giờ", issuer: "Tổ chức Ví dụ A", year: 2019, month_seen: "2026-11", verify_url: "https://example.org/kiem-tra/123", file: certJpg, kind: "image" },
  { title: "Yoga cơ bản cho người mới", issuer: "Viện Ví dụ B", year: 2022, month_seen: "2026-11", file: certPdf, kind: "pdf" },
];
test("certificates show on the page in the approved order; the picture loads only after a tap and the PDF is a link", async ({ page }) => {
  const asked: string[] = [];
  await page.route(`**/storage/v1/object/public/teacher-certificates-public/${certJpg}`, route => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: "image/png", body: pixel }); });
  await serve(page, manifest(true, [teacher({ certificates: certs() })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card-certificates")).toHaveText("2 chứng chỉ yoga");
  await page.getByTestId("teacher-card").click();
  const p = page.getByTestId("teacher-page");
  await expect(p.getByRole("heading", { name: "Chứng chỉ yoga" })).toBeVisible();
  const rows = p.getByTestId("teacher-certificate");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Chứng chỉ giáo viên yoga 200 giờ");
  await expect(rows.first()).toContainText("Cấp bởi Tổ chức Ví dụ A · 2019");
  await expect(rows.first()).toContainText("Đã duyệt tháng 11/2026");
  await expect(rows.first().getByRole("link", { name: "Kiểm tra tại nơi cấp" })).toHaveAttribute("href", "https://example.org/kiem-tra/123");
  await expect(rows.first().getByRole("link", { name: "Kiểm tra tại nơi cấp" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(rows.nth(1).getByRole("link", { name: /Xem chứng chỉ \(PDF\)/ })).toHaveAttribute("href", new RegExp(`teacher-certificates-public/${certPdf}$`));
  await expect(rows.nth(1).getByRole("link", { name: "Kiểm tra tại nơi cấp" })).toHaveCount(0);
  await expect(p).toContainText("không thay thế ý kiến bác sĩ");
  expect(asked).toEqual([]);                                                                   // nothing is fetched until the learner taps
  await expect(rows.first().locator("img")).toHaveCount(0);
  await rows.first().getByRole("button", { name: "Xem ảnh chứng chỉ" }).click();
  await expect(rows.first().locator("img")).toBeVisible();
  expect(asked.length).toBe(1);
  for (const url of asked) expect(url).not.toContain(ref);
  // Order: certificates, then who it suits, then the free courses, then the cautions (kept in full), then the story.
  const heads = await p.locator("h2").allInnerTexts();
  expect(heads).toEqual(["Chứng chỉ yoga", "Phù hợp với ai", "Thử miễn phí", "Lưu ý", "Câu chuyện", "Cách dạy"]);
  await expect(p.getByTestId("teacher-cautions")).toContainText("Dừng khi thấy đau.");
  await expect(p.getByTestId("teacher-course")).toContainText("1 bài · khoảng 1 phút");
  await expect(p.getByTestId("teacher-course")).not.toContainText("YouTube");
  await p.getByTestId("teacher-badge").click();
  await expect(page.getByTestId("teacher-badge-sheet")).toContainText("liên kết tra cứu do nơi cấp quản lý");
});

// Owner 3/12: an English learner gets the English frame; the teacher's own words stay as written, with one line saying so.
test("an English learner sees the teacher page frame in English and a note that the teacher wrote in Vietnamese", async ({ page }) => {
  await serve(page, manifest(true, [teacher({ certificates: certs() })]));
  await page.goto("/?mode=web");
  await page.locator(".mcy-language-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.locator(".mcy-welcome-bottom .mcy-action").click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Find a suitable lesson" }).click();
  await page.getByTestId("editors-choice").getByRole("button", { name: /Bài của giảng viên thử/ }).click();
  const card = page.getByTestId("teacher-card");
  await expect(card).toContainText("6 years teaching");
  await expect(card.getByRole("img", { name: "Certificates reviewed" })).toBeVisible();
  await expect(page.getByTestId("teacher-card-certificates")).toHaveText("Yoga certificates: 2");
  await card.click();
  const p = page.getByTestId("teacher-page");
  await expect(p.getByTestId("teacher-lang-note")).toHaveText("This page was written by the teacher in Vietnamese.");
  await expect(p.getByTestId("teacher-name")).toHaveText("Giảng viên Thử");                       // the teacher's own text is not translated
  await expect(p).toContainText("Tập chậm, thở đều, nghe cơ thể.");
  const rows = p.getByTestId("teacher-certificate");
  await expect(rows.first()).toContainText("Issued by Tổ chức Ví dụ A · 2019");
  await expect(rows.first()).toContainText("Reviewed Nov 2026");
  await expect(rows.first().getByRole("link", { name: "Check with the issuer" })).toBeVisible();
  await expect(rows.first().getByRole("button", { name: "View certificate image" })).toBeVisible();
  await expect(rows.nth(1).getByRole("link", { name: /View certificate \(PDF\)/ })).toBeVisible();
  await expect(p).toContainText("does not replace a doctor's advice");
  expect(await p.locator("h2").allInnerTexts()).toEqual(["Yoga certificates", "Who it suits", "Try it free", "Good to know", "Story", "Teaching style"]);
  await expect(p.getByTestId("teacher-course")).toContainText("1 lesson · about 1 min");
  await p.getByTestId("teacher-badge").click();
  const sheet = page.getByTestId("teacher-badge-sheet");
  await expect(sheet).toContainText("We looked at the yoga certificates this teacher sent us");
  await expect(sheet).toContainText("This mark is not a promise of results");
  await expect(sheet).toContainText("Last reviewed: Nov 2026");
  await sheet.getByRole("button", { name: "Got it" }).click();
  await expect(sheet).toBeHidden();
  expect(await page.locator("body").innerText()).not.toMatch(/\bMCY\b/);                    // the short name never appears in the sentences
});

test("a teacher with no public certificate has no certificate section, no count and no claim of 'none'", async ({ page }) => {
  await serve(page, manifest(true, [teacher()]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card-certificates")).toHaveCount(0);
  await page.getByTestId("teacher-card").click();
  await expect(page.getByTestId("teacher-certificates")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toMatch(/chưa có chứng chỉ/i);
  await page.getByTestId("teacher-badge").click();
  await expect(page.getByTestId("teacher-badge-sheet")).not.toContainText("liên kết tra cứu");
});

test("a certificate entry that fails a check is dropped on its own and no more than five are shown", async ({ page }) => {
  const ok = (i: number) => ({ title: `Chứng chỉ ${i}`, issuer: "Nơi cấp", year: 2020, month_seen: "2026-11", file: `${String(i).repeat(32)}.jpg`, kind: "image" });
  const bad = [
    { ...ok(7), title: "Có <b>html</b>" }, { ...ok(8), file: "../../secret.jpg" }, { ...ok(9), verify_url: "http://example.org/khong-https" },
    { ...ok(7), kind: "pdf" }, { ...ok(8), month_seen: "11/2026" }, "not an object",
  ];
  await serve(page, manifest(true, [teacher({ certificates: [...bad, ok(1), ok(2), ok(3), ok(4), ok(5), ok(6)] })]));
  await openLesson(page);
  await expect(page.getByTestId("teacher-card-certificates")).toHaveText("5 chứng chỉ yoga");
  await page.getByTestId("teacher-card").click();
  const rows = page.getByTestId("teacher-certificate");
  await expect(rows).toHaveCount(5);
  expect(await rows.allInnerTexts()).not.toContain("html");
  await expect(page.getByTestId("teacher-page")).not.toContainText("Chứng chỉ 6");
});

test("with teacher names off certificates are not shown at all", async ({ page }) => {
  await serve(page, { ...manifest(false), teachers: [teacher({ certificates: certs() })] });
  await openLesson(page);
  await expect(page.getByTestId("teacher-card")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toContain("Chứng chỉ giáo viên yoga 200 giờ");
});
