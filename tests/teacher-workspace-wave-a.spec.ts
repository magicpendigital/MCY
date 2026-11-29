import { expect, test, type Page, type Route } from "@playwright/test";

// Teacher workspace wave A (Owner approved 29/11): "Việc của tôi", the lesson and course wizards, the "?" panels, the guide page,
// the tablet Menu and work kept on this device. A fictional teacher against the isolated .invalid backend; the YouTube player is
// a local fixture. Fixtures are UI evidence, not authentication, role or staging evidence.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const auth = { access_token: `fictional-${teacher}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: teacher, aud: "authenticated", role: "authenticated", email: "teacher@example.test", email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } };
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const lesson = (id: string, title: string, patch: Record<string, unknown> = {}) => ({ item_id: `video-${id.repeat(16)}`, kind: "video_lesson", author_kind: "teacher", author_label: "Giảng viên Thử", seq: 1, content_hash: id.repeat(64), title, status: "submitted", origin: "authored", updated_at: "2026-11-08T10:00:00Z", versions: 1, approved_seq: null, review: { decision: "pending", revision: 0 }, ...patch });
// A player fixture that reports a length of 125 seconds the way the youtube-nocookie player does.
const playerWithDuration = "<!doctype html><title>Player fixture</title><script>parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { duration: 125 } }), '*');</script>";

async function openTeacher(page: Page, items: unknown[], extra: (route: Route, body: Record<string, any>) => unknown = r => reply(r, 400, { error: "unexpected" }), player = "<!doctype html><title>Player fixture</title>") {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/functions/v1/teacher-control-plane", route => reply(route, 404, { error: "not_available" }));
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: player }));
  await page.route("https://i.ytimg.com/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "list_content") return reply(route, 200, { role: "teacher", items });
    if (body.action === "read_tracking") return reply(route, 400, { error: "invalid_request" });
    return extra(route, body);
  });
  await page.goto("/?workspace=teacher");
}
const home = (page: Page) => page.getByRole("region", { name: "Việc của tôi" });
const lessonForm = (page: Page) => page.getByRole("form", { name: "Soạn bài video" });
const courseForm = (page: Page) => page.getByRole("form", { name: "Soạn khóa miễn phí" });

