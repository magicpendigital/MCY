import { expect, test, type Page, type Route } from "@playwright/test";
import { staffMfaOffBody } from "./support/staffMfaOff";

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
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); if (body.action === "read_ai") return reply(route, 200, ownerPayload); if (body.action === "read_tracking" || body.action === "teacher_roster") return reply(route, 400, { error: "invalid_request" }); if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] }); return handler(route, body); });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Nội dung", exact: true }).click();
}
async function declare(page: Page) {
  await page.getByLabel("Chuyên môn và phạm vi của người duyệt").fill("Fictional owner declaration for the UI fixture only");
  await page.getByLabel("Cơ sở duyệt nội dung").fill("Fictional review basis for the UI fixture only");
  await page.getByLabel("Cơ sở bản quyền").fill("Fictional rights basis for the UI fixture only");
}

const lessonRow = (patch: Record<string, unknown> = {}) => row({ item_id: "video-1111111111111111", title: "Bài của tôi", author_label: "Giảng viên Thử", ...patch });
// W1: the panel reads tracking silently after each list. Without a fixture it answers like a server that lacks read_tracking.
async function openTeacher(page: Page, handler: (route: Route, body: Record<string, any>) => Promise<unknown> | unknown, tracking?: unknown[], session: unknown = auth, reading?: unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/functions/v1/teacher-control-plane", route => reply(route, 404, { error: "not_available" }));
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  // Wave A: a recognised link loads the player at once. The player is a local fixture; nothing reaches YouTube.
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://i.ytimg.com/**", route => route.abort("blockedbyclient"));
  // LC1a: the sidebar "Thông báo" count reads notify_unread (covered by notifications-ui.spec.ts); answered as switched off here.
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); if (body.action === "notify_unread") return reply(route, 404, { error: "live_classes_unavailable" }); if (body.action === "reading_new_state") return reading ? reply(route, 200, reading) : reply(route, 400, { error: "invalid_request" });   // BD-5 read; without a fixture it is a server without new lessons
    return body.action === "read_tracking" ? (tracking ? reply(route, 200, { items: tracking }) : reply(route, 400, { error: "invalid_request" })) : handler(route, body); });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
}
// Wave A wizard helpers: step 1 link and duration, step 2 name, summary and areas, then the send choice on step 4.
const lessonForm = (page: Page) => page.getByRole("form", { name: "Soạn bài video" });
async function nextStep(page: Page) { await lessonForm(page).getByRole("button", { name: /^Tiếp: / }).click(); }

test("a teacher sees only own lessons with status, the author label from the profile, and the Owner's notes", async ({ page }) => {
  const mine = lessonRow({ review: { decision: "changes_requested", revision: 1 }, seq: 2 });
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [mine, { ...mcyRow }] });
    if (body.action === "read_content") return reply(r, 200, { version: version(mine, lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [{ seq: 1, note: "Hãy rút gọn phần mô tả.", at: "2026-11-09T01:00:00Z" }] });
    return reply(r, 400, { error: "unexpected" });
  });
  await expect(page.getByTestId("author-label")).toContainText("Giảng viên Thử");
  const list = page.getByRole("list", { name: "Bài của tôi" });
  await expect(list.getByRole("listitem")).toHaveCount(1);                              // only video lessons; never the Owner's group
  await expect(list).toContainText("Cần sửa");
  await list.getByRole("button", { name: /Bài của tôi/ }).click();
  await expect(page.getByLabel("Ghi chú của Owner")).toContainText("Hãy rút gọn phần mô tả.");
  await expect(page.getByRole("button", { name: /Xuất bản|Bật hiển thị|Ghi kết quả duyệt/ })).toHaveCount(0);
  // CL3: an old lesson without labels stays open and says what is missing; the teacher has no Owner-only safety note
  await expect(page.getByTestId("labels-tag")).toContainText("Chưa đủ nhãn");
  await expect(page.getByTestId("labels-owner-safety")).toHaveCount(0);
});

// CL3 (board CL3, Owner approved 13/12): the "Nhãn" step. Missing labels warn but never block; chosen labels are saved as `labels`.
async function reachLabels(page: Page) {
  await page.getByRole("button", { name: "Soạn bài mới" }).click();
  const form = lessonForm(page);
  await form.getByLabel("Dán link YouTube của bạn").fill("AAAAAAAAAAA");
  await form.getByLabel("Thời lượng (phút:giây)").fill("1:00");
  await nextStep(page);
  await form.getByLabel("Tên bài", { exact: true }).fill("Giãn lưng nhẹ");
  await form.getByLabel("Tóm tắt", { exact: true }).fill("Mô tả ngắn");
  await form.getByLabel("Lưng", { exact: true }).check();
  await nextStep(page);
  return form;
}
test("the Nhãn step explains each label, warns about what is missing without blocking, and saves the chosen labels", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    if (body.action === "save_content") { writes.push(body); return reply(r, 200, { receipt: { item_id: "video-9999999999999999", seq: 1, status: "draft" } }); }
    return reply(r, 200, { notes: [] });
  });
  const form = await reachLabels(page);
  await expect(form.locator("[aria-current=step]")).toContainText("Nhãn");
  await expect(form.getByRole("list", { name: "Các bước tạo bài" }).getByRole("listitem")).toHaveCount(5);
  await expect(form.getByTestId("label-areas")).toContainText("Lưng");
  const alert = form.getByTestId("labels-missing");
  await expect(alert).toContainText("thiếu nhịp, nằm sàn, mức hướng dẫn");
  await expect(alert).toContainText("Bạn vẫn lưu và gửi được");
  await expect(alert).toContainText("Chút sẽ chưa dùng bài này");
  // each "?" is a real button that opens its explanation
  const help = form.getByRole("button", { name: "Giải thích: Có nằm sàn không?" });
  await help.click();
  await expect(form.getByRole("note").filter({ hasText: "Khai sai thì Chút sẽ gợi ý nhầm bài cho họ" })).toBeVisible();
  const box = await help.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
  await form.getByRole("radio", { name: "Chậm" }).check();
  await form.getByRole("radio", { name: "Không nằm sàn" }).check();
  await expect(form.getByTestId("labels-missing")).toContainText("thiếu mức hướng dẫn");
  // a wrong click can be undone: "Bỏ chọn" puts the label back to "not chosen" (and the warning names it again)
  await form.getByTestId("label-floor").getByRole("button", { name: "Bỏ chọn" }).click();
  await expect(form.getByRole("radio", { name: "Không nằm sàn" })).not.toBeChecked();
  await expect(form.getByTestId("labels-missing")).toContainText("thiếu nằm sàn, mức hướng dẫn");
  await form.getByRole("radio", { name: "Không nằm sàn" }).check();
  await form.getByRole("radio", { name: "Nói nhiều, từng bước" }).check();
  await expect(form.getByTestId("labels-complete")).toContainText("Đủ nhãn");
  await expect(form.getByTestId("labels-missing")).toHaveCount(0);
  // optional labels: contexts stop at three
  for (const name of ["Ngồi nhiều", "Người mới", "Tập trên ghế"]) await form.getByRole("checkbox", { name }).check();
  await expect(form.getByRole("checkbox", { name: "Nhẹ khớp" })).toBeDisabled();
  await expect(form.getByTestId("label-contexts")).toContainText("đã chọn 3/3");
  await form.getByRole("checkbox", { name: "Thả lỏng" }).check();
  await nextStep(page);
  await nextStep(page);
  await expect(form.getByTestId("labels-send-warning")).toHaveCount(0);
  await form.getByRole("radio", { name: /Lưu nháp, làm tiếp sau/ }).check();
  await form.getByRole("button", { name: "Lưu nháp", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].payload.labels).toEqual({ pace: "slow", floorContact: false, guidance: "more", intents: ["Thả lỏng"], contexts: ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe"] });
});

test("a lesson without labels can still be saved; the Gửi step warns once and offers the way back to the labels", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    if (body.action === "save_content") { writes.push(body); return reply(r, 200, { receipt: { item_id: "video-9999999999999999", seq: 1, status: "draft" } }); }
    return reply(r, 200, { notes: [] });
  });
  const form = await reachLabels(page);
  await nextStep(page);
  await nextStep(page);
  const warn = form.getByTestId("labels-send-warning");
  await expect(warn).toContainText("Bài chưa đủ nhãn: thiếu nhịp, nằm sàn, mức hướng dẫn");
  await warn.getByRole("button", { name: "Quay lại điền nhãn" }).click();
  await expect(form.locator("[aria-current=step]")).toContainText("Nhãn");
  await nextStep(page);
  await nextStep(page);
  await form.getByRole("radio", { name: /Lưu nháp, làm tiếp sau/ }).check();
  await form.getByRole("button", { name: "Lưu nháp", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].payload.labels).toBeUndefined();
});

// Owner 1/12: the server list is Owner-wide (review needs it), but "Bài video của tôi" / "Khóa học của tôi" show only the signed-in account's own work.
test("the Owner in the teacher workspace does not see teacher-authored lessons or courses in the own-work lists", async ({ page }) => {
  const ownLesson = lessonRow({ item_id: "video-4444444444444444", title: "Bài Owner tự soạn", author_kind: "mcy", author_label: null });
  const teacherCourse = row({ item_id: "group-5555555555555555", kind: "course_group", title: "Khóa của giảng viên", author_kind: "teacher", content_hash: hash("5") });
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [lessonRow({ title: "Bài của giảng viên" }), teacherCourse, ownLesson] });
    return reply(r, 200, { notes: [] });
  });
  const list = page.getByRole("list", { name: "Bài của tôi" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Bài Owner tự soạn");
  await expect(list).not.toContainText("Bài của giảng viên");
  await page.getByRole("button", { name: "Khóa học của tôi", exact: true }).click();
  await expect(page.getByText("Khóa của giảng viên")).toHaveCount(0);
});

test("without an activated profile the teacher is told no name will show", async ({ page }) => {
  await openTeacher(page, (r, body) => body.action === "list_content" ? reply(r, 200, { role: "teacher", items: [lessonRow({ author_label: null })] }) : reply(r, 200, { notes: [] }));
  await expect(page.getByTestId("author-label")).toContainText("Chưa có tên hiển thị");
});

