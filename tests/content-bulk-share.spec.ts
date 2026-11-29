import { expect, test, type Page, type Route } from "@playwright/test";

// Owner 29/11: invite one teacher to comment on many MCY lessons at once. Each lesson still goes through the same `share_set`.
// Fictional Owner against the isolated .invalid backend; fixtures are UI evidence, not authentication, role or staging evidence.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const owner = "22222222-2222-4222-8222-222222222222";
const teacherId = "33333333-3333-4333-8333-333333333333";
const ownerPayload = { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" };
const auth = { access_token: `fictional-${owner}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: owner, aud: "authenticated", role: "authenticated", email: "owner@example.test", email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } };
const defaultDisplay = { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [], review_rules: Object.fromEntries(["video_lesson", "course_group", "reading_unit", "screen_text"].map(k => [k, { owner_self_review: true }])) };
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const hash = (c: string) => c.repeat(64);
const row = (patch: Record<string, unknown>) => ({ item_id: "video-aaaaaaaaaaaaaaaa", kind: "video_lesson", author_kind: "teacher", author_label: "Fictional teacher", seq: 1, content_hash: hash("a"), title: "Fictional lesson", status: "submitted", origin: "authored", updated_at: "2026-11-08T10:00:00Z", versions: 1, approved_seq: null, review: { decision: "pending", revision: 0 }, ...patch });
const lessonPayload = { youtubeId: "AAAAAAAAAAA", summary: "Fictional lesson summary", durationLabel: "0:43", orientation: "portrait" };
const teacherRow = row({});
const draftRow = row({ item_id: "video-bbbbbbbbbbbbbbbb", title: "Fictional draft", status: "draft", content_hash: hash("b") });
const groupRow = row({ item_id: "group-cccccccccccccccc", kind: "course_group", author_kind: "mcy", author_label: null, title: "Fictional group", content_hash: hash("c"), review: { decision: "approved", revision: 1 }, approved_seq: 1 });
const mcyLessons = [1, 2, 3].map(n => row({ item_id: `video-mcy${String(n).repeat(13)}`, author_kind: "mcy", author_label: null, title: `Bài MCY số ${n}`, content_hash: hash(String(n)), review: { decision: "approved", revision: 1 }, approved_seq: 1 }));
const rows = [teacherRow, draftRow, groupRow, ...mcyLessons];

async function setup(page: Page, handler: (route: Route, body: Record<string, any>) => Promise<unknown> | unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "read_ai") return reply(route, 200, ownerPayload);
    if (body.action === "read_tracking" || body.action === "teacher_roster") return reply(route, 400, { error: "invalid_request" });
    if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Nội dung", exact: true }).click();
}

const handler = (calls: Record<string, any>[], refuseAt = -1) => (r: Route, body: Record<string, any>) => {
  calls.push(body);
  if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
  if (body.action === "share_read") return reply(r, 200, { shareable: true, shares: [], eligible: [{ user_id: teacherId, label: "Giảng viên Thử" }], notes: [] });
  if (body.action === "share_set") {
    const index = calls.filter(c => c.action === "share_set").length - 1;
    if (index === refuseAt) return reply(r, 429, { error: "rate_limited" });
    return reply(r, 200, { receipt: { item_id: body.itemId, reviewer_id: teacherId, active: body.active, unchanged: false } });
  }
  return reply(r, 400, { error: "unexpected" });
};

test("pick many MCY lessons, choose one teacher, confirm once: every lesson gets the same comment-only invitation", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, handler(calls));
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  await expect(page.getByRole("region", { name: "Mời góp ý nhiều bài" })).toHaveCount(0);       // off until the Owner opts in
  await page.getByRole("button", { name: "Chọn nhiều bài", exact: true }).click();
  await expect(list.getByLabel("Chọn Fictional lesson")).toHaveCount(0);                         // a teacher's own lesson can never be picked
  await expect(list.getByLabel("Chọn Fictional draft")).toHaveCount(0);
  await page.getByLabel("Lọc theo loại").selectOption({ label: "Bài video" });
  await expect(page.getByText("Chọn tất cả đang lọc (0/3)")).toBeVisible();
  await page.getByLabel(/Chọn tất cả đang lọc/).check();
  await expect(page.getByText("Chọn tất cả đang lọc (3/3)")).toBeVisible();
  await list.getByLabel("Chọn Bài MCY số 2").uncheck();
  const section = page.getByRole("region", { name: "Mời góp ý nhiều bài" });
  await expect(section).toContainText("không sửa, không duyệt");
  await expect(section.getByRole("button", { name: "Mời góp ý 2 bài" })).toBeDisabled();       // no teacher chosen yet
  await section.getByLabel("Giảng viên được mời hàng loạt").selectOption(teacherId);
  await section.getByLabel("Thời hạn lời mời hàng loạt").selectOption("14");
  await section.getByRole("button", { name: "Mời góp ý 2 bài" }).click();
  expect(calls.filter(c => c.action === "share_set")).toHaveLength(0);                           // nothing is sent before the confirmation
  const dialog = page.getByRole("alertdialog", { name: "Xác nhận mời góp ý nhiều bài" });
  await expect(dialog).toContainText("Mời Giảng viên Thử góp ý 2 bài trong 14 ngày");
  await dialog.getByRole("button", { name: "Xác nhận mời" }).click();
  await expect(section.getByText("Đã mời Giảng viên Thử góp ý 2 bài trong 14 ngày", { exact: false })).toBeVisible();
  expect(calls.filter(c => c.action === "share_set")).toEqual([mcyLessons[0], mcyLessons[2]].map(l => ({ action: "share_set", itemId: l.item_id, reviewerId: teacherId, active: true, expiresInDays: 14 })));
  expect(calls.some(c => ["review_content", "save_content", "set_visibility", "submit_content"].includes(c.action))).toBe(false);
  await expect(list.getByLabel("Chọn Bài MCY số 1")).not.toBeChecked();                           // selection is cleared after a complete batch
});

test("the batch stops at the first refusal, says how many went through, and never retries", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, handler(calls, 2));                                                           // the third invitation is refused
  const list = page.getByRole("list", { name: "Danh sách nội dung" });
  await page.getByRole("button", { name: "Chọn nhiều bài", exact: true }).click();
  await page.getByLabel(/Chọn tất cả đang lọc/).check();                                          // 3 lessons + 1 course group
  const section = page.getByRole("region", { name: "Mời góp ý nhiều bài" });
  await section.getByLabel("Giảng viên được mời hàng loạt").selectOption(teacherId);
  await section.getByRole("button", { name: "Mời góp ý 4 bài" }).click();
  await page.getByRole("alertdialog", { name: "Xác nhận mời góp ý nhiều bài" }).getByRole("button", { name: "Xác nhận mời" }).click();
  await expect(section.getByText("Đã mời 2/4 bài.", { exact: false })).toBeVisible();
  await expect(section).toContainText("Không tự thử lại");
  expect(calls.filter(c => c.action === "share_set")).toHaveLength(3);                            // 2 sent + the refused one, then nothing more
  await page.waitForTimeout(400);
  expect(calls.filter(c => c.action === "share_set")).toHaveLength(3);
  await expect(list.getByLabel("Chọn Bài MCY số 1")).toBeChecked();                               // selection kept so the Owner sees what was chosen
});

test("with no active teacher or an older server, the Owner is told so and nothing can be sent", async ({ page }) => {
  await setup(page, (r, body) => {
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    return reply(r, 400, { error: "invalid_request" });                                           // an older server: share_read is unknown
  });
  await page.getByRole("button", { name: "Chọn nhiều bài", exact: true }).click();
  await page.getByRole("list", { name: "Danh sách nội dung" }).getByLabel("Chọn Bài MCY số 1").check();
  const section = page.getByRole("region", { name: "Mời góp ý nhiều bài" });
  await expect(section).toContainText("Chưa có giảng viên đang hoạt động để mời.");
  await expect(section.getByRole("button", { name: /Mời góp ý/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Thoát chọn nhiều", exact: true }).click();
  await expect(page.getByRole("region", { name: "Mời góp ý nhiều bài" })).toHaveCount(0);
});

test("standardising old lessons: the ticked lessons can also be shared with a teacher in one step, without saving or submitting anything", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  const legacy = [
    { item_id: "video-mcy1111111111111", seq: 1, title: "Thả lỏng cổ vai", payload: { ...lessonPayload, youtubeId: "BBBBBBBBBBB" } },
    { item_id: "video-mcy2222222222222", seq: 1, title: "Bài hư cấu hai", payload: { ...lessonPayload, youtubeId: "CCCCCCCCCCC" } },
    { item_id: "video-mcy3333333333333", seq: 2, title: "Bài hư cấu ba", payload: { ...lessonPayload, youtubeId: "DDDDDDDDDDD" } },
  ];
  await setup(page, (r, body) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: rows, published: false });
    if (body.action === "legacy_lessons") return reply(r, 200, { items: legacy });
    if (body.action === "share_read") return reply(r, 200, { shareable: true, shares: [], eligible: [{ user_id: teacherId, label: "Giảng viên Thử" }], notes: [] });
    if (body.action === "share_set") return reply(r, 200, { receipt: { item_id: body.itemId, reviewer_id: teacherId, active: true, unchanged: false } });
    return reply(r, 400, { error: "unexpected" });
  });
  await page.getByRole("button", { name: "Chuẩn hoá bài cũ" }).click();
  const panel = page.getByRole("region", { name: "Chuẩn hoá bài video cũ" });
  await expect(panel.getByRole("region", { name: "Mời góp ý nhiều bài" })).toHaveCount(0);        // nothing ticked yet
  await panel.getByLabel("Chọn Thả lỏng cổ vai").check();
  await panel.getByLabel("Chọn Bài hư cấu ba").check();
  const section = panel.getByRole("region", { name: "Mời góp ý nhiều bài" });
  await section.getByLabel("Giảng viên được mời hàng loạt").selectOption(teacherId);
  await section.getByRole("button", { name: "Mời góp ý 2 bài" }).click();
  await page.getByRole("alertdialog", { name: "Xác nhận mời góp ý nhiều bài" }).getByRole("button", { name: "Xác nhận mời" }).click();
  await expect(section.getByText("Đã mời Giảng viên Thử góp ý 2 bài trong 7 ngày", { exact: false })).toBeVisible();
  expect(calls.filter(c => c.action === "share_set").map(c => c.itemId)).toEqual([legacy[0].item_id, legacy[2].item_id]);
  expect(calls.some(c => ["save_content", "submit_content", "review_content", "set_visibility"].includes(c.action))).toBe(false);
});