test("Việc của tôi greets the teacher, shows Bắt đầu to a new teacher, and keeps its choices on this device", async ({ page }) => {
  await openTeacher(page, []);
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  const start = page.getByRole("region", { name: "Bắt đầu" });
  await expect(start).toContainText("Bắt đầu · 0/3 việc");
  await expect(page.getByRole("button", { name: /^Tạo khóa/ })).toBeDisabled();                     // no lesson yet, so no course
  await expect(page.getByRole("region", { name: "Đang chờ bạn" })).toContainText("Không có việc nào đang chờ bạn.");
  await start.getByRole("button", { name: "Đã kiểm" }).click();
  await expect(start).toContainText("Bắt đầu · 1/3 việc");
  await page.reload();
  await expect(page.getByRole("region", { name: "Bắt đầu" })).toContainText("Bắt đầu · 1/3 việc");
  await page.getByRole("region", { name: "Bắt đầu" }).getByRole("button", { name: "Ẩn mục này" }).click();
  await expect(page.getByRole("region", { name: "Bắt đầu" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Bắt đầu" })).toHaveCount(0);
});

test("what the Owner asked to change waits for the teacher with the Owner's note, and opens the right step", async ({ page }) => {
  const fix = lesson("1", "Giãn cổ 5 phút", { review: { decision: "changes_requested", revision: 1 } });
  const waiting = lesson("2", "Thở chậm");
  await openTeacher(page, [fix, waiting], (r, body) => {
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [{ seq: 1, note: "Tóm tắt nên nói rõ tập ở ghế.", at: "2026-11-09T01:00:00Z" }] });
    if (body.action === "read_content") return reply(r, 200, { version: { ...fix, latest_seq: 1, payload: { youtubeId: "AAAAAAAAAAA", summary: "Cũ", durationLabel: "5:00", orientation: "landscape" }, review: { ...fix.review, qualification: null, review_basis: null, rights_basis: null, checklist: null } }, published: false });
    return reply(r, 400, { error: "unexpected" });
  });
  const mine = page.getByRole("region", { name: "Đang chờ bạn" });
  // The first list load can take a while on a loaded dev server; the assertion itself is unchanged.
  await expect(mine).toContainText("Bài “Giãn cổ 5 phút”: Owner nhờ bạn sửa.", { timeout: 15_000 });
  await expect(mine).toContainText("Owner ghi: Tóm tắt nên nói rõ tập ở ghế.");
  await expect(page.getByRole("region", { name: "Đang chờ Owner" })).toContainText("Bài “Thở chậm”");
  await expect(page.getByRole("heading", { name: "Chào Giảng viên Thử, hôm nay bạn muốn làm gì?" })).toBeVisible();
  await mine.getByRole("button", { name: "Sửa bài" }).click();
  const form = lessonForm(page);
  await expect(form.locator("[aria-current=step]")).toContainText("Nội dung");
  await expect(form.getByLabel("Tóm tắt", { exact: true })).toHaveValue("Cũ");
});

test("a Shorts link sets the portrait frame and the player's length fills the duration", async ({ page }) => {
  await openTeacher(page, [], undefined, playerWithDuration);
  await page.getByRole("button", { name: /^Tạo bài video/ }).click();
  const form = lessonForm(page);
  await expect(page.getByRole("button", { name: "Bài video của tôi", exact: true })).toHaveAttribute("aria-current", "page");
  await form.getByLabel("Dán link YouTube của bạn").fill("https://youtube.com/shorts/DDDDDDDDDDD?feature=share");
  await expect(form.getByText("Video Shorts: MCY đặt khung dọc")).toBeVisible();
  await expect(form.getByLabel("Khung hình")).toHaveValue("portrait");
  await expect(form.locator(".tw-video.is-portrait iframe")).toHaveCount(1);
  await expect(form.getByTestId("duration-auto")).toHaveText("Thời lượng 2:05, lấy từ video");
  await expect(form.getByLabel("Thời lượng (phút:giây)")).toHaveValue("2:05");
  await form.getByLabel("Dán link YouTube của bạn").fill("https://www.youtube.com/watch?v=EEEEEEEEEEE");   // a regular video is landscape
  await expect(form.getByLabel("Khung hình")).toHaveValue("landscape");
});

test("the '?' opens a short explanation under the field by tap, and the guide page reads like an article", async ({ page }) => {
  await openTeacher(page, []);
  await page.getByRole("button", { name: /^Tạo bài video/ }).click();
  const form = lessonForm(page);
  const help = form.getByRole("button", { name: "Giải thích: Link YouTube" });
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(form.getByRole("note")).toContainText("bấm Chia sẻ");
  await help.click();
  await expect(form.getByRole("note")).toHaveCount(0);
  await page.getByRole("button", { name: "Hướng dẫn", exact: true }).click();
  const guide = page.getByRole("region", { name: "Hướng dẫn" });
  await expect(guide.getByRole("article", { name: "Tạo bài video đầu tiên" })).toBeVisible();
  await guide.getByRole("button", { name: /Tạo khóa từ bài của bạn/ }).click();
  await expect(guide.getByRole("article", { name: "Tạo khóa từ bài của bạn" })).toBeVisible();
  await expect(guide).toContainText("Sắp có");
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();              // the half-made lesson is still there
  await expect(lessonForm(page)).toBeVisible();
});

test("picking lessons for a course: search, status filter, select all of what is shown, and reorder by button and keyboard", async ({ page }) => {
  const items = [lesson("1", "Giãn cổ buổi sáng", { review: { decision: "approved", revision: 1 }, approved_seq: 1 }), lesson("2", "Thở chậm"), lesson("3", "Giãn lưng", { status: "draft" }), lesson("4", "Cổ và vai nhẹ", { review: { decision: "approved", revision: 1 }, approved_seq: 1 })];
  await openTeacher(page, items);
  await page.getByRole("button", { name: /^Tạo khóa/ }).click();
  const form = courseForm(page);
  await expect(form.getByText("PT 1-1")).toBeVisible();
  await form.getByLabel("Tên khóa").fill("Buổi sáng");
  await form.getByLabel("Mô tả: khóa dành cho ai, học được gì").fill("Cho người ngồi nhiều");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await form.getByRole("group", { name: "Lọc bài theo trạng thái" }).getByRole("button", { name: "Đã duyệt" }).click();
  await expect(form.getByRole("checkbox")).toHaveCount(2);
  await form.getByRole("button", { name: "Chọn tất cả (2)" }).click();
  const order = form.getByRole("list", { name: "Thứ tự bài trong khóa" });
  await expect(order.getByRole("listitem")).toHaveCount(2);
  await form.getByRole("group", { name: "Lọc bài theo trạng thái" }).getByRole("button", { name: "Tất cả" }).click();
  await form.getByRole("searchbox", { name: "Tìm bài theo tên" }).fill("tho cham");              // accents do not matter
  await expect(form.getByRole("checkbox")).toHaveCount(1);
  await form.getByRole("checkbox", { name: /Thở chậm/ }).check();
  await expect(order.getByRole("listitem")).toHaveCount(3);
  await expect(order.getByRole("listitem").last()).toContainText("Thở chậm");
  await form.getByRole("button", { name: "Đưa “Thở chậm” lên" }).click();
  await expect(order.getByRole("listitem").nth(1)).toContainText("Thở chậm");
  await form.getByRole("button", { name: "Kéo để đổi chỗ “Thở chậm”" }).press("ArrowUp");
  await expect(order.getByRole("listitem").first()).toContainText("Thở chậm");
  await expect(form.getByTestId("course-approved-count")).toContainText("2/3 bài đã được Owner duyệt");
  await form.getByRole("button", { name: "Bỏ chọn tất cả" }).click();
  await expect(order).toHaveCount(0);
});

test("half-made work is kept on this device: Thoát, then Làm tiếp from Việc của tôi, even after a reload", async ({ page }) => {
  await openTeacher(page, []);
  await page.getByRole("button", { name: /^Tạo bài video/ }).click();
  const form = lessonForm(page);
  await form.getByLabel("Dán link YouTube của bạn").fill("https://youtu.be/CCCCCCCCCCC");
  await form.getByLabel("Thời lượng (phút:giây)").fill("4:30");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await form.getByLabel("Tên bài", { exact: true }).fill("Bài dở dang");
  await expect(form.getByTestId("local-saved")).toHaveText("Đã lưu nháp trên máy này");
  await form.getByRole("button", { name: "Thoát" }).click();
  await expect(lessonForm(page)).toHaveCount(0);
  await expect(page.getByTestId("local-lesson")).toContainText("“Bài dở dang”");                 // the lessons view offers it too
  await page.reload();
  await expect(home(page).getByRole("region", { name: "Đang chờ bạn" })).toContainText("Bạn đang làm dở một bài video: “Bài dở dang”");
  await home(page).getByRole("button", { name: "Làm tiếp" }).click();
  await expect(lessonForm(page).getByLabel("Tên bài", { exact: true })).toHaveValue("Bài dở dang");
  await expect(lessonForm(page).locator("[aria-current=step]")).toContainText("Nội dung");
  await lessonForm(page).getByRole("button", { name: "Thoát" }).click();
  await page.getByRole("button", { name: "Bỏ bài dở" }).click();
  await expect(page.getByTestId("local-lesson")).toHaveCount(0);
});

test("on a tablet the sidebar folds behind Menu, and choosing a page closes it", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openTeacher(page, []);
  const menu = page.getByRole("button", { name: "Menu" });
  const nav = page.getByRole("navigation", { name: "Chức năng giáo viên" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav).toBeHidden();
  await menu.click();
  await expect(nav).toBeVisible();
  await nav.getByRole("button", { name: "Hướng dẫn" }).click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav).toBeHidden();
  await expect(page.getByRole("region", { name: "Hướng dẫn" })).toBeVisible();
  const box = await page.getByRole("button", { name: /Tạo bài video đầu tiên/ }).boundingBox();
  expect(box && box.height >= 44).toBe(true);                                                     // touch targets stay at least 44px
});