test("the lesson list tags each video lesson from labels_missing, and shows no tag when the server does not answer it", async ({ page }) => {
  const items = [lessonRow({ item_id: "video-aaaaaaaaaaaaaaaa", title: "Bài đủ nhãn", labels_missing: [] }),
    lessonRow({ item_id: "video-bbbbbbbbbbbbbbbb", title: "Bài thiếu nhãn", labels_missing: ["guidance", "pace"] }),
    lessonRow({ item_id: "video-cccccccccccccccc", title: "Bài máy chủ cũ" }),
    lessonRow({ item_id: "video-dddddddddddddddd", title: "Bài trả lời lạ", labels_missing: ["whatever"] })];
  await openTeacher(page, (r, body) => body.action === "list_content" ? reply(r, 200, { role: "teacher", items }) : reply(r, 200, { notes: [] }));
  const rowOf = (title: string) => page.getByRole("button", { name: new RegExp(title) });
  await expect(rowOf("Bài đủ nhãn").getByTestId("row-labels-tag")).toHaveText("Đủ nhãn");
  await expect(rowOf("Bài thiếu nhãn").getByTestId("row-labels-tag")).toHaveText("Chưa đủ nhãn · thiếu nhịp, mức hướng dẫn");
  await expect(rowOf("Bài máy chủ cũ").getByTestId("row-labels-tag")).toHaveCount(0);
  await expect(rowOf("Bài trả lời lạ").getByTestId("row-labels-tag")).toHaveCount(0);
  // the "?" beside the list explains what the tag means and how to complete it
  await page.getByTestId("row-tag-help").getByRole("button", { name: "Giải thích: Thẻ nhãn của bài" }).click();
  await expect(page.getByRole("note").filter({ hasText: "Thẻ nhãn của bài" })).toContainText("Hiện Chút chưa chọn bài theo nhãn");
});

test("writing a lesson validates locally, saves a version with the exact expected version and sends it to the Owner", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  const mine = lessonRow({ seq: 1, status: "draft", review: { decision: "pending", revision: 0 } });
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [mine] });
    if (body.action === "read_content") return reply(r, 200, { version: version(mine, lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: mine.item_id, seq: body.action === "save_content" ? 2 : 2, status: "draft" } });
  });
  await page.getByRole("list", { name: "Bài của tôi" }).getByRole("button", { name: /Bài của tôi/ }).click();
  await page.getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  const form = lessonForm(page);
  await expect(form.locator("[aria-current=step]")).toContainText("Nội dung");                  // editing opens on the words; the link is already known
  await form.getByRole("list", { name: "Các bước tạo bài" }).getByRole("button", { name: /Link/ }).click();
  await form.getByLabel("Dán link YouTube của bạn").fill("short");
  await nextStep(page);
  await expect(page.getByRole("alert").filter({ hasText: "MCY chưa nhận ra link này" })).toBeVisible();
  expect(writes).toHaveLength(0);
  await form.getByLabel("Dán link YouTube của bạn").fill("https://www.youtube.com/watch?v=BBBBBBBBBBB&t=12s");   // a pasted link is stored as its 11-character id
  await nextStep(page);
  await form.getByLabel("Tóm tắt", { exact: true }).fill("Bạn sẽ làm ba chuyển động nhẹ cho cổ.");
  await form.getByLabel("Lưng", { exact: true }).check();                                      // the author files the lesson under areas
  await form.getByLabel("Cổ và vai").check();
  await form.getByLabel("Tư thế", { exact: true }).uncheck();
  await nextStep(page);
  await expect(form.locator("[aria-current=step]")).toContainText("Nhãn");                        // CL3: labels for Chút sit between the words and the preview
  await nextStep(page);
  await expect(form.getByRole("region", { name: "Xem bài như học viên thấy" })).toContainText("Giảng viên Thử");
  await nextStep(page);
  await form.getByRole("radio", { name: /^Gửi Owner xem/ }).check();
  await form.getByRole("button", { name: "Gửi Owner xem", exact: true }).click();
  await expect(page.getByText("Đã lưu và gửi cho Owner duyệt.")).toBeVisible();
  expect(writes.map(w => w.action)).toEqual(["save_content", "submit_content"]);
  expect(writes[0].payload.labels).toBeUndefined();                                            // nothing chosen: the payload carries no labels, and saving was not blocked
  expect(writes[0]).toMatchObject({ itemId: mine.item_id, kind: "video_lesson", expectedSeq: 1, payload: { youtubeId: "BBBBBBBBBBB", orientation: "landscape", areas: ["neck-shoulders", "back"] } });   // a watch link means a landscape video; a Shorts link means portrait
  expect(writes[0].actorId).toBeUndefined();
  expect(writes[1]).toMatchObject({ itemId: mine.item_id, expectedSeq: 2 });
});

test("the teacher page opens on Việc của tôi, the lessons view keeps the four steps, and the old script tab says it never publishes", async ({ page }) => {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  let accepted = false;
  const order: string[] = [];
  await page.route("**/functions/v1/teacher-control-plane", route => {
    const body = route.request().postDataJSON();
    order.push(body.action);
    if (body.action === "accept_invite") { accepted = true; return reply(route, 200, { status: "active" }); }
    if (body.action === "list_drafts") return accepted ? reply(route, 200, { drafts: [] }) : reply(route, 403, { error: "workspace_access_required" });
    return reply(route, 400, { error: "unexpected" });
  });
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); order.push(body.action); return body.action === "list_content" ? reply(route, 200, { role: "teacher", items: [] }) : reply(route, 200, { notes: [] }); });
  await page.goto("/?workspace=teacher");
  await expect(page.getByRole("navigation", { name: "Chức năng giáo viên" }).getByRole("button", { name: "Việc của tôi", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Bắt đầu" })).toContainText("Bắt đầu · 0/3 việc");   // shown to every new teacher
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  const steps = page.getByRole("list", { name: "Cách đưa một bài video lên" }).getByRole("listitem");
  await expect(steps).toHaveCount(4);                                                          // S1 adds the course step: learners see lessons through a course
  await expect(steps.last()).toContainText("Khóa học của tôi");
  await expect(page.getByText("Bạn chưa có bài nào.")).toBeVisible();
  expect(order.indexOf("accept_invite")).toBeGreaterThanOrEqual(0);
  expect(order.indexOf("list_content")).toBeGreaterThan(order.indexOf("accept_invite"));   // a new teacher's invite is accepted before the lessons are read
  await page.getByRole("button", { name: "Kịch bản nháp", exact: true }).click();
  await expect(page.getByTestId("script-draft-note")).toContainText("chưa gửi Owner duyệt");
});

test("a pasted YouTube link is recognised in every common form, and the player loads at once for the recognised video", async ({ page }) => {
  const players: string[] = [];
  await openTeacher(page, (r, body) => body.action === "list_content" ? reply(r, 200, { role: "teacher", items: [] }) : reply(r, 400, { error: "unexpected" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => { players.push(route.request().url()); return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }); });
  await page.getByRole("button", { name: "Soạn bài mới" }).click();
  const form = lessonForm(page);
  const field = form.getByLabel("Dán link YouTube của bạn");
  for (const [input, id] of [["youtu.be/CCCCCCCCCCC?si=x", "CCCCCCCCCCC"], ["https://youtube.com/shorts/DDDDDDDDDDD", "DDDDDDDDDDD"], ["https://m.youtube.com/watch?feature=share&v=EEEEEEEEEEE", "EEEEEEEEEEE"]] as const) {
    await field.fill(input);
    await expect(form.getByTestId("youtube-id-status")).toHaveText(`Đã nhận ra video: ${id}`);
  }
  for (const bad of ["https://evil.example/watch?v=CCCCCCCCCCC", "javascript:alert(1)", "https://youtube.com/watch?v=short"]) {
    await field.fill(bad);
    await expect(form.getByTestId("youtube-id-status")).toContainText("MCY chưa nhận ra link này.");
    await expect(form.locator("iframe")).toHaveCount(0);                                              // no player for an unrecognised link
  }
  await field.fill("https://youtu.be/CCCCCCCCCCC");
  await expect(form.locator('iframe[src^="https://www.youtube-nocookie.com/embed/CCCCCCCCCCC?"]')).toHaveCount(1);
  await field.fill("https://youtu.be/DDDDDDDDDDD");                                                   // changing the link replaces the player
  await expect(form.locator('iframe[src^="https://www.youtube-nocookie.com/embed/DDDDDDDDDDD?"]')).toHaveCount(1);
  await expect(form.locator("iframe")).toHaveCount(1);
  expect(players.every(u => u.startsWith("https://www.youtube-nocookie.com/embed/"))).toBe(true);
});

test("the primary 'Soạn bài mới' button is actually visible: solid background and readable text", async ({ page }) => {
  await openTeacher(page, (r, body) => body.action === "list_content" ? reply(r, 200, { role: "teacher", items: [] }) : reply(r, 400, { error: "unexpected" }));
  const button = page.getByRole("button", { name: "Soạn bài mới" });
  await expect(button).toBeVisible();
  const look = await button.evaluate(el => {   // a transparent background with near-white text once hid this button (W0, 27/11)
    const parse = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
    const style = getComputedStyle(el);
    const [br, bg, bb, ba = 1] = parse(style.backgroundColor);
    const [fr, fg, fb] = parse(style.color);
    const lum = (r: number, g: number, b: number) => [r, g, b].map(c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const [hi, lo] = [lum(br, bg, bb), lum(fr, fg, fb)].sort((a, b) => b - a);
    return { alpha: ba, contrast: (hi + 0.05) / (lo + 0.05) };
  });
  expect(look.alpha).toBe(1);
  expect(look.contrast).toBeGreaterThanOrEqual(4.5);
});

test("a refused write is explained and a conflict asks for a reload", async ({ page }) => {
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    return body.action === "save_content" ? reply(r, 409, { error: "content_conflict" }) : reply(r, 200, { notes: [] });
  });
  await page.getByRole("button", { name: "Soạn bài mới" }).click();
  const form = lessonForm(page);
  await form.getByLabel("Dán link YouTube của bạn").fill("AAAAAAAAAAA");
  await form.getByLabel("Thời lượng (phút:giây)").fill("1:00");
  await nextStep(page);
  await form.getByLabel("Tên bài", { exact: true }).fill("Bài mới");
  await form.getByLabel("Tóm tắt", { exact: true }).fill("Mô tả ngắn");
  await nextStep(page);
  await nextStep(page);
  await nextStep(page);
  await form.getByRole("radio", { name: /Lưu nháp, làm tiếp sau/ }).check();
  await form.getByRole("button", { name: "Lưu nháp", exact: true }).click();
  await expect(page.getByText("Nội dung vừa thay đổi ở nơi khác.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tải lại" })).toBeVisible();
});

