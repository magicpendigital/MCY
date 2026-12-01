import { expect, test, type Page, type Route } from "@playwright/test";
// Owner 29/11: bulk review of video lessons and courses with one declaration the Owner types. Each item still goes through the same `review_content`.
// Fictional Owner against the isolated .invalid backend; fixtures are UI evidence, not authentication, role or staging evidence. Nothing here approves anything real.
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

const mk = (id: string, title: string, patch: Record<string, unknown> = {}) => row({ item_id: id, title, content_hash: hash(id.slice(-1)), review: { decision: "pending", revision: 3 }, approved_seq: null, ...patch });
const v1 = mk("video-tttttttttttttta", "Bài giảng viên 1", { review: { decision: "pending", revision: 0 } });
const v2 = mk("video-tttttttttttttb", "Bài giảng viên 2", { review: { decision: "pending", revision: 1 } });
const v3 = mk("video-mcyyyyyyyyyyyyc", "Bài MCY 3", { author_kind: "mcy", author_label: null, review: { decision: "pending", revision: 2 } });
const course = mk("group-tttttttttttttd", "Khóa chờ duyệt", { kind: "course_group", review: { decision: "pending", revision: 0 } });
const draft = mk("video-tttttttttttttt1", "Nháp chưa gửi", { status: "draft" });
const approved = mk("video-tttttttttttttt2", "Bài đã duyệt", { review: { decision: "approved", revision: 1 }, approved_seq: 1 });
const fix = mk("video-tttttttttttttt3", "Bài cần sửa", { review: { decision: "changes_requested", revision: 1 } });
const reading = mk("reading-tttttttttttt4", "Bài đọc chờ", { kind: "reading_unit" });
const base = [v1, v2, v3, course, draft, approved, fix, reading];
const sectionName = "Duyệt hàng loạt bài video và khóa";
const declaration = { qualification: "Giáo viên yoga có chứng chỉ, tự duyệt phạm vi này.", basis: "Đã xem từng bài từ đầu đến cuối.", rights: "Nguồn video thuộc kênh của giảng viên." };

const bulkHandler = (calls: Record<string, any>[], opts: { refuseAt?: number; badReceiptAt?: number; list?: Record<string, any>[] } = {}) => {
  const decided = new Set<string>();
  const all = opts.list ?? base;
  return (r: Route, body: Record<string, any>) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", items: all.map(x => decided.has(x.item_id) ? { ...x, review: { decision: "approved", revision: x.review.revision + 1 }, approved_seq: x.seq } : x), published: false });
    if (body.action === "review_content") {
      const index = calls.filter(c => c.action === "review_content").length - 1;
      if (index === opts.refuseAt) return reply(r, 429, { error: "content_limit_reached" });
      const target = all.find(x => x.item_id === body.itemId)!;
      decided.add(body.itemId);
      return reply(r, 200, { receipt: { candidate_id: index === opts.badReceiptAt ? "video-someoneelse" : body.itemId, content_version: target.content_hash, revision: body.expectedRevision + 1 }, published: false, aiEnabled: false });
    }
    return reply(r, 400, { error: "unexpected" });
  };
};

async function fillDeclaration(page: Page, withExempt = false) {
  const section = page.getByRole("region", { name: sectionName });
  await section.getByLabel("Chuyên môn và phạm vi của người duyệt").fill(declaration.qualification);
  await section.getByLabel("Cơ sở duyệt nội dung").fill(declaration.basis);
  await section.getByLabel("Cơ sở bản quyền").fill(declaration.rights);
  const boxes = section.locator(".owner-review-checks label").filter(withExempt ? {} : { hasNotText: "không bắt buộc" }).locator("input");
  for (const box of await boxes.all()) await box.check();
}

test("only submitted, pending videos and courses are listed, videos before courses, and nothing is ticked beforehand", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, bulkHandler(calls));
  await expect(page.getByRole("region", { name: sectionName })).toHaveCount(0);                  // off until the Owner opts in
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  const section = page.getByRole("region", { name: sectionName });
  const items = section.getByRole("list", { name: "Mục đang chờ duyệt" }).getByRole("listitem");
  await expect(items).toHaveCount(4);
  await expect(items.nth(0)).toContainText("Bài giảng viên 1");                                   // sorted by title, videos first
  await expect(items.nth(2)).toContainText("Bài MCY 3");
  await expect(items.nth(3)).toContainText("Khóa chờ duyệt");
  for (const hidden of ["Nháp chưa gửi", "Bài đã duyệt", "Bài cần sửa", "Bài đọc chờ"]) await expect(section.getByText(hidden)).toHaveCount(0);
  await expect(section.getByLabel(/^Duyệt /).first()).not.toBeChecked();
  await expect(section.getByRole("button", { name: /Duyệt \d+ mục/ })).toBeDisabled();
  expect(calls.some(c => c.action === "review_content")).toBe(false);
  await page.getByRole("button", { name: "Chọn nhiều bài", exact: true }).click();               // the two modes never stay open together
  await expect(page.getByRole("region", { name: sectionName })).toHaveCount(0);
});

