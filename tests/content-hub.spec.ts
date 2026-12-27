import { answerStaffMfaOff } from "./support/staffMfaOff";
import { expect, test, type Page, type Route } from "@playwright/test";

// Fictional Owner against the isolated .invalid backend: the content hub is exercised with fictional store rows;
// nothing real is read or written. Fixtures are UI evidence, not authentication or staging evidence.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const owner = "22222222-2222-4222-8222-222222222222";
const ownerPayload = { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" };
const auth = { access_token: `fictional-${owner}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: owner, aud: "authenticated", role: "authenticated", email: "owner@example.test", email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } };
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const defaultDisplay = { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [], review_rules: Object.fromEntries(["video_lesson", "course_group", "reading_unit", "screen_text"].map(k => [k, { owner_self_review: true }])) };
const hash = (c: string) => c.repeat(64);
const row = (patch: Record<string, unknown>) => ({ item_id: "video-aaaaaaaaaaaaaaaa", kind: "video_lesson", author_kind: "teacher", author_label: "Fictional teacher", seq: 1, content_hash: hash("a"), title: "Fictional lesson", status: "submitted", origin: "authored", updated_at: "2026-11-08T10:00:00Z", versions: 1, approved_seq: null, review: { decision: "pending", revision: 0 }, ...patch });
const lessonPayload = { youtubeId: "AAAAAAAAAAA", summary: "Fictional lesson summary", durationLabel: "0:43", orientation: "portrait" };
const version = (r: Record<string, unknown>, payload: unknown = lessonPayload, extra: Record<string, unknown> = {}) => ({ ...r, latest_seq: r.seq, payload, review: { ...(r.review as object), qualification: null, review_basis: null, rights_basis: null, checklist: null }, ...extra });
const teacherRow = row({});
const draftRow = row({ item_id: "video-bbbbbbbbbbbbbbbb", title: "Fictional draft", status: "draft", content_hash: hash("b") });
const mcyRow = row({ item_id: "group-cccccccccccccccc", kind: "course_group", author_kind: "mcy", author_label: null, title: "Fictional group", content_hash: hash("c"), review: { decision: "approved", revision: 1 }, approved_seq: 1 });
const rows = [teacherRow, draftRow, mcyRow];

async function setup(page: Page, handler: (route: Route, body: Record<string, any>) => Promise<unknown> | unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); if (answerStaffMfaOff(route, body.action)) return; if (body.action === "read_ai") return reply(route, 200, ownerPayload); if (body.action === "read_tracking" || body.action === "teacher_roster") return reply(route, 400, { error: "invalid_request" }); if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] }); if (body.action === "read_author_notes") return reply(route, 200, { notes: [] }); return handler(route, body); });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Nội dung", exact: true }).click();
}
async function declare(page: Page) {
  await page.getByLabel("Chuyên môn và phạm vi của người duyệt").fill("Fictional owner declaration for the UI fixture only");
  await page.getByLabel("Cơ sở duyệt nội dung").fill("Fictional review basis for the UI fixture only");
  await page.getByLabel("Cơ sở bản quyền").fill("Fictional rights basis for the UI fixture only");
}

test("an empty store offers the import with a confirmation; nothing is written before it", async ({ page }) => {
  const calls: string[] = [];
  let imported = false;
  await setup(page, (r, body) => {
    calls.push(body.action);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: imported ? rows : [], published: false });
    imported = true;
    return reply(r, 200, { created: 55, unchanged: 0, total: 55, published: false });
  });
  await expect(page.getByText("Chưa có nội dung trong kho")).toBeVisible();
  await page.getByRole("button", { name: "Nhập nội dung hiện có" }).click();
  await expect(page.getByRole("alertdialog", { name: "Xác nhận nhập nội dung" })).toBeVisible();
  expect(calls).toEqual(["list_content"]);
  await page.getByRole("button", { name: "Xác nhận nhập" }).click();
  await expect(page.getByText("Đã nhập 55 mục mới, 0 mục không đổi (tổng 55)", { exact: false })).toBeVisible();
  await expect(page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("listitem")).toHaveCount(3);
  expect(calls).toEqual(["list_content", "import_catalog", "list_content"]);
});

test("the list shows counts, author labels and filters; a teacher item can be reviewed but not edited", async ({ page }) => {
  await setup(page, (r, body) => body.action === "list_content" ? reply(r, 200, { role: "owner", items: rows, published: false })
    : reply(r, 200, { version: version(body.itemId === teacherRow.item_id ? teacherRow : body.itemId === draftRow.item_id ? draftRow : mcyRow, body.itemId.startsWith("group") ? { summary: "Fictional group summary", lessonIds: [teacherRow.item_id] } : lessonPayload), published: false }));
  const stats = page.getByLabel("Tổng quan");
  await expect(stats).toContainText("1Chờ Owner duyệt");
  await expect(stats).toContainText("1Nháp chưa gửi");
  await expect(stats).toContainText("1Đã duyệt");
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  await expect(list).toContainText("Fictional teacher");
  await expect(list).toContainText("MCY biên soạn");
  await page.getByLabel("Lọc theo tác giả").selectOption("mcy");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Lọc theo tác giả").selectOption("all");
  await page.getByLabel("Lọc theo loại").selectOption("course_group");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Lọc theo loại").selectOption("all");

  await list.getByRole("button", { name: /Fictional lesson/ }).click();
  const detail = page.getByRole("article", { name: "Đánh giá · Fictional lesson" });
  await expect(detail).toContainText("Fictional teacher · phiên bản 1/1 · Chờ duyệt");
  await expect(detail.getByLabel("Xem như học viên thấy")).toContainText("Fictional lesson summary");
  await expect(detail).toContainText("Owner chỉ duyệt hoặc yêu cầu sửa, không sửa trực tiếp");
  await expect(detail.getByRole("button", { name: /^Sửa/ })).toHaveCount(0);

  await list.getByRole("button", { name: /Fictional draft/ }).click();
  await expect(page.getByText("Tác giả chưa gửi duyệt phiên bản này.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ghi kết quả duyệt" })).toBeDisabled();

  await list.getByRole("button", { name: /Fictional group/ }).click();
  await expect(page.getByLabel("Xem như học viên thấy")).toContainText("Lựa chọn của biên tập · MCY biên soạn");
  await expect(page.getByRole("button", { name: /^Sửa/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Xuất bản|Công bố/ })).toHaveCount(0);
});

test("a decision needs the Owner's own declaration and checks, and sends the exact version", async ({ page }) => {
  const reviews: Record<string, any>[] = [];
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [teacherRow], published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(teacherRow), published: false });
    reviews.push(body);
    expect(r.request().headers().authorization).toBe(`Bearer fictional-${owner}`);
    return reply(r, 200, { receipt: { revision: 1, decision: body.decision, published: false }, published: false, aiEnabled: false });
  });
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /Fictional lesson/ }).click();
  await page.getByLabel("Quyết định").selectOption("approved");
  const submit = page.getByRole("button", { name: "Ghi kết quả duyệt" });
  await expect(submit).toBeDisabled();
  await declare(page);
  await expect(submit).toBeDisabled();
  for (const box of await page.locator(".owner-review-checks input").all()) {
    const label = (await box.locator("xpath=..").innerText()).trim();
    if (!/chỉ buổi tập/.test(label)) await box.check();
  }
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText("Đã ghi kết quả duyệt và lịch sử.", { exact: false })).toBeVisible();
  expect(reviews).toHaveLength(1);
  expect(reviews[0]).toMatchObject({ action: "review_content", itemId: teacherRow.item_id, seq: 1, expectedRevision: 0, decision: "approved", qualification: "Fictional owner declaration for the UI fixture only" });
  expect(Object.keys(reviews[0].checklist)).toHaveLength(8);
  expect(reviews[0].actorId).toBeUndefined();
});

test("the Owner composes MCY content: invalid input is stopped locally, then save and submit send exact payloads", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [], published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(row({ item_id: "video-dddddddddddddddd", author_kind: "mcy", author_label: null, title: "Fictional new lesson", seq: 1, status: "submitted" })), published: false });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: "video-dddddddddddddddd", seq: 1, status: body.action === "save_content" ? "draft" : "submitted" }, published: false });
  });
  await page.getByRole("button", { name: "Soạn nội dung MCY" }).click();
  const form = page.getByRole("form", { name: "Soạn nội dung MCY" });
  await form.getByLabel("Tiêu đề").fill("Fictional new lesson");
  await form.getByLabel("Mã video YouTube (11 ký tự)").fill("short");
  await form.getByLabel("Mô tả", { exact: true }).fill("Fictional description");
  await form.getByLabel("Thời lượng (m:ss)").fill("1:05");
  await form.getByRole("button", { name: "Lưu và gửi duyệt" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nội dung chưa hợp lệ" })).toBeVisible();
  expect(writes).toHaveLength(0);
  await form.getByLabel("Mã video YouTube (11 ký tự)").fill("AAAAAAAAAAA");
  await form.getByLabel("Thẻ (cách nhau bằng dấu phẩy)").fill("cổ, vai");
  await form.getByRole("button", { name: "Lưu và gửi duyệt" }).click();
  await expect(page.getByText("Đã lưu và gửi duyệt.", { exact: false })).toBeVisible();
  expect(writes.map(w => w.action)).toEqual(["save_content", "submit_content"]);
  expect(writes[0]).toMatchObject({ itemId: null, kind: "video_lesson", title: "Fictional new lesson", expectedSeq: 0, payload: { youtubeId: "AAAAAAAAAAA", summary: "Fictional description", durationLabel: "1:05", orientation: "portrait", tags: ["cổ", "vai"] } });
  expect(writes[1]).toMatchObject({ itemId: "video-dddddddddddddddd", expectedSeq: 1 });
});

test("a conflict asks for a reload; an unknown outcome of a write is never retried by itself", async ({ page }) => {
  let saves = 0;
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [teacherRow], published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(teacherRow), published: false });
    saves += 1;
    return saves === 1 ? reply(r, 409, { error: "content_conflict" }) : reply(r, 503, { error: "content_result_uncertain" });
  });
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /Fictional lesson/ }).click();
  await declare(page);
  await page.getByLabel("Ghi chú gửi tác giả", { exact: true }).fill("Ghi chú thử cho tác giả.");
  await page.getByRole("button", { name: "Ghi kết quả duyệt" }).click();
  await expect(page.getByText("Nội dung vừa thay đổi ở nơi khác.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tải lại" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ghi kết quả duyệt" })).toBeDisabled();
  await page.getByRole("button", { name: "Tải lại" }).click();
  await expect(page.getByLabel("Chuyên môn và phạm vi của người duyệt")).toHaveValue("");   // the reload finished and cleared the draft
  await declare(page);
  await page.getByLabel("Ghi chú gửi tác giả", { exact: true }).fill("Ghi chú thử cho tác giả.");
  await page.getByRole("button", { name: "Ghi kết quả duyệt" }).click();
  await expect(page.getByText("Chưa xác định thao tác đã được lưu hay chưa", { exact: false })).toBeVisible();
  await page.waitForTimeout(500);
  expect(saves).toBe(2);
  await expect(page.getByRole("button", { name: "Ghi kết quả duyệt" })).toBeDisabled();
});

test("screen text offers only the unlocked keys, shows the current wording, and saves only what was filled in", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [], published: false });
    if (body.action === "save_content") writes.push(body);                              // only writes are counted; a read after saving is not one
    return reply(r, 200, { receipt: { item_id: "text-eeeeeeeeeeeeeeee", seq: 1, status: "draft" }, published: false });
  });
  await page.getByRole("button", { name: "Soạn nội dung MCY" }).click();
  const form = page.getByRole("form", { name: "Soạn nội dung MCY" });
  await form.getByLabel("Loại nội dung").selectOption("screen_text");
  await form.getByLabel("Tiêu đề").fill("Fictional screen wording");
  const keys = form.locator(".owner-screen-keys input");
  await expect(keys).toHaveCount(4);                                                  // the unlocked keys only
  await expect(form.locator(".owner-screen-keys")).toContainText("Hiện tại: TỪ KÊNH MỘT CHÚT YOGA");
  await expect(form).toContainText("đã chốt trong app");                                // everything else stays locked
  await form.getByLabel("Chữ thay cho discover.freeCourses", { exact: true }).fill("TỪ KÊNH THỬ NGHIỆM");
  await form.getByRole("button", { name: "Lưu nháp" }).click();
  await expect(page.getByText("Đã lưu", { exact: false }).first()).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ action: "save_content", kind: "screen_text", payload: { locale: "vi-VN", entries: { "discover.freeCourses": "TỪ KÊNH THỬ NGHIỆM" } } });
  expect(Object.keys(writes[0].payload.entries)).toEqual(["discover.freeCourses"]);   // empty fields are not sent
});

// W2 (Owner 28/11, Q5): the page opens on Nội dung; the status filter and "Cần Owner xử lý" come from the list and read_tracking.
async function openWithTracking(page: Page, tracking: unknown[] | null, calls: string[]) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  const approvedLesson = row({ item_id: "video-dddddddddddddddd", title: "Fictional approved lesson", content_hash: hash("d"), review: { decision: "approved", revision: 1 }, approved_seq: 1 });
  const shownLesson = row({ item_id: "video-eeeeeeeeeeeeeeee", title: "Fictional shown lesson", content_hash: hash("e"), review: { decision: "approved", revision: 1 }, approved_seq: 1 });
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON(); if (answerStaffMfaOff(route, body.action)) return;
    calls.push(body.action);
    if (body.action === "read_ai") return reply(route, 200, ownerPayload);
    if (body.action === "list_content") return reply(route, 200, { role: "owner", items: [...rows, approvedLesson, shownLesson], published: false });
    if (body.action === "read_tracking") return tracking ? reply(route, 200, { items: tracking }) : reply(route, 400, { error: "invalid_request" });
    if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] });
    if (body.action === "read_author_notes") return reply(route, 200, { notes: [] });
    if (body.action === "read_content") return reply(route, 200, { version: version(teacherRow), published: false });
    return reply(route, 400, { error: "unexpected" });
  });
  await page.goto("/?workspace=owner");
}

test("the Owner page opens on Nội dung and lists what waits for the Owner; a row opens the item; the status filter narrows the list", async ({ page }) => {
  const calls: string[] = [];
  await openWithTracking(page, [
    { item_id: "group-cccccccccccccccc", kind: "course_group", shown_seq: null, on_app: false, history: [], courses: [] },
    { item_id: "video-dddddddddddddddd", kind: "video_lesson", shown_seq: null, on_app: false, history: [], courses: [] },
    { item_id: "video-eeeeeeeeeeeeeeee", kind: "video_lesson", shown_seq: 1, on_app: false, history: [], courses: [] },
    { item_id: "video-aaaaaaaaaaaaaaaa", kind: "video_lesson", shown_seq: null, on_app: false, history: [], courses: [] },
  ], calls);
  const tabs = page.getByRole("navigation", { name: "Các phần quản trị" });
  await expect(tabs.getByRole("button")).toHaveText(["Nội dung", "Giảng viên", "Hiển thị", "Duyệt nội dung", "Cấu hình AI", "Dùng thử sớm", "Góp ý", "Nhật ký email", "Lớp trực tuyến", "Đo lường"]);
  await expect(tabs.getByRole("button", { name: "Nội dung", exact: true })).toHaveAttribute("aria-pressed", "true");
  const attention = page.getByRole("region", { name: "Cần Owner xử lý" });
  await expect(attention).toContainText("1 Chờ duyệt");
  await expect(attention).toContainText("2 Đã duyệt nhưng chưa bật hiển thị");
  await expect(attention).toContainText("1 Đang bật nhưng chưa tới app");
  await expect(attention.getByRole("list", { name: "Đã duyệt nhưng chưa bật hiển thị" }).getByRole("button")).toHaveText(["Fictional group", "Fictional approved lesson"]);
  await expect(attention.getByRole("list", { name: "Đang bật nhưng chưa tới app" }).getByRole("button")).toHaveText(["Fictional shown lesson"]);
  await attention.getByRole("list", { name: "Chờ duyệt" }).getByRole("button", { name: "Fictional lesson" }).click();
  await expect(page.getByRole("article", { name: "Đánh giá · Fictional lesson" })).toBeVisible();
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  const filter = page.getByLabel("Lọc theo trạng thái");
  await filter.selectOption("draft");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Fictional draft");
  await filter.selectOption("attention");
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await filter.selectOption("approved");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  expect(calls.some(c => ["review_content", "set_visibility", "save_content"].includes(c))).toBe(false);
});

test("the Owner turns the expert-reviewed switch of one course version on with a private name, and off again", async ({ page }) => {
  const guidancePayload = { summary: "Fictional group summary", lessonIds: [teacherRow.item_id], guidance: { reviewed: false, benefits: ["Fictional benefit"], cautions: ["Fictional caution"] } };
  let reviewed = false, name: string | null = null;
  const writes: Record<string, any>[] = [];
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    if (body.action === "read_expert_review") return reply(r, 200, { rows: [{ seq: 1, content_hash: hash("c"), reviewed, expert_name: name, updated_at: "2026-11-30T00:00:00Z" }] });
    if (body.action === "set_expert_review") { writes.push(body); reviewed = body.reviewed; name = body.expertName ?? name; return reply(r, 200, { receipt: { item_id: body.itemId, seq: body.seq, reviewed, unchanged: false }, snapshotSynced: true }); }
    return reply(r, 200, { version: version(mcyRow, guidancePayload), published: false });
  });
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /Fictional group/ }).click();
  const section = page.getByRole("region", { name: "Chuyên gia đã thẩm định" });
  const toggle = section.getByRole("switch");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(section).toContainText("không có nhãn và không có ghi chú về chuyên gia");
  // Turning it on needs a name; nothing is sent before then.
  await toggle.click();
  const save = section.getByRole("button", { name: "Bật và lưu" });
  await expect(save).toBeDisabled();
  expect(writes).toHaveLength(0);
  await section.getByLabel("Tên chuyên gia đã thẩm định").fill("Chuyên gia thử nghiệm");
  await save.click();
  await expect(page.getByText("Đã bật \"chuyên gia đã thẩm định\" cho phiên bản này.")).toBeVisible();
  expect(writes).toEqual([{ action: "set_expert_review", itemId: mcyRow.item_id, seq: 1, reviewed: true, expertName: "Chuyên gia thử nghiệm" }]);
  await expect(section.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await expect(section.getByLabel("Tên chuyên gia đã thẩm định")).toHaveValue("Chuyên gia thử nghiệm");
  // One click turns it off again for the same version.
  await section.getByRole("switch").click();
  await expect(page.getByText("Đã tắt \"chuyên gia đã thẩm định\" cho phiên bản này.")).toBeVisible();
  expect(writes[1]).toMatchObject({ reviewed: false, seq: 1 });
  await expect(section.getByRole("switch")).toHaveAttribute("aria-checked", "false");
});

test("an older server without read_tracking shows only the review queue in Cần Owner xử lý, with no error", async ({ page }) => {
  const calls: string[] = [];
  await openWithTracking(page, null, calls);
  const attention = page.getByRole("region", { name: "Cần Owner xử lý" });
  await expect(attention).toContainText("1 Chờ duyệt");
  await expect(attention).toContainText("chỉ đếm bài chờ duyệt");
  await expect(attention).not.toContainText("chưa bật hiển thị");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

// PR A (plan 2026-12-26, board BD-5): the Owner's "Xóa hẳn" for a reading lesson learners never saw. The server decides; this page only asks.
const readingRow = row({ item_id: "reading-0123456789abcdef", kind: "reading_unit", title: "Fictional reading", content_hash: hash("d") });
test("Xóa hẳn asks first, sends the item only, and is not offered for an approved reading lesson", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  const approved = { ...readingRow, item_id: "reading-aaaaaaaaaaaaaaaa", title: "Fictional approved reading", review: { decision: "approved", revision: 1 }, approved_seq: 1 };
  let removed = false;
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: removed ? [approved] : [readingRow, approved], published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(body.itemId === approved.item_id ? approved : readingRow, { unitId: "reading-x", revision: "r1", locale: "vi-VN", title: "Fictional reading", stopGuidance: "Dừng khi đau.", steps: [{ id: "step-1", order: 1, title: "Một", body: "Hai" }], media: [] }), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "purge_content") { writes.push(body); removed = true; return reply(r, 200, { receipt: { item_id: readingRow.item_id, versions_removed: 1 } }); }
    return reply(r, 404, { error: "unexpected" });
  });
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  await list.getByRole("button", { name: /Fictional approved reading/ }).click();
  await expect(page.getByRole("article", { name: "Đánh giá · Fictional approved reading" })).toBeVisible();
  await expect(page.getByTestId("reading-purge")).toHaveCount(0);
  await list.getByRole("button", { name: /^Fictional reading/ }).click();
  await page.getByTestId("reading-purge-open").click();
  await expect(page.getByRole("alertdialog", { name: "Xóa hẳn bài đọc" })).toContainText("Không khôi phục được");
  expect(writes).toHaveLength(0);
  await page.getByTestId("reading-purge-no").click();
  expect(writes).toHaveLength(0);
  await page.getByTestId("reading-purge-open").click();
  await page.getByTestId("reading-purge-yes").click();
  await expect(page.getByText("Đã xóa hẳn bài đọc khỏi hệ thống")).toBeVisible();
  expect(writes).toEqual([{ action: "purge_content", itemId: "reading-0123456789abcdef" }]);
});