test("the Owner must write a note to the author when asking for changes, and it is sent with the exact version", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [teacherRow], published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(teacherRow), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "staff_mfa_status") return reply(r, 400, { error: "invalid_request" }); // B10 gate read (a server without MFA); not a write
    if (body.action === "withdrawal_summary" || body.action === "list_withdrawal_cases") return reply(r, 200, staffMfaOffBody(body.action)); // TM8 silent reads of the Owner queue; not writes
    calls.push(body);
    return reply(r, 200, body.action === "review_content" ? { receipt: { revision: 1, decision: body.decision }, snapshotSynced: undefined } : { receipt: { item_id: body.itemId, seq: body.seq } });
  });
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /Fictional lesson/ }).click();
  // CL3: the Owner sees what the teacher declared for Chút, and that safety labels are the teacher's word; incomplete labels do not block review
  await expect(page.getByTestId("labels-summary")).toContainText("Nhãn giảng viên khai");
  await expect(page.getByTestId("labels-owner-safety")).toContainText("Hãy xem video đối chiếu trước khi duyệt");
  await expect(page.getByTestId("labels-owner-missing")).toContainText("Bạn vẫn duyệt được");
  await declare(page);
  await page.getByRole("button", { name: "Ghi kết quả duyệt" }).click();
  await expect(page.getByText("Ghi chú gửi tác giả là bắt buộc khi yêu cầu sửa.")).toBeVisible();
  expect(calls).toHaveLength(0);
  await page.getByLabel("Ghi chú gửi tác giả", { exact: true }).fill("Hãy rút gọn phần mô tả xuống hai câu.");
  await page.getByRole("button", { name: "Ghi kết quả duyệt" }).click();
  await expect(page.getByText("Đã ghi kết quả duyệt và lịch sử.", { exact: false })).toBeVisible();
  expect(calls.map(c => c.action)).toEqual(["review_content", "save_author_note"]);
  expect(calls[0]).toMatchObject({ itemId: teacherRow.item_id, seq: 1, decision: "changes_requested" });
  expect(calls[1]).toMatchObject({ itemId: teacherRow.item_id, seq: 1, note: "Hãy rút gọn phần mô tả xuống hai câu." });
});

// S1 (board G, Owner 28/11): a teacher groups own lessons into a free course in three steps; the learner count is honest.
const approvedLesson = lessonRow({ item_id: "video-2222222222222222", title: "Bài đã duyệt", status: "submitted", review: { decision: "approved", revision: 1 }, approved_seq: 1 });
const waitingLesson = lessonRow({ item_id: "video-3333333333333333", title: "Bài chờ duyệt", status: "submitted", review: { decision: "pending", revision: 0 } });

test("a free course is made in four steps from the teacher's own lessons, with an honest learner count, and saved as course_group", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson, waitingLesson] });
    if (body.action === "read_content") return reply(r, 200, { version: version(row({ item_id: "group-dddddddddddddddd", kind: "course_group", title: "Buổi sáng nhẹ", seq: 1, status: "submitted" }), { summary: "Cho người mới", lessonIds: [waitingLesson.item_id, approvedLesson.item_id] }), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: "group-dddddddddddddddd", seq: 1, status: body.action === "submit_content" ? "submitted" : "draft" } });
  });
  await page.getByRole("button", { name: "Khóa học của tôi", exact: true }).click();
  await page.getByRole("button", { name: "Tạo khóa mới" }).click();
  const form = page.getByRole("form", { name: "Soạn khóa miễn phí" });
  await expect(form.locator("[aria-current=step]")).toContainText("Loại và tên");
  await expect(form.getByText("Lớp nhóm trực tuyến")).toBeVisible();                            // the two coming types are shown, never selectable
  await expect(form.locator('.tw-type.is-soon[aria-disabled="true"]')).toHaveCount(2);
  await form.getByRole("button", { name: /^Tiếp: / }).click();                                   // step 1 needs a name and a description
  await expect(page.getByRole("alert").filter({ hasText: "Khóa cần tên và mô tả." })).toBeVisible();
  await form.getByLabel("Tên khóa").fill("Buổi sáng nhẹ");
  await form.getByLabel("Mô tả: khóa dành cho ai, học được gì").fill("Cho người mới");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await expect(form.locator("[aria-current=step]")).toContainText("Chọn và sắp bài");
  await form.getByRole("button", { name: /^Tiếp: / }).click();                                   // step 2 needs at least one lesson
  await expect(page.getByRole("alert").filter({ hasText: "Chọn ít nhất một bài video của bạn." })).toBeVisible();
  await expect(form.getByText("Bài chờ duyệt (Đã gửi, chờ Owner duyệt)")).toBeVisible();     // each lesson shows its status
  await form.getByRole("checkbox", { name: /Bài đã duyệt/ }).check();
  await form.getByRole("checkbox", { name: /Bài chờ duyệt/ }).check();
  await form.getByRole("button", { name: "Đưa “Bài chờ duyệt” lên" }).click();
  await expect(form.getByRole("list", { name: "Thứ tự bài trong khóa" }).getByRole("listitem").first()).toContainText("Bài chờ duyệt");
  await expect(form.getByTestId("course-approved-count")).toContainText("1/2 bài đã được Owner duyệt");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  const preview = form.getByRole("region", { name: "Xem trước khóa như học viên thấy" });
  await expect(preview).toContainText("Buổi sáng nhẹ");
  await expect(preview).toContainText("Giảng viên: Giảng viên Thử");
  await expect(preview.getByRole("listitem").first()).toContainText("chưa hiện với học viên cho tới khi bài được duyệt");
  await expect(preview.getByRole("listitem").nth(1)).not.toContainText("chưa hiện");
  await form.getByRole("button", { name: "← Quay lại" }).click();
  await expect(form.locator("[aria-current=step]")).toContainText("Chọn và sắp bài");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  expect(writes).toHaveLength(0);
  await form.getByRole("radio", { name: /^Gửi Owner xem/ }).check();
  await form.getByRole("button", { name: "Gửi Owner xem", exact: true }).click();
  await expect(page.getByText("Đã lưu và gửi cho Owner duyệt.")).toBeVisible();
  expect(writes.map(w => w.action)).toEqual(["save_content", "submit_content"]);
  expect(writes[0]).toMatchObject({ itemId: null, kind: "course_group", title: "Buổi sáng nhẹ", expectedSeq: 0, payload: { summary: "Cho người mới", lessonIds: [waitingLesson.item_id, approvedLesson.item_id] } });
  expect(Object.keys(writes[0].payload).sort()).toEqual(["lessonIds", "summary"]);          // no benefit/caution wording from the teacher
  const detail = page.getByRole("article", { name: "Khóa · Buổi sáng nhẹ" });
  await expect(detail.getByTestId("course-approved-count")).toContainText("1/2 bài đã được Owner duyệt");
  await expect(detail.getByRole("list", { name: "Bài trong khóa" })).toContainText("Bài đã duyệt (Đã được Owner duyệt)");
});

// E1 (Owner 30/11): a teacher writes the benefits and cautions of their own course; they are sent as unreviewed, kept when the
// course is edited, shown back in the detail, and bounded the same way the server bounds them.
test("a teacher writes, keeps and edits the benefits and cautions of a course; they are always sent as unreviewed", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  const course = row({ item_id: "group-dddddddddddddddd", kind: "course_group", title: "Buổi sáng nhẹ", seq: 1, status: "draft" });
  const saved = { summary: "Cho người mới", lessonIds: [approvedLesson.item_id], guidance: { reviewed: false, benefits: ["Dễ thở hơn", "Thư giãn vai"], cautions: ["Dừng khi đau"] } };
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson, course] });
    if (body.action === "read_content") return reply(r, 200, { version: version(course, saved), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: "group-dddddddddddddddd", seq: 2, status: "draft" } });
  });
  await page.getByRole("button", { name: "Khóa học của tôi", exact: true }).click();
  await page.getByRole("list", { name: "Khóa của tôi" }).getByRole("button", { name: /Buổi sáng nhẹ/ }).click();
  const detail = page.getByRole("article", { name: "Khóa · Buổi sáng nhẹ" });
  await expect(detail.getByTestId("course-guidance-detail")).toContainText("Dễ thở hơn");
  await expect(detail.getByTestId("course-guidance-detail")).toContainText("Dừng khi đau");
  await detail.getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  const form = page.getByRole("form", { name: "Soạn khóa miễn phí" });
  await expect(form.getByLabel(/^Lợi ích của khóa/)).toHaveValue("Dễ thở hơn\nThư giãn vai");   // loaded back, not dropped
  await expect(form.getByLabel(/^Lưu ý khi tập/)).toHaveValue("Dừng khi đau");
  await form.getByLabel(/^Lưu ý khi tập/).fill("Dừng khi đau\n\n  Hỏi bác sĩ nếu đang mang thai  ");
  await form.getByLabel(/^Lợi ích của khóa/).fill(Array.from({ length: 9 }, (_, n) => `Ý ${n + 1}`).join("\n"));
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Lợi ích: tối đa 8 dòng." })).toBeVisible();   // bounded like the server
  expect(writes).toHaveLength(0);
  await form.getByLabel(/^Lợi ích của khóa/).fill("Dễ thở hơn\nThư giãn vai\nNgủ ngon hơn");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await expect(form.getByTestId("course-guidance-preview")).toContainText("Ngủ ngon hơn");
  await form.getByRole("button", { name: /^Tiếp: / }).click();
  await form.getByRole("radio", { name: /^Lưu nháp/ }).check();
  await form.getByRole("button", { name: "Lưu nháp", exact: true }).click();
  await expect(page.getByText("Đã lưu phiên bản mới (nháp).", { exact: false })).toBeVisible();
  expect(writes[0]).toMatchObject({ action: "save_content", itemId: course.item_id, kind: "course_group", expectedSeq: 1,
    payload: { summary: "Cho người mới", lessonIds: [approvedLesson.item_id], guidance: { reviewed: false, benefits: ["Dễ thở hơn", "Thư giãn vai", "Ngủ ngon hơn"], cautions: ["Dừng khi đau", "Hỏi bác sĩ nếu đang mang thai"] } } });
  expect(writes.some(w => w.action === "submit_content")).toBe(false);
});