test("the Owner types the declaration and the count again; then every item gets its own review_content, videos first, nothing else is sent", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, bulkHandler(calls));
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  const section = page.getByRole("region", { name: sectionName });
  await section.getByLabel(/Chọn tất cả đang chờ/).check();
  const start = section.getByRole("button", { name: "Duyệt 4 mục đã chọn" });
  await expect(start).toBeDisabled();                                                             // no declaration yet
  await fillDeclaration(page);
  await start.click();
  expect(calls.filter(c => c.action === "review_content")).toHaveLength(0);                       // nothing is sent before the confirmation
  const dialog = page.getByRole("alertdialog", { name: "Xác nhận duyệt hàng loạt" });
  const confirm = dialog.getByRole("button", { name: "Xác nhận duyệt 4 mục" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Gõ lại số lượng/).fill("3");
  await expect(confirm).toBeDisabled();                                                           // a wrong number does not unlock it
  await dialog.getByLabel(/Gõ lại số lượng/).fill("4");
  await confirm.click();
  await expect(section.getByText("Đã ghi kết quả duyệt cho 4 mục", { exact: false })).toBeVisible();
  const reviews = calls.filter(c => c.action === "review_content");
  const order = [v1, v2, v3, course];
  expect(reviews.map(c => c.itemId)).toEqual(order.map(t => t.item_id));
  const exemptOff = { vietnameseAudioReady: false, actualDurationChecked: false };
  for (const [i, c] of reviews.entries()) {
    expect(c).toMatchObject({ action: "review_content", seq: 1, expectedRevision: order[i].review.revision, decision: "approved", qualification: declaration.qualification, reviewBasis: declaration.basis, rightsBasis: declaration.rights });
    expect(c.checklist).toMatchObject({ contentAccuracy: true, rightsConfirmed: true, expertiseConfirmed: true, ...exemptOff });
  }
  expect(calls.some(c => ["save_content", "submit_content", "set_visibility", "save_display"].includes(c.action))).toBe(false);
  await expect(section.getByText("Không có bài video hoặc khóa nào đang chờ duyệt.")).toBeVisible();   // the list was reloaded and the written items left it
});

test("the batch stops at the first refusal, keeps the reason on screen, says how many went through and never retries", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, bulkHandler(calls, { refuseAt: 2 }));                                         // the third review hits the 24-hour limit
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  const section = page.getByRole("region", { name: sectionName });
  await section.getByLabel(/Chọn tất cả đang chờ/).check();
  await fillDeclaration(page);
  await section.getByRole("button", { name: "Duyệt 4 mục đã chọn" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Xác nhận duyệt hàng loạt" });
  await dialog.getByLabel(/Gõ lại số lượng/).fill("4");
  await dialog.getByRole("button", { name: "Xác nhận duyệt 4 mục" }).click();
  await expect(section.getByText("Đã ghi 2/4 mục.", { exact: false })).toBeVisible();
  await expect(section).toContainText("Không tự thử lại");
  const notice = page.getByTestId("review-limit-notice");                                          // Owner 30/11: the limit is its own prominent notice, and it survives the list reload
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("50 lượt duyệt trong 24 giờ");
  await expect(notice).toContainText("không phải lỗi");
  await expect(notice).toContainText("24 giờ kể từ lúc ghi");
  expect(calls.filter(c => c.action === "review_content")).toHaveLength(3);                       // 2 written + the refused one, then nothing
  await page.waitForTimeout(400);
  expect(calls.filter(c => c.action === "review_content")).toHaveLength(3);
  await expect(section.getByRole("list", { name: "Mục đang chờ duyệt" }).getByRole("listitem")).toHaveCount(2);   // the two written items are gone, two remain
});

test("a receipt that names a different item stops the batch", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, bulkHandler(calls, { badReceiptAt: 1 }));
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  const section = page.getByRole("region", { name: sectionName });
  await section.getByLabel(/Chọn tất cả đang chờ/).check();
  await fillDeclaration(page, true);
  await section.getByRole("button", { name: "Duyệt 4 mục đã chọn" }).click();
  await page.getByRole("alertdialog", { name: "Xác nhận duyệt hàng loạt" }).getByLabel(/Gõ lại số lượng/).fill("4");
  await page.getByRole("button", { name: "Xác nhận duyệt 4 mục" }).click();
  await expect(section.getByText("biên nhận không khớp", { exact: false })).toBeVisible();
  expect(calls.filter(c => c.action === "review_content")).toHaveLength(2);
});

test("choosing more items than the 24-hour limit warns before anything is sent, and the declaration alone never starts a batch", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  const many = Array.from({ length: 51 }, (_, n) => mk(`video-many${String(n).padStart(11, "0")}`, `Bài thử ${String(n + 1).padStart(2, "0")}`, { content_hash: hash("e") }));
  await setup(page, bulkHandler(calls, { list: many }));
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  const section = page.getByRole("region", { name: sectionName });
  await fillDeclaration(page);
  await expect(section.getByRole("button", { name: /Duyệt \d+ mục/ })).toBeDisabled();           // declaration complete but nothing chosen
  await section.getByLabel(/Chọn tất cả đang chờ/).check();
  await expect(section.getByText("nhiều hơn 50 lượt duyệt tối đa mỗi 24 giờ", { exact: false })).toBeVisible();
  await page.waitForTimeout(300);
  expect(calls.some(c => c.action === "review_content")).toBe(false);
});