test("a lesson offers 'Tạo khóa với bài này', and a course cannot be started without any lesson", async ({ page }) => {
  let items: unknown[] = [];
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items });
    if (body.action === "read_content") return reply(r, 200, { version: version(approvedLesson, lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    return reply(r, 400, { error: "unexpected" });
  });
  await page.getByRole("button", { name: "Khóa học của tôi", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tạo khóa mới" })).toBeDisabled();
  await expect(page.getByText("Cần có ít nhất một bài video trước khi tạo khóa.")).toBeVisible();
  items = [approvedLesson, waitingLesson];
  await page.reload();
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  await page.getByRole("list", { name: "Bài của tôi" }).getByRole("button", { name: /Bài đã duyệt/ }).click();
  await page.getByRole("button", { name: "Tạo khóa với bài này" }).click();
  await expect(page.getByRole("button", { name: "Khóa học của tôi", exact: true })).toHaveAttribute("aria-current", "page");   // the shortcut opens the course view
  const form = page.getByRole("form", { name: "Soạn khóa miễn phí" });
  await form.getByLabel("Tên khóa").fill("Khóa thử");
  await form.getByLabel("Mô tả: khóa dành cho ai, học được gì").fill("Mô tả");
  await form.getByLabel("Mô tả: khóa dành cho ai, học được gì").press("Enter");   // Enter in a textarea adds a line, never saves
  await form.getByLabel("Tên khóa").press("Enter");                                // Enter moves to the next step, never saves early
  await expect(form.locator("[aria-current=step]")).toContainText("Chọn và sắp bài");
  await expect(form.getByRole("checkbox", { name: /Bài đã duyệt/ })).toBeChecked();
  await expect(form.getByRole("checkbox", { name: /Bài chờ duyệt/ })).not.toBeChecked();
  await expect(form.getByTestId("course-approved-count")).toContainText("1/1 bài đã được Owner duyệt");
});

// W1 (Owner 28/11). A session that is about to expire makes supabase-js refresh the token (a new session object) on load, on
// the 30-second ticker and whenever the tab becomes visible again. That once reset the workspace and lost what was typed.
const refreshing = () => ({ ...auth, expires_in: 20, expires_at: Math.floor(Date.now() / 1000) + 20 });
async function refreshTokens(page: Page) {
  let count = 0;
  await page.route("**/auth/v1/token**", route => { count++; const fresh = refreshing(); return reply(route, 200, { ...fresh, access_token: `fictional-${owner}-${count}`, refresh_token: `fictional-refresh-${count}` }); });
  return () => count;
}
const hideAndShow = (page: Page) => page.evaluate(() => {
  for (const state of ["hidden", "visible"]) { Object.defineProperty(document, "visibilityState", { value: state, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }
});

test("switching browser tabs or refreshing the session keeps a half-written lesson and does not reload the workspace", async ({ page }) => {
  test.setTimeout(120000);
  const reads: string[] = [];
  const refreshes = await refreshTokens(page);
  await openTeacher(page, (r, body) => { reads.push(body.action); return body.action === "list_content" ? reply(r, 200, { role: "teacher", items: [] }) : reply(r, 400, { error: "unexpected" }); }, undefined, refreshing());
  await page.getByRole("button", { name: "Soạn bài mới" }).click();
  const form = lessonForm(page);
  await form.getByLabel("Dán link YouTube của bạn").fill("AAAAAAAAAAA");
  await form.getByLabel("Thời lượng (phút:giây)").fill("1:00");
  await nextStep(page);
  await form.getByLabel("Tên bài", { exact: true }).fill("Bài đang viết dở");
  await form.getByLabel("Tóm tắt", { exact: true }).fill("Chưa lưu, đang gõ");
  const before = refreshes(), lists = reads.filter(a => a === "list_content").length;
  await hideAndShow(page);
  await expect.poll(refreshes, { timeout: 45000 }).toBeGreaterThan(before);                     // the token really was refreshed (30-second ticker)
  await hideAndShow(page);
  await page.waitForTimeout(500);
  await expect(form.getByLabel("Tên bài", { exact: true })).toHaveValue("Bài đang viết dở");
  await expect(form.getByLabel("Tóm tắt", { exact: true })).toHaveValue("Chưa lưu, đang gõ");
  expect(reads.filter(a => a === "list_content").length).toBe(lists);                         // no reload of the list
  await page.getByRole("button", { name: "Kịch bản nháp", exact: true }).click();                 // another section and back keeps the form too
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  await expect(form.getByLabel("Tên bài", { exact: true })).toHaveValue("Bài đang viết dở");
});

test("the Owner's half-written MCY content survives a session refresh and a tab switch", async ({ page }) => {
  test.setTimeout(120000);
  const refreshes = await refreshTokens(page);
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), refreshing());
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); if (body.action === "read_ai") return reply(route, 200, ownerPayload); if (body.action === "read_tracking" || body.action === "teacher_roster") return reply(route, 400, { error: "invalid_request" }); if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] }); return body.action === "list_content" ? reply(route, 200, { role: "owner", items: rows }) : reply(route, 400, { error: "unexpected" }); });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Nội dung", exact: true }).click();
  await page.getByRole("button", { name: "Soạn nội dung MCY" }).click();
  const form = page.getByRole("form", { name: "Soạn nội dung MCY" });
  await form.getByLabel("Tiêu đề", { exact: true }).fill("Nội dung đang soạn");
  const before = refreshes();
  await hideAndShow(page);
  await expect.poll(refreshes, { timeout: 45000 }).toBeGreaterThan(before);
  await page.waitForTimeout(500);
  await expect(form.getByLabel("Tiêu đề", { exact: true })).toHaveValue("Nội dung đang soạn");
});

const shownLesson = lessonRow({ item_id: "video-4444444444444444", title: "Bài đang hiện", status: "submitted", review: { decision: "approved", revision: 1 }, approved_seq: 1 });
const draftLesson = lessonRow({ item_id: "video-5555555555555555", title: "Bài nháp", status: "draft" });
const mixed = [shownLesson, waitingLesson, draftLesson];
const mixedHandler = (r: Route, body: Record<string, any>) => {
  if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: mixed });
  if (body.action === "read_content") return reply(r, 200, { version: version(mixed.find(m => m.item_id === body.itemId) ?? shownLesson, lessonPayload), published: false });
  if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
  return reply(r, 400, { error: "unexpected" });
};

test("an opened lesson shows beside the list on a wide screen and above it on a narrow one, never below", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openTeacher(page, mixedHandler);
  const list = page.getByRole("list", { name: "Bài của tôi" });
  await list.getByRole("button", { name: /Bài nháp/ }).click();
  const detail = page.getByRole("article", { name: "Bài · Bài nháp" });
  await expect(detail).toBeVisible();
  let [l, d] = [await list.boundingBox(), await detail.boundingBox()];
  expect(d!.x).toBeGreaterThan(l!.x + l!.width - 1);                                            // beside
  expect(d!.y).toBeLessThan(l!.y + l!.height);
  await page.setViewportSize({ width: 390, height: 844 });
  await list.getByRole("button", { name: /Bài chờ duyệt/ }).click();
  const narrow = page.getByRole("article", { name: "Bài · Bài chờ duyệt" });
  await expect(narrow).toBeInViewport();
  [l, d] = [await list.boundingBox(), await narrow.boundingBox()];
  expect(d!.y + d!.height).toBeLessThanOrEqual(l!.y + 1);                                       // above the list
});

test("the list has Duyệt and Trên app columns, a status filter, and says 'Chưa rõ' when the server has no tracking", async ({ page }) => {
  await openTeacher(page, mixedHandler);
  const list = page.getByRole("list", { name: "Bài của tôi" });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("listitem").filter({ hasText: "Bài đang hiện" })).toContainText("Đã duyệt");
  for (const item of await list.getByRole("listitem").all()) await expect(item).toContainText("Chưa rõ");   // never guessed as shown
  await page.getByLabel("Lọc theo trạng thái").selectOption({ label: "Chờ duyệt" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Bài chờ duyệt");
  await page.getByLabel("Lọc theo trạng thái").selectOption({ label: "Nháp" });
  await expect(list).toContainText("Bài nháp");
  await page.getByLabel("Lọc theo trạng thái").selectOption({ label: "Tất cả" });
  await list.getByRole("button", { name: /Bài đang hiện/ }).click();
  const detail = page.getByRole("article", { name: "Bài · Bài đang hiện" });
  await detail.getByRole("button", { name: "Theo dõi", exact: true }).click();
  await expect(detail.getByTestId("tracking-unavailable")).toContainText("Không đoán");
});

test("with tracking, the Theo dõi tab and view show what learners see, the holding courses and the history without the reviewer", async ({ page }) => {
  const tracking = [
    { item_id: shownLesson.item_id, kind: "video_lesson", shown_seq: 1, on_app: true, history: [{ event: "review", decision: "approved", seq: 1, at: "2026-11-20T03:00:00Z" }, { event: "submit", seq: 1, at: "2026-11-19T03:00:00Z" }],
      courses: [{ item_id: "group-eeeeeeeeeeeeeeee", title: "Khóa sáng", own: true, shown: true }, { item_id: "group-ffffffffffffffff", title: "Nhóm của MCY", own: false, shown: true }] },
    { item_id: waitingLesson.item_id, kind: "video_lesson", shown_seq: null, on_app: false, history: [{ event: "submit", seq: 1, at: "2026-11-21T03:00:00Z" }], courses: [] },
    { item_id: draftLesson.item_id, kind: "video_lesson", shown_seq: null, on_app: false, history: [], courses: [] },
  ];
  await openTeacher(page, mixedHandler, tracking);
  const list = page.getByRole("list", { name: "Bài của tôi" });
  await expect(list.getByRole("listitem").filter({ hasText: "Bài đang hiện" })).toContainText("Đang hiện · bản 1");
  await expect(list.getByRole("listitem").filter({ hasText: "Bài nháp" })).toContainText("Chưa hiện");
  await list.getByRole("button", { name: /Bài đang hiện/ }).click();
  const detail = page.getByRole("article", { name: "Bài · Bài đang hiện" });
  await detail.getByRole("button", { name: "Theo dõi", exact: true }).click();
  await expect(detail.getByTestId("tracking-shown")).toContainText("phiên bản 1");
  await expect(detail.getByRole("list", { name: "Khóa chứa bài này" })).toContainText("Khóa sáng · khóa của bạn · đang hiện");
  await expect(detail.getByRole("list", { name: "Khóa chứa bài này" })).toContainText("Nhóm của MCY · khóa của MCY");
  await expect(detail.getByRole("list", { name: "Lịch sử gửi và duyệt" }).getByRole("listitem").first()).toContainText("Owner: đã duyệt · phiên bản 1");
  await page.getByRole("navigation", { name: "Chức năng giáo viên" }).getByRole("button", { name: "Theo dõi", exact: true }).click();
  const table = page.getByRole("table", { name: "Theo dõi bài và khóa" });
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("row").filter({ hasText: "Bài nháp" })).toContainText("Chưa gửi");
  await table.getByRole("button", { name: "Bài chờ duyệt" }).click();                         // opens the lesson on its Theo dõi tab
  await expect(page.getByRole("article", { name: "Bài · Bài chờ duyệt" }).getByRole("button", { name: "Theo dõi", exact: true })).toHaveAttribute("aria-pressed", "true");
});

// Owner 28/11, sharing option A: comment only. Fictional rows; UI evidence, not role or staging evidence.
const teacherId = "33333333-3333-4333-8333-333333333333";
test("the Owner invites a teacher to comment on an MCY item, sees the comments and withdraws; no review or edit right is sent", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  let shares: unknown[] = [];
  await setup(page, (r, body) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(mcyRow, { summary: "Fictional group summary", lessonIds: [teacherRow.item_id] }), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "share_read") return reply(r, 200, { shareable: true, shares, eligible: [{ user_id: teacherId, label: "Giảng viên Thử" }], notes: shares.length ? [{ seq: 1, note: "Nên thêm lưu ý cho người đau lưng.", at: "2026-11-28T03:00:00Z", label: "Giảng viên Thử" }] : [] });
    if (body.action === "share_set") { shares = body.active ? [{ reviewer_id: teacherId, label: "Giảng viên Thử", expires_at: "2026-12-05T03:00:00Z" }] : []; return reply(r, 200, { receipt: { item_id: body.itemId, reviewer_id: teacherId, active: body.active, unchanged: false } }); }
    return reply(r, 400, { error: "unexpected" });
  });
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /Fictional group/ }).click();
  const section = page.getByRole("region", { name: "Mời giảng viên góp ý" });
  await expect(section).toContainText("không sửa, không duyệt");
  await expect(section.getByRole("button", { name: "Mời góp ý" })).toBeDisabled();
  await section.getByLabel("Giảng viên được mời").selectOption(teacherId);
  await section.getByLabel("Thời hạn lời mời").selectOption("14");
  await section.getByRole("button", { name: "Mời góp ý" }).click();
  await expect(page.getByText("Đã mời góp ý trong 14 ngày", { exact: false })).toBeVisible();
  expect(calls.find(c => c.action === "share_set")).toEqual({ action: "share_set", itemId: mcyRow.item_id, reviewerId: teacherId, active: true, expiresInDays: 14 });
  await expect(section.getByRole("list", { name: "Đang được mời" })).toContainText("Giảng viên Thử · đến 05/12");
  await expect(section.getByLabel("Góp ý của giảng viên")).toContainText("Nên thêm lưu ý cho người đau lưng.");
  await section.getByRole("button", { name: "Thu hồi" }).click();
  await expect(page.getByText("Đã thu hồi lời mời", { exact: false })).toBeVisible();
  const sets = calls.filter(c => c.action === "share_set");
  expect(sets[sets.length - 1]).toMatchObject({ active: false });
  expect(calls.some(c => ["review_content", "save_content", "set_visibility"].includes(c.action))).toBe(false);
});

test("a teacher item never offers sharing, and an older server without sharing shows no share section", async ({ page }) => {
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    if (body.action === "read_content") return reply(r, 200, { version: version(body.itemId === mcyRow.item_id ? mcyRow : teacherRow, body.itemId === mcyRow.item_id ? { summary: "Fictional group summary", lessonIds: [] } : lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    return reply(r, 400, { error: "invalid_request" });
  });
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  await list.getByRole("button", { name: /Fictional group/ }).click();
  await expect(page.getByRole("article", { name: "Đánh giá · Fictional group" })).toBeVisible();
  await list.getByRole("button", { name: /Fictional lesson/ }).click();
  await expect(page.getByRole("article", { name: "Đánh giá · Fictional lesson" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Mời giảng viên góp ý" })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("standardising old MCY lessons shows title guesses as suggestions and saves new versions one by one, stopping at the first refusal", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  const legacy = [
    { item_id: "video-mcy1111111111111", seq: 1, title: "Thả lỏng cổ vai", payload: { ...lessonPayload, youtubeId: "BBBBBBBBBBB", captionsVerified: false } },
    { item_id: "video-mcy2222222222222", seq: 1, title: "Bài hư cấu hai", payload: { ...lessonPayload, youtubeId: "CCCCCCCCCCC", tags: ["cũ"] } },
    { item_id: "video-mcy3333333333333", seq: 2, title: "Bài hư cấu ba", payload: { ...lessonPayload, youtubeId: "DDDDDDDDDDD" } },
  ];
  await setup(page, (r, body) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    if (body.action === "legacy_lessons") return reply(r, 200, { items: legacy });
    if (body.action === "save_content") return body.itemId === legacy[2].item_id ? reply(r, 409, { error: "content_conflict" }) : reply(r, 200, { receipt: { item_id: body.itemId, seq: body.expectedSeq + 1 }, published: false });
    if (body.action === "submit_content") return reply(r, 200, { receipt: { item_id: body.itemId, seq: body.expectedSeq }, published: false });
    return reply(r, 400, { error: "unexpected" });
  });
  await page.getByRole("button", { name: "Chuẩn hoá bài cũ" }).click();
  const panel = page.getByRole("region", { name: "Chuẩn hoá bài video cũ" });
  await expect(panel).toContainText("gợi ý đoán từ tên bài");
  await expect(panel.getByRole("button", { name: "Lưu và gửi duyệt 0 bài" })).toBeDisabled();
  await panel.getByLabel("Thẻ của Bài hư cấu hai").fill("lưng, nhẹ nhàng");
  await panel.getByLabel(/Chọn tất cả/).check();
  await panel.getByRole("button", { name: "Lưu và gửi duyệt 3 bài" }).click();
  expect(calls.filter(c => c.action === "save_content")).toHaveLength(0);              // nothing is written before the confirmation
  await page.getByRole("alertdialog", { name: "Xác nhận chuẩn hoá" }).getByRole("button", { name: "Xác nhận" }).click();
  await expect(page.getByText("Đã tạo 2/3 phiên bản mới.", { exact: false })).toBeVisible();
  const saves = calls.filter(c => c.action === "save_content");
  expect(saves.map(c => [c.itemId, c.expectedSeq])).toEqual([[legacy[0].item_id, 1], [legacy[1].item_id, 1], [legacy[2].item_id, 2]]);
  expect(saves[0].payload).toMatchObject({ youtubeId: "BBBBBBBBBBB", captionsVerified: false });
  expect(Array.isArray(saves[0].payload.areas)).toBe(true);
  expect(saves[1].payload.tags).toEqual(["lưng", "nhẹ nhàng"]);
  expect(calls.filter(c => c.action === "submit_content").map(c => [c.itemId, c.expectedSeq])).toEqual([[legacy[0].item_id, 2], [legacy[1].item_id, 2]]);
  expect(calls.some(c => c.action === "review_content" || c.action === "set_visibility")).toBe(false);
});

test("a teacher reads an MCY lesson they were invited to and sends a comment on the latest version only", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  let notes: unknown[] = [];
  await openTeacher(page, (r, body) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    if (body.action === "shared_list") return reply(r, 200, { items: [{ item_id: "video-mcy1111111111111", kind: "video_lesson", expires_at: "2026-12-05T03:00:00Z", seq: 3, title: "Thả lỏng cổ vai", payload: { ...lessonPayload, youtubeId: "BBBBBBBBBBB" }, notes }] });
    if (body.action === "share_note") { notes = [{ seq: body.seq, note: body.note, at: "2026-11-28T04:00:00Z" }]; return reply(r, 200, { receipt: { item_id: body.itemId, seq: body.seq } }); }
    return reply(r, 400, { error: "invalid_request" });
  });
  await page.getByRole("button", { name: "Duyệt nội dung được giao", exact: true }).click();
  const panel = page.getByRole("region", { name: "Bài MCY được mời góp ý" });
  await expect(panel).toContainText("Bạn chỉ xem và góp ý. Owner quyết định");
  const item = panel.getByRole("article", { name: "Góp ý · Thả lỏng cổ vai" });
  await expect(item).toContainText("Phiên bản 3 · lời mời đến 05/12");
  await expect(item.getByRole("link", { name: "Xem trên YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=BBBBBBBBBBB");
  await expect(item.getByRole("button", { name: /Sửa|Duyệt|Lưu/ })).toHaveCount(0);
  await item.getByLabel("Góp ý cho Thả lỏng cổ vai").fill("  Nên nói chậm hơn ở phút đầu.  ");
  await item.getByRole("button", { name: "Gửi góp ý" }).click();
  await expect(panel.getByText("Đã gửi góp ý cho Owner.")).toBeVisible();
  expect(calls.find(c => c.action === "share_note")).toEqual({ action: "share_note", itemId: "video-mcy1111111111111", seq: 3, note: "Nên nói chậm hơn ở phút đầu." });
  await expect(item.getByLabel("Góp ý bạn đã gửi")).toContainText("Nên nói chậm hơn ở phút đầu.");
});

// E2/E3 (Owner 30/11): a teacher edits the text and the order or blocks of a reading unit they own; images and fixed fields stay.
const readingUnit = () => ({
  unitId: "mcy.pose.test", revision: "r1", locale: "vi-VN", title: "Bài đọc thử", intro: "Mở đầu cũ.", stopGuidance: "Đau hoặc choáng thì dừng.",
  learningObjectives: ["Nhìn phần nền"], prerequisites: [], preparation: ["Thảm phẳng"], readTimeNote: "Ước lượng.", productionStatus: "media_draft", blockers: ["Chờ duyệt."],
  steps: [
    { id: "step-1", order: 1, title: "Bước một", body: "Nội dung một.", entry: "Vào một", exit: "Ra một", mediaIds: ["img-1"] },
    { id: "step-2", order: 2, title: "Bước hai", body: "Nội dung hai.", entry: "", exit: "" },
  ],
  media: [{ id: "img-1", stepId: "step-1", status: "draft_present", sha256: "a".repeat(64), mime: "image/webp", width: 100, height: 100, alt: "Mô tả ảnh một.", caption: "Chú thích." }],
});
test("a teacher edits a reading unit's text and steps; images and fixed fields stay, and the edit warns that a new version needs approval", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  const reading = row({ item_id: "reading-testtesttest", kind: "reading_unit", title: "Bài đọc thử", seq: 1, status: "submitted", review: { decision: "approved", revision: 1 } });
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson, reading] });
    if (body.action === "read_content") return reply(r, 200, { version: version(reading, readingUnit()), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [{ seq: 1, note: "Hãy làm rõ phần dừng.", at: "2026-11-09T01:00:00Z" }] });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: "reading-testtesttest", seq: 2, status: body.action === "submit_content" ? "submitted" : "draft" } });
  });
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  const list = page.getByRole("list", { name: "Bài đọc của tôi" });
  await expect(list.getByRole("listitem")).toHaveCount(1);                               // only reading units; never the video lesson
  await list.getByRole("button", { name: /Bài đọc thử/ }).click();
  const detail = page.getByRole("article", { name: "Bài đọc · Bài đọc thử" });
  await expect(detail).toContainText("Bước một");
  await detail.getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  const editor = page.getByTestId("reading-editor");
  await expect(editor.getByTestId("edit-approved-note")).toContainText("bản đã duyệt đang hiện vẫn giữ nguyên");
  await expect(editor.getByTestId("owner-note-in-editor")).toContainText("Hãy làm rõ phần dừng.");
  await expect(editor.getByTestId("reading-changes")).toContainText("Chưa có thay đổi");
  await expect(editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" })).toBeDisabled();
  // text, order and number of steps
  await editor.getByLabel("Tên bài").fill("Bài đọc thử (sửa)");
  await editor.getByTestId("reading-step-1").getByLabel("Nội dung").fill("Nội dung một đã viết lại.");
  await editor.getByRole("button", { name: "Đưa bước 2 lên trên" }).click();
  await editor.getByRole("button", { name: "Thêm bước" }).click();
  const third = editor.getByTestId("reading-step-3");
  await third.getByLabel("Tên bước").fill("Bước thêm");
  await third.getByLabel("Nội dung").fill("Bước viết thêm, chưa có ảnh.");
  await expect(editor.getByTestId("reading-changes")).toContainText("thêm 1 bước");
  await expect(editor.getByTestId("reading-changes")).toContainText("thứ tự bước");
  // the step that kept its image says so; reordering does not detach it
  await expect(editor.getByTestId("reading-step-2")).toContainText("Có 1 ảnh đi cùng bước này");
  // a link in learner text is refused locally, before anything is sent
  await third.getByLabel("Nội dung").fill("Xem https://example.com");
  await editor.getByRole("button", { name: "Lưu nháp" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "không chứa đường link" })).toBeVisible();
  expect(writes).toHaveLength(0);
  await third.getByLabel("Nội dung").fill("Bước viết thêm, chưa có ảnh.");
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(page.getByText("Đã lưu và gửi cho Owner duyệt.")).toBeVisible();
  const save = writes.find(w => w.action === "save_content")!;
  expect([save.kind, save.itemId, save.expectedSeq, save.title]).toEqual(["reading_unit", "reading-testtesttest", 1, "Bài đọc thử (sửa)"]);
  const before = readingUnit();
  expect(save.payload.steps.map((s: any) => [s.id, s.order])).toEqual([["step-2", 1], ["step-1", 2], ["step-3", 3]]);
  expect(save.payload.steps[1].body).toBe("Nội dung một đã viết lại.");
  expect(save.payload.media).toEqual(before.media);                                       // images untouched
  expect(save.payload.steps[1].mediaIds).toEqual(["img-1"]);                              // the image follows its step
  expect(save.payload.steps[1].entry).toBe("Vào một");                                    // fixed fields untouched
  expect(["unitId", "revision", "locale", "readTimeNote", "productionStatus", "blockers"].every(k => JSON.stringify(save.payload[k]) === JSON.stringify((before as any)[k]))).toBe(true);
  expect(save.payload.steps[2]).toEqual({ id: "step-3", order: 3, title: "Bước thêm", body: "Bước viết thêm, chưa có ảnh." });
  expect(writes.some(w => w.action === "submit_content" && w.expectedSeq === 2)).toBe(true);
});

test("editing an approved lesson warns that the new version needs approval again, and shows the Owner's latest request", async ({ page }) => {
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson] });
    if (body.action === "read_content") return reply(r, 200, { version: version(approvedLesson, lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [{ seq: 1, note: "Thêm một câu về nhịp thở.", at: "2026-11-09T01:00:00Z" }, { seq: 1, note: "Ghi chú cũ hơn.", at: "2026-11-08T01:00:00Z" }] });
    return reply(r, 400, { error: "unexpected" });
  });
  await page.getByRole("list", { name: "Bài của tôi" }).getByRole("button", { name: /Bài đã duyệt/ }).click();
  await page.getByRole("article", { name: "Bài · Bài đã duyệt" }).getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  await expect(lessonForm(page)).toBeVisible();
  await expect(page.getByTestId("edit-approved-note")).toContainText("cần Owner duyệt và bật hiển thị lại");
  await expect(page.getByTestId("edit-approved-note")).toContainText("bản đã duyệt đang hiện vẫn giữ nguyên");
  await expect(page.getByTestId("owner-note-in-editor")).toContainText("Thêm một câu về nhịp thở.");
});

// Board BD-5 (Owner 26/12): a teacher writes a new reading lesson and drops drafts that were never sent.
const newId1 = "reading-0123456789abcdef";
const readingState = { allowed: true, author_name: "Giảng viên Thử", count: 0, limit: 30 };
test("a teacher writes a new reading lesson: what is missing is said, a lost answer keeps the text, and the retry reuses the same request", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  let made: Record<string, any> | null = null, failOnce = true;
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: made ? [made] : [] });
    if (body.action === "read_content") return reply(r, 200, { version: version(made!, readingUnit()), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    writes.push(body);
    if (body.action === "create_reading_unit" && failOnce) { failOnce = false; return reply(r, 503, { error: "upstream" }); }
    made = row({ item_id: newId1, kind: "reading_unit", title: "Thở chậm khi ngồi ghế", status: body.action === "submit_content" ? "submitted" : "draft" });
    return reply(r, 200, { receipt: { item_id: newId1, seq: 1, status: body.action === "submit_content" ? "submitted" : "draft" } });
  }, undefined, auth, readingState);
  await page.setViewportSize({ width: 390, height: 844 });                                // a narrow phone
  // beside the video button, on the page that opens first
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  const editor = page.getByTestId("reading-editor");
  await expect(editor.getByRole("heading", { name: "Bài đọc mới" })).toBeVisible();
  await expect(editor.getByTestId("reading-author")).toContainText("Giảng viên Thử");
  await editor.getByRole("button", { name: "Lưu nháp" }).click();
  const issue = editor.getByRole("alert");
  await expect(issue).toContainText("Chưa lưu được");
  for (const line of ["Bài chưa có tên.", "Hãy thêm dấu hiệu dừng", "Cần ít nhất một bước có tên và nội dung."]) await expect(issue).toContainText(line);
  await editor.getByLabel("Tên bài").fill("Thở chậm khi ngồi ghế");
  await editor.getByLabel(/^Dấu hiệu dừng/).fill("Đau hoặc choáng thì dừng.");
  await editor.getByTestId("reading-step-1").getByLabel("Tên bước").fill("Ngồi vững trên ghế");
  await editor.getByTestId("reading-step-1").getByLabel("Nội dung").fill("Xem www.example.com");
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(editor.getByRole("alert")).toContainText("Chữ chưa hợp lệ ở “Bước 1 · Nội dung”");
  await expect(editor.getByTestId("reading-step-1").getByLabel("Nội dung")).toHaveAttribute("aria-invalid", "true");
  expect(writes).toHaveLength(0);
  await editor.getByTestId("reading-step-1").getByLabel("Nội dung").fill("Đặt hai bàn chân chạm sàn.");
  await editor.getByRole("button", { name: "+ Thêm bước" }).click();                      // left empty: dropped when saved
  // iOS zooms on focus under 16px; nothing is wider than a narrow phone (INC-005)
  const sizes = await editor.locator("input, textarea").evaluateAll(all => all.map(el => [Number.parseFloat(getComputedStyle(el).fontSize), el.getBoundingClientRect().right]));
  expect(sizes.length).toBeGreaterThanOrEqual(10);
  expect(sizes.filter(([size, right]) => size < 16 || right > 390)).toEqual([]);
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(editor.getByRole("alert")).toContainText("Chưa gửi được");
  await expect(editor.getByRole("alert")).toContainText("Chữ bạn đã gõ vẫn còn trên màn.");
  await expect(editor.getByLabel("Tên bài")).toHaveValue("Thở chậm khi ngồi ghế");
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(page.getByText("Đã gửi Owner duyệt. Bài chưa hiện cho học viên.")).toBeVisible();
  const creates = writes.filter(w => w.action === "create_reading_unit");
  expect(creates).toHaveLength(2);
  expect(creates[1].requestId).toBe(creates[0].requestId);
  expect(creates[1].payload).toEqual({ title: "Thở chậm khi ngồi ghế", stopGuidance: "Đau hoặc choáng thì dừng.", steps: [{ id: "step-1", order: 1, title: "Ngồi vững trên ghế", body: "Đặt hai bàn chân chạm sàn." }] });
  expect(writes.at(-1)).toEqual({ action: "submit_content", itemId: newId1, expectedSeq: 1 });
});

test("typed text of a new reading lesson survives other pages and \"Đóng\"; an already sent answer is not called a draft", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  let lose = true;
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson] });
    if (body.action === "read_content") return reply(r, 200, { version: version(approvedLesson, lessonPayload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    writes.push(body);
    if (lose) { lose = false; return reply(r, 503, { error: "upstream" }); }
    return reply(r, 200, { receipt: { item_id: newId1, seq: 1, status: "submitted", unchanged: true } });
  }, undefined, auth, readingState);
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  const editor = page.getByTestId("reading-editor");
  const title = editor.getByLabel("Tên bài");
  await title.fill("Thở chậm khi ngồi ghế");
  await editor.getByLabel(/^Dấu hiệu dừng/).fill("Đau thì dừng.");
  await editor.getByTestId("reading-step-1").getByLabel("Tên bước").fill("Ngồi vững");
  await editor.getByTestId("reading-step-1").getByLabel("Nội dung").fill("Chạm sàn.");
  // to the video page, open a lesson there, and back
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  await page.getByRole("list", { name: "Bài của tôi" }).getByRole("button", { name: /Bài đã duyệt/ }).click();
  await expect(page.getByRole("article", { name: "Bài · Bài đã duyệt" })).toBeVisible();
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await expect(title).toHaveValue("Thở chậm khi ngồi ghế");
  await expect(editor.getByTestId("reading-step-1").getByLabel("Nội dung")).toHaveValue("Chạm sàn.");
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();         // the answer is lost
  await expect(editor.getByRole("alert")).toContainText("Chữ bạn đã gõ vẫn còn trên màn.");
  await editor.getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByText("Chữ bạn đã gõ được giữ tới khi tải lại trang")).toBeVisible();
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  await expect(title).toHaveValue("Thở chậm khi ngồi ghế");
  await editor.getByRole("button", { name: "Lưu nháp" }).click();
  await expect(page.getByText("Đã gửi Owner duyệt. Bài chưa hiện cho học viên.")).toBeVisible();
  expect(writes.map(w => w.action)).toEqual(["create_reading_unit", "create_reading_unit"]);
  expect(writes[1].requestId).toBe(writes[0].requestId);
  // saved: the next new lesson starts empty
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  await expect(title).toHaveValue("");
});

test("without permission to write new reading lessons the button stays hidden and the page says so", async ({ page }) => {
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [approvedLesson] });
    return reply(r, 400, { error: "unexpected" });
  }, undefined, auth, { allowed: false });
  await expect(page.getByRole("button", { name: "Soạn bài mới" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bài đọc mới" })).toHaveCount(0);
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await expect(page.getByText("Bạn không tạo bài đọc mới ở đây.")).toBeVisible();
});

test("dropping a draft asks first with the safe choice focused, names what goes, and never claims a removal it cannot see", async ({ page }) => {
  const fresh = row({ item_id: "reading-aaaaaaaaaaaaaaaa", kind: "reading_unit", title: "Ngồi yên năm phút", status: "draft" });
  const over = row({ item_id: "reading-bbbbbbbbbbbbbbbb", kind: "reading_unit", title: "Vai nhẹ", status: "draft", seq: 4, approved_seq: 3 });
  const later = row({ item_id: "reading-cccccccccccccccc", kind: "reading_unit", title: "Cổ thư giãn", status: "draft", seq: 3, approved_seq: 1 });
  const writes: Record<string, any>[] = [];
  let items = [fresh, over, later], lose = true;
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items });
    writes.push(body);
    if (lose) { lose = false; return reply(r, 503, { error: "upstream" }); }
    items = items.filter(x => x.item_id !== body.itemId);
    return reply(r, 200, { receipt: { item_id: body.itemId, removed_versions: 1, item_removed: true, latest_seq: 0 } });
  }, undefined, auth, { ...readingState, sent: { [over.item_id]: 3, [later.item_id]: 2 }, shown: { [later.item_id]: 1 } });
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await page.getByRole("button", { name: "Bỏ bản nháp 4 · Vai nhẹ" }).click();
  await expect(page.getByRole("dialog")).toContainText("Chỉ bản 4 bị xóa. Bản 3 đã gửi Owner giữ nguyên.");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Giữ lại" })).toBeFocused();
  await page.keyboard.press("Escape");
  // approved 1, sent 2, draft 3: only the draft goes, and the sent one is named
  await page.getByRole("button", { name: "Bỏ bản nháp 3 · Cổ thư giãn" }).click();
  await expect(page.getByRole("dialog")).toContainText("Chỉ bản 3 bị xóa. Bản 2 đã gửi Owner giữ nguyên.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Bỏ nháp · Ngồi yên năm phút" }).click();
  const dialog = page.getByRole("dialog", { name: "Bỏ bản nháp “Ngồi yên năm phút”?" });
  await expect(dialog).toContainText("Bài sẽ bị xóa khỏi hệ thống. Không khôi phục được.");
  await dialog.getByRole("button", { name: "Bỏ nháp" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Chưa xóa được. Chưa mất gì cả." })).toBeVisible();
  await page.getByRole("button", { name: "Bỏ nháp · Ngồi yên năm phút" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bỏ nháp" }).click();
  await expect(page.getByText("Đã bỏ nháp. Đã xóa 1 bài.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Bỏ nháp · Ngồi yên năm phút" })).toHaveCount(0);
  expect(writes).toEqual([{ action: "discard_draft", itemId: fresh.item_id, expectedSeq: 1 }, { action: "discard_draft", itemId: fresh.item_id, expectedSeq: 1 }]);
});

// Board BD-6 (Owner 26/12): a teacher adds pictures to a reading lesson. Storage and the server are fixtures; the picture is made
// in the test browser, so the shrinking and re-encoding are the real ones.
const imageState = { ...readingState, images: true };
const teacherUuid = owner;
const uuidAt = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const uploaded = (n: number) => ({ id: `up-${uuidAt(n).replaceAll("-", "")}`, path: `reading/${teacherUuid}/${uuidAt(n)}`, sha256: hash(String(n)), mime: "image/jpeg", width: 1600, height: 1200 });
async function drawnJpeg(page: Page) {
  const data = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 2000; c.height = 1500; const x = c.getContext("2d")!; x.fillStyle = "#7a8f70"; x.fillRect(0, 0, 2000, 1500); x.fillStyle = "#f7f4eb"; x.beginPath(); x.arc(1000, 750, 420, 0, Math.PI * 2); x.fill(); return c.toDataURL("image/jpeg", 0.9); });
  return Buffer.from(data.split(",")[1], "base64");
}
// The image actions of the Edge function, one upload slot after another.
async function imageServer(page: Page, options: { failFirstPut?: boolean; holdPut?: boolean } = {}) {
  const seen: { begins: number[]; puts: string[]; finishes: string[] } = { begins: [], puts: [], finishes: [] };
  let slot = 0, failPut = options.failFirstPut === true;
  await page.route("https://mcy-playwright.invalid/storage/v1/object/upload/sign/**", async route => {
    seen.puts.push(new URL(route.request().url()).pathname);
    if (options.holdPut) return;                                        // never answers: the upload stays on its way
    if (failPut) { failPut = false; return reply(route, 500, { message: "fixture" }); }
    return reply(route, 200, { Key: "teacher-private/fixture" });
  });
  const answer = (route: Route, body: Record<string, any>) => {
    if (body.action === "reading_image_begin") { slot++; seen.begins.push(body.size); return reply(route, 200, { id: uuidAt(slot), path: uploaded(slot).path, token: "fixture-token", bucket: "teacher-private" }); }
    if (body.action === "reading_image_finish") { seen.finishes.push(body.imageId); return reply(route, 200, { image: uploaded(Number(body.imageId[0])) }); }
    return null;
  };
  return { seen, answer };
}

test("a teacher adds pictures to a new lesson: wrong file and lost upload are explained, sending asks for description, type and rights", async ({ page }) => {
  test.setTimeout(120000);
  const server = await imageServer(page, { failFirstPut: true });
  const writes: Record<string, any>[] = [];
  await openTeacher(page, (r, body) => {
    const image = server.answer(r, body);
    if (image) return image;
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "read_content") return reply(r, 400, { error: "content_item_not_found" });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: newId1, seq: 1, status: body.action === "submit_content" ? "submitted" : "draft" } });
  }, undefined, auth, imageState);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  const editor = page.getByTestId("reading-editor");
  await editor.getByLabel("Tên bài").fill("Thở chậm khi ngồi ghế");
  await editor.getByLabel(/^Dấu hiệu dừng/).fill("Đau hoặc choáng thì dừng.");
  const step = editor.getByTestId("reading-step-1");
  await step.getByLabel("Tên bước").fill("Ngồi vững trên ghế");
  await step.getByLabel("Nội dung").fill("Đặt hai bàn chân chạm sàn.");
  const images = step.getByTestId("step-images-1");
  await expect(images).toContainText("Hình của bước 1 (0 / 4)");
  const add = images.getByLabel("Thêm hình cho bước 1");

  await add.setInputFiles({ name: "giay-to.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 fixture") });
  await expect(images.getByRole("alert")).toContainText("Hình chưa dùng được");
  await expect(images.getByRole("alert")).toContainText("Chỉ nhận ảnh JPEG hoặc WebP. Hình bạn chọn là PDF.");
  expect(server.seen.begins).toEqual([]);
  await images.getByRole("button", { name: "Bỏ thông báo về giay-to.pdf" }).click();

  const jpeg = await drawnJpeg(page);
  await add.setInputFiles({ name: "ngoi-ghe.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await expect(images.getByRole("alert")).toContainText("Tải lên chưa xong");
  await expect(images.getByRole("alert")).toContainText("Chữ đã gõ vẫn còn.");
  await images.getByRole("button", { name: "Thử lại" }).click();
  const card = images.getByRole("group", { name: "Hình 1 của bước 1" });
  await expect(card).toBeVisible();
  await expect(images).toContainText("Hình của bước 1 (1 / 4)");
  await expect(card.locator("img")).toHaveAttribute("src", /^blob:/);
  expect(server.seen.begins.every(size => size > 0 && size <= 409600)).toBe(true);
  expect(server.seen.finishes).toHaveLength(1);

  // saving a draft does not ask for the description; sending does
  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(editor.getByRole("alert").filter({ hasText: "Chưa gửi được" })).toContainText("Hình 1 ở bước 1 chưa có mô tả.");
  await expect(card.getByLabel(/^Mô tả hình/)).toHaveAttribute("aria-invalid", "true");
  expect(writes).toHaveLength(0);
  const described = "Người ngồi thẳng trên ghế, hai bàn chân chạm sàn.";
  await card.getByLabel(/^Mô tả hình/).fill(described);
  await expect(card).toContainText(`${described.length} / 600`);
  // iOS zooms the page on focus below 16px (INC-005): the two new text fields must not.
  const sizes = await card.locator('textarea, input:not([type="radio"]):not([type="checkbox"])').evaluateAll(fields => fields.map(field => parseFloat(getComputedStyle(field).fontSize)));
  expect(sizes).toHaveLength(2);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  await card.getByLabel("Ảnh chụp").check();
  await card.getByLabel(/^Tôi có quyền dùng hình này/).check();
  await expect(editor.getByRole("alert")).toHaveCount(0);

  // iOS zooms on focus under 16px, small targets are hard to tap, and nothing is wider than a narrow phone
  const typed = await editor.locator("input:not([type=radio]):not([type=checkbox]):not([type=file]), textarea").evaluateAll(all => all.map(el => [Number.parseFloat(getComputedStyle(el).fontSize), el.getBoundingClientRect().right]));
  expect(typed.filter(([size, right]) => size < 16 || right > 390)).toEqual([]);
  const targets = await images.locator("button, .tw-image-add, .tw-image-kind label, .tw-image-rights").evaluateAll(all => all.map(el => el.getBoundingClientRect().height));
  expect(targets.filter(height => height < 43.5)).toEqual([]);
  await page.screenshot({ path: "test-results/bd6-teacher-step.png", fullPage: true });

  await editor.getByRole("button", { name: "Lưu và gửi Owner duyệt" }).click();
  await expect(page.getByText("Đã gửi Owner duyệt. Bài chưa hiện cho học viên.")).toBeVisible();
  const payload = writes.find(w => w.action === "create_reading_unit")!.payload;
  expect(payload.steps[0].mediaIds).toEqual([uploaded(2).id]);                          // the retry takes a fresh slot
  expect(payload.media).toEqual([{ ...uploaded(2), stepId: "step-1", status: "draft_present", source: "upload", alt: described, caption: "", kind: "photo", rights: true }]);
});

test("an upload on its way keeps the text editable, holds saving, survives another page and can be cancelled", async ({ page }) => {
  const server = await imageServer(page, { holdPut: true });
  await openTeacher(page, (r, body) => {
    const image = server.answer(r, body);
    if (image) return image;
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [] });
    return reply(r, 400, { error: "unexpected" });
  }, undefined, auth, imageState);
  await page.getByRole("button", { name: "Bài đọc mới", exact: true }).click();
  const editor = page.getByTestId("reading-editor");
  const images = editor.getByTestId("step-images-1");
  await images.getByLabel("Thêm hình cho bước 1").setInputFiles({ name: "ngoi-ghe.jpg", mimeType: "image/jpeg", buffer: await drawnJpeg(page) });
  await expect(images.getByRole("status")).toContainText("Đang tải lên. Bạn vẫn soạn chữ tiếp được.");
  await expect(editor.getByRole("button", { name: "Lưu nháp" })).toBeDisabled();
  await editor.getByLabel("Tên bài").fill("Đang soạn");
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await expect(images.getByRole("status")).toContainText("ngoi-ghe.jpg");
  await images.getByRole("button", { name: "Hủy tải" }).click();
  await expect(images.getByRole("status")).toHaveCount(0);
  await expect(editor.getByRole("button", { name: "Lưu nháp" })).toBeEnabled();
  expect(server.seen.finishes).toEqual([]);
  // Removing a step takes its unfinished upload with it, so saving is never blocked by a button that is gone.
  await editor.getByRole("button", { name: "+ Thêm bước" }).click();
  await editor.getByTestId("step-images-2").getByLabel("Thêm hình cho bước 2").setInputFiles({ name: "hai.jpg", mimeType: "image/jpeg", buffer: await drawnJpeg(page) });
  await expect(editor.getByRole("button", { name: "Lưu nháp" })).toBeDisabled();
  await editor.getByRole("button", { name: "Bỏ bước 2" }).click();
  await expect(editor.getByRole("button", { name: "Lưu nháp" })).toBeEnabled();
});

test("a saved lesson's pictures show through short links; they can be reordered and removed, and nothing shows with the switch off", async ({ page }) => {
  const writes: Record<string, any>[] = [];
  const lesson = row({ item_id: newId1, kind: "reading_unit", title: "Bài có hình", seq: 2, status: "draft" });
  const media = [1, 2].map(n => ({ ...uploaded(n), stepId: "step-1", status: "draft_present", source: "upload", alt: `Mô tả hình số ${n} đủ dài`, caption: "", kind: n === 2 ? "ai" : "drawing", rights: true }));
  const payload = { unitId: newId1, revision: "r1", locale: "vi-VN", title: "Bài có hình", stopGuidance: "Đau thì dừng.", steps: [{ id: "step-1", order: 1, title: "Ngồi vững", body: "Chạm sàn.", mediaIds: media.map(m => m.id) }], media };
  let picture = Buffer.alloc(0);
  await page.route("https://mcy-playwright.invalid/storage/v1/object/sign/**", route => route.fulfill({ status: 200, contentType: "image/jpeg", body: picture }));
  let switched = true;
  await openTeacher(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "teacher", items: [lesson] });
    if (body.action === "read_content") return reply(r, 200, { version: version(lesson, payload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "reading_image_urls") return switched ? reply(r, 200, { expiresIn: 300, urls: Object.fromEntries(media.map(m => [m.id, `https://mcy-playwright.invalid/storage/v1/object/sign/teacher-private/${m.path}?token=fixture`])) }) : reply(r, 503, { error: "reading_image_storage_unavailable" });
    writes.push(body);
    return reply(r, 200, { receipt: { item_id: newId1, seq: 3, status: "draft" } });
  }, undefined, auth, imageState);
  picture = await drawnJpeg(page);
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await page.getByRole("list", { name: "Bài đọc của tôi" }).getByRole("button", { name: /^Bài có hình/ }).click();
  const detail = page.getByRole("article", { name: "Bài đọc · Bài có hình" });
  await expect(detail.locator("figure img")).toHaveCount(2);
  await expect(detail).toContainText("Hình 2 · AI");
  await expect(detail).toContainText("Giảng viên xác nhận quyền dùng: có");
  await expect(detail).toContainText("Bạn sửa được chữ, thứ tự các bước và hình bạn tải lên.");
  await page.screenshot({ path: "test-results/bd6-teacher-detail.png", fullPage: true });
  await detail.getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  const images = page.getByTestId("step-images-1");
  await expect(images.locator("img")).toHaveCount(2);
  await page.getByTestId("reading-step-1").screenshot({ path: "test-results/bd6-teacher-wide.png" });
  await images.getByRole("button", { name: "Đưa hình 2 của bước 1 lên trên" }).click();
  await expect(page.getByTestId("reading-changes")).toContainText("hình ở bước “Ngồi vững”");
  await images.getByRole("button", { name: "Bỏ hình 2 của bước 1" }).click();
  await page.getByTestId("reading-editor").getByRole("button", { name: "Lưu nháp" }).click();
  await expect(page.getByText("Đã lưu phiên bản mới (nháp).")).toBeVisible();
  const saved = writes.find(w => w.action === "save_content")!.payload;
  expect(saved.steps[0].mediaIds).toEqual([media[1].id]);
  expect(saved.media).toEqual([media[1]]);
  // switch off: the pictures already in the lesson stay editable, no new one can be added
  switched = false;
  await page.unroute(endpoint);
  await page.route(endpoint, route => { const body = route.request().postDataJSON(); if (body.action === "reading_new_state") return reply(route, 200, { ...imageState, images: false }); if (body.action === "list_content") return reply(route, 200, { role: "teacher", items: [lesson] }); if (body.action === "read_content") return reply(route, 200, { version: version(lesson, payload), published: false }); if (body.action === "read_author_notes") return reply(route, 200, { notes: [] }); return reply(route, 400, { error: "invalid_request" }); });
  await page.reload();
  await page.getByRole("button", { name: "Bài đọc của tôi", exact: true }).click();
  await page.getByRole("list", { name: "Bài đọc của tôi" }).getByRole("button", { name: /^Bài có hình/ }).click();
  await detail.getByRole("button", { name: "Sửa (phiên bản mới)" }).click();
  await expect(images.getByRole("group", { name: "Hình 1 của bước 1" })).toBeVisible();
  await expect(images.getByLabel("Thêm hình cho bước 1")).toHaveCount(0);
});

test("the Owner sees a teacher's pictures with their description, type and rights before deciding", async ({ page }) => {
  const lesson = row({ item_id: newId1, kind: "reading_unit", title: "Bài có hình" });
  let signFails = true;
  const media = [1, 2].map(n => ({ ...uploaded(n), stepId: "step-1", status: "draft_present", source: "upload", alt: n === 1 ? "Người ngồi thẳng trên ghế, hai bàn chân chạm sàn." : "Hình vẽ luồng hơi đi vào và đi ra.", caption: "", kind: n === 2 ? "ai" : "photo", rights: true }));
  const payload = { unitId: newId1, revision: "r1", locale: "vi-VN", title: "Bài có hình", stopGuidance: "Đau thì dừng.", steps: [{ id: "step-1", order: 1, title: "Ngồi vững trên ghế", body: "Chạm sàn.", mediaIds: media.map(m => m.id) }], media };
  let picture = Buffer.alloc(0);
  const asked: Record<string, any>[] = [];
  await page.route("https://mcy-playwright.invalid/storage/v1/object/sign/**", route => route.fulfill({ status: 200, contentType: "image/jpeg", body: picture }));
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: [lesson] });
    if (body.action === "read_content") return reply(r, 200, { version: version(lesson, payload), published: false });
    if (body.action === "read_author_notes") return reply(r, 200, { notes: [] });
    if (body.action === "reading_image_urls" && signFails) { asked.push(body); return reply(r, 503, { error: "image_store_unavailable" }); }
    if (body.action === "reading_image_urls") { asked.push(body); return reply(r, 200, { expiresIn: 300, urls: Object.fromEntries(media.map(m => [m.id, `https://mcy-playwright.invalid/storage/v1/object/sign/teacher-private/${m.path}?token=fixture`])) }); }
    return reply(r, 400, { error: "invalid_request" });
  });
  picture = await drawnJpeg(page);
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByRole("button", { name: /^Bài có hình/ }).click();
  const seen = page.getByRole("region", { name: "Xem như học viên thấy" });
  // Pictures that did not load cannot be approved; asking for changes is still possible.
  const form = page.getByRole("form", { name: "Phiếu duyệt" });
  await expect(seen).toContainText("Hình chưa hiện.");
  await expect(form.getByRole("button", { name: "Ghi kết quả duyệt" })).toBeEnabled();
  await form.getByLabel("Quyết định").selectOption("approved");
  await expect(form).toContainText("Chưa xem được hết hình nên chưa duyệt được.");
  await expect(form.getByRole("button", { name: "Ghi kết quả duyệt" })).toBeDisabled();
  signFails = false;
  await seen.getByRole("button", { name: "Tải lại hình" }).click();
  await expect(seen.locator("figure img")).toHaveCount(2);
  await expect(form).not.toContainText("Chưa xem được hết hình");
  await expect(seen).toContainText("Mô tả: Người ngồi thẳng trên ghế");
  await expect(seen).toContainText("Hình 2 · AI");
  await expect(seen).toContainText("Loại: tạo bằng AI");
  await expect(seen).toContainText("Giảng viên xác nhận quyền dùng: có");
  await expect(seen).toContainText("đường dẫn hết hạn sau 5 phút");
  expect(asked[0]).toEqual({ action: "reading_image_urls", itemId: newId1, seq: 1 });
  await seen.screenshot({ path: "test-results/bd6-owner.png" });
});
