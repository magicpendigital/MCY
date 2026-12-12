import { expect, test, type Page, type Route } from "@playwright/test";

// Wave B, slice B1 (Owner 29/11) and fix B5 (Owner 1/12, save is send): "Hồ sơ của tôi" for a teacher and the Owner's review from
// the teacher list. Fictional accounts against the isolated .invalid backend. Fixtures are UI evidence: they prove what the pages
// send and show, not the role checks, the version rules or the audit, which the PGlite rehearsals cover. The dev server runs React
// StrictMode, so a read may repeat; the tests count writes, and only require that a read follows a write or a conflict.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const owner = "22222222-2222-4222-8222-222222222222";
const session = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const profile = (patch: Record<string, unknown> = {}) => ({ displayName: "Lan Thử", tagline: "Yoga nhẹ cho người bận rộn.", story: "Tôi dạy từ 2019.", style: "", suitedFor: "", cautions: "Dừng lại khi thấy đau.", yearsTeaching: 6, languages: ["vi"], expertise: ["gentle"], introVideoId: null, socialLinks: [], ...patch });
const version = (seq: number, decision: string, patch: Record<string, unknown> = {}) => ({ seq, decision, submitted_at: "2026-11-29T02:00:00Z", decided_at: decision === "pending" ? null : "2026-11-29T03:00:00Z", owner_note: null, content_hash: String(seq).repeat(64), ...patch });
const empty = { public_name: "Tên khi mời", draft: null, shown: null, pending: null, versions: [] };
// Fix B5: the checklist "Trang của bạn trên app học viên" reads profile_status (flags and counts only).
const pageStatus = (patch: { profile?: Record<string, unknown> } & Record<string, unknown> = {}) => ({
  public_name: "Tên khi mời", portrait: "none", certificates: { accepted: 0, pending: 0 }, verified: false, names_shown: true, live_courses: 0, page_live: false,
  ...patch,
  profile: { state: "none", seq: null, submitted_at: null, owner_note: null, has_shown: false, draft_complete: false, draft_unsent: false, ...(patch.profile ?? {}) },
});

async function openTeacher(page: Page, handler: (route: Route, body: Record<string, any>) => unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(teacher, "teacher@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/functions/v1/teacher-control-plane", route => reply(route, 404, { error: "not_available" }));
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    // LC1a: the sidebar "Thông báo" count reads notify_unread (covered by notifications-ui.spec.ts); answered as switched off here.
    if (body.action === "notify_unread") return reply(route, 404, { error: "live_classes_unavailable" });
    if (body.action === "list_content") return reply(route, 200, { role: "teacher", items: [] });
    if (body.action === "read_tracking" || body.action === "read_author_notes") return reply(route, 400, { error: "invalid_request" });
    // Slice B2 adds the certificate list below the profile; it is a read and is covered by teacher-certificates.spec.ts.
    if (body.action === "certificates_read") return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === "portrait_read") return reply(route, 200, { items: [] });
    // Slice C: the per-certificate public choice and the learner preview read it; the writes are covered by teacher-certificates-public.spec.ts.
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
  await expect(page.getByRole("heading", { name: "Học viên thấy gì về bạn" })).toBeVisible({ timeout: 30_000 });
}
const panel = (page: Page) => page.getByRole("region", { name: "Hồ sơ của tôi" });
const checklist = (page: Page) => page.getByRole("region", { name: "Trang của bạn trên app học viên" });
const reopen = async (page: Page) => {
  await page.getByRole("button", { name: "Bài video của tôi" }).click();
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
};

test("a new teacher writes a profile and one press of Lưu hồ sơ saves it and sends it to the Owner", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let state: Record<string, unknown> = empty;
  let status = pageStatus();
  await openTeacher(page, (route, body) => {
    sent.push(body);
    if (body.action === "profile_read") return reply(route, 200, state);
    if (body.action === "profile_status") return reply(route, 200, { status });
    if (body.action === "profile_save_send") {
      state = { ...empty, draft: { payload: body.payload, revision: 1 }, pending: version(1, "pending", { payload: body.payload }), versions: [version(1, "pending")] };
      status = pageStatus({ certificates: { accepted: 1, pending: 0 }, profile: { state: "pending", seq: 1, submitted_at: "2026-12-01T03:42:00Z", draft_complete: true } });
      return reply(route, 200, { receipt: { revision: 1, updated_at: "2026-12-01T03:42:00Z", seq: 1, sent: "sent" }, published: false });
    }
    return reply(route, 400, { error: "unexpected" });
  });
  const p = panel(page);
  const c = checklist(page);
  await expect(c.getByTestId("page-headline")).toHaveText("Chưa hiện · còn 3 việc");
  await expect(c.getByTestId("check-Hồ sơ")).toContainText("Cần tên hiển thị và một câu giới thiệu");
  await expect(c.getByTestId("check-Ảnh chân dung")).toContainText("Không bắt buộc");
  await expect(c.getByTestId("check-Khóa đang hiện")).toContainText("cần ít nhất một khóa Owner đã duyệt và bật");
  await expect(p.getByTestId("profile-name-note")).toContainText("Tên khi mời");
  await expect(p.getByRole("button", { name: "Gửi Owner duyệt" })).toHaveCount(0);
  await expect(p.getByRole("button", { name: "Lưu nháp" })).toHaveCount(0);
  await p.getByLabel("Tên hiển thị *").fill("  Lan   Thử ");
  await p.getByLabel("Một câu giới thiệu *").fill("Yoga nhẹ cho người bận rộn.");
  await p.getByLabel("Câu chuyện của bạn").fill("Yoga giúp chữa đau lưng.");
  await expect(p.getByTestId("profile-reminder")).toContainText("chữa");
  await p.getByRole("group", { name: "Chuyên môn" }).getByRole("button", { name: "Cho người ngồi văn phòng" }).click();
  await expect(p.getByRole("group", { name: "Chuyên môn" }).getByRole("button", { name: "Cho người ngồi văn phòng" })).toHaveAttribute("aria-pressed", "true");
  await p.getByLabel("Số năm dạy").fill("6");
  await p.getByLabel("Video giới thiệu (YouTube, không bắt buộc)").fill("https://youtu.be/AAAAAAAAAAA");
  await p.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(p.getByRole("status").filter({ hasText: "Đã lưu và gửi Owner. Học viên chưa thấy thay đổi." })).toBeVisible();
  await expect(c.getByTestId("check-Hồ sơ")).toContainText("đang chờ duyệt. Bạn không phải bấm gì thêm.");
  await expect(c.getByTestId("check-Chứng chỉ yoga")).toContainText("Owner đã nhận 1 chứng chỉ. Nhãn ✓ sẽ bật khi hồ sơ được duyệt.");
  await expect(c.getByTestId("check-Khóa đang hiện").getByRole("button", { name: "Mở Khóa học của tôi" })).toBeVisible();
  await expect(p.getByRole("region", { name: "Các bản đã gửi" })).toContainText("Bản 1");
  const writes = sent.filter(b => b.action !== "profile_read" && b.action !== "profile_status");
  expect(writes).toEqual([{ action: "profile_save_send", expectedRevision: 0, payload: { displayName: "Lan Thử", tagline: "Yoga nhẹ cho người bận rộn.", story: "Yoga giúp chữa đau lưng.",
    style: "", suitedFor: "", cautions: "", yearsTeaching: 6, languages: ["vi"], expertise: ["desk"], introVideoId: "AAAAAAAAAAA", socialLinks: [] } }]);
  const actions = sent.map(b => b.action);
  expect(actions.lastIndexOf("profile_status")).toBeGreaterThan(actions.indexOf("profile_save_send"));
  expect(sent.some(b => "actorId" in b || "actor_id" in b)).toBe(false);
});

test("the Owner's note, an incomplete save, the daily limit, and a conflict that reloads without claiming a save", async ({ page }) => {
  const sent: string[] = [];
  const answers = [
    { revision: 4, updated_at: "2026-12-01T03:00:00Z", sent: "incomplete" },
    { revision: 5, updated_at: "2026-12-01T03:01:00Z", sent: "limit_reached" },
  ];
  const note = "Bỏ chữ “chữa” trong câu chuyện.";
  const asked = { ...empty, draft: { payload: profile(), revision: 3 }, versions: [version(2, "changes_requested", { owner_note: note }), version(1, "approved")],
    shown: version(1, "approved", { payload: profile() }), public_name: "Lan Thử" };
  await openTeacher(page, (route, body) => {
    sent.push(body.action);
    if (body.action === "profile_read") return reply(route, 200, asked);
    if (body.action === "profile_status") return reply(route, 200, { status: pageStatus({ public_name: "Lan Thử",
      profile: { state: "changes_requested", seq: 2, owner_note: note, has_shown: true, draft_complete: true } }) });
    if (body.action === "profile_save_send") {
      const next = answers.shift();
      return next ? reply(route, 200, { receipt: next, published: false }) : reply(route, 409, { error: "profile_conflict" });
    }
    return reply(route, 400, { error: "unexpected" });
  });
  const p = panel(page);
  const c = checklist(page);
  await expect(c.getByTestId("check-Hồ sơ")).toContainText(`Owner yêu cầu sửa: “${note}”. Sửa rồi bấm Lưu hồ sơ là gửi lại.`);
  await expect(c.getByTestId("check-Hồ sơ")).toContainText("Cần sửa");
  await expect(p.getByLabel("Tên hiển thị *")).toHaveValue("Lan Thử");
  await p.getByLabel("Tên hiển thị *").fill("");
  await p.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(p.getByRole("status").filter({ hasText: "Đã lưu nháp. Thêm tên hiển thị và câu giới thiệu để gửi Owner." })).toBeVisible();
  await p.getByLabel("Tên hiển thị *").fill("Lan");
  await p.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(p.getByRole("status").filter({ hasText: "mai bấm Lưu hồ sơ để gửi tiếp" })).toBeVisible();
  await p.getByLabel("Tên hiển thị *").fill("Lan Thử Mới");
  await p.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(p.getByRole("alert").filter({ hasText: "vừa được lưu ở nơi khác" })).toBeVisible();
  await expect(p.getByRole("status").filter({ hasText: "Đã lưu" })).toHaveCount(0);
  expect(sent.filter(a => a !== "profile_read" && a !== "profile_status")).toEqual(["profile_save_send", "profile_save_send", "profile_save_send"]);
  await expect.poll(() => sent.lastIndexOf("profile_read")).toBeGreaterThan(sent.lastIndexOf("profile_save_send"));
});

test("approved without a shown course, then shown to learners; the courses button opens Khóa học của tôi", async ({ page }) => {
  let status = pageStatus({ public_name: "Lan Thử", portrait: "approved", certificates: { accepted: 1, pending: 0 }, verified: true,
    profile: { state: "approved", seq: 1, has_shown: true, draft_complete: true } });
  await openTeacher(page, (route, body) => {
    if (body.action === "profile_read") return reply(route, 200, { ...empty, public_name: "Lan Thử", draft: { payload: profile(), revision: 1 }, shown: version(1, "approved", { payload: profile() }), versions: [version(1, "approved")] });
    if (body.action === "profile_status") return reply(route, 200, { status });
    return reply(route, 400, { error: "unexpected" });
  });
  const c = checklist(page);
  await expect(c.getByTestId("page-headline")).toHaveText("Chưa hiện · còn 1 việc");
  await expect(c.getByTestId("check-Hồ sơ")).toContainText("Owner đã duyệt.");
  await expect(c.getByTestId("check-Chứng chỉ yoga")).toContainText("Nhãn ✓ đang bật.");
  await expect(c.getByTestId("check-Khóa đang hiện")).toContainText("Chưa có. Tên của bạn đã hiện trên bài, trang giảng viên mở khi có khóa đang hiện.");
  status = { ...status, live_courses: 2, page_live: true };
  await reopen(page);
  await expect(c.getByTestId("page-headline")).toHaveText("Đang hiện cho học viên");
  await expect(c.getByTestId("check-Khóa đang hiện")).toContainText("2 khóa có tên bạn đang hiện.");
  await expect(c.getByRole("button", { name: "Mở Khóa học của tôi" })).toHaveCount(0);
  status = { ...status, live_courses: 0, page_live: false };
  await reopen(page);
  await c.getByRole("button", { name: "Mở Khóa học của tôi" }).click();
  await expect(page.getByRole("button", { name: "Khóa học của tôi" })).toHaveAttribute("aria-current", "page");
});

test("the checklist says it is checking, then offers a retry when the status cannot be read", async ({ page }) => {
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  let failing = true;
  await openTeacher(page, async (route, body) => {
    if (body.action === "profile_read") return reply(route, 200, empty);
    if (body.action === "profile_status") {
      if (failing) { await gate; return reply(route, 503, { error: "unavailable" }); }
      return reply(route, 200, { status: pageStatus() });
    }
    return reply(route, 400, { error: "unexpected" });
  });
  const c = checklist(page);
  await expect(c.getByRole("status")).toHaveText("Đang kiểm…");
  release();
  await expect(c.getByRole("alert")).toHaveText("Chưa xem được trạng thái. Hồ sơ của bạn vẫn an toàn.");
  await expect(panel(page).getByLabel("Tên hiển thị *")).toBeEditable();
  failing = false;
  await c.getByRole("button", { name: "Thử lại" }).click();
  await expect(c.getByTestId("page-headline")).toHaveText("Chưa hiện · còn 3 việc");
});

test("the Owner sees the waiting badge, compares with the version in use, and decides; internal notes stay separate", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  const next = profile({ tagline: "Yoga nhẹ, cam kết hiệu quả.", expertise: ["gentle", "breath"] });
  let decided = false;
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.action === "teacher_roster") return reply(route, 200, { teachers: [{ user_id: teacher, label: "Lan Thử", email_masked: "t***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 }], invites: [] });
    if (body.action === "owner_profiles_pending") return reply(route, 200, { items: decided ? [] : [{ teacher_id: teacher, seq: 2, submitted_at: "2026-11-29T02:00:00Z" }] });
    if (body.action === "owner_profile_read") return reply(route, 200, { teacher_id: teacher, public_name: "Lan Thử", shown: version(1, "approved", { payload: profile() }),
      pending: decided ? null : version(2, "pending", { payload: next }), versions: [version(2, decided ? "approved" : "pending"), version(1, "approved")],
      internal: { owner_note: "", invite_reason: "", revision: 0, updated_at: null } });
    if (body.action === "owner_profile_status") return reply(route, 200, { status: pageStatus({ public_name: "Lan Thử", certificates: { accepted: 1, pending: 0 },
      profile: decided ? { state: "approved", seq: 2, has_shown: true, draft_complete: true } : { state: "pending", seq: 2, submitted_at: "2026-11-29T02:00:00Z", has_shown: true, draft_complete: true } }) });
    if (body.action === "owner_internal_save") return reply(route, 200, { receipt: { teacher_id: teacher, revision: 1 } });
    if (body.action === "owner_profile_decide") { decided = true; return reply(route, 200, { receipt: { teacher_id: teacher, seq: 2, decision: "approved" }, published: false }); }
    if (body.action === "read_ai") return reply(route, 200, { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" });
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Giảng viên", exact: true }).click();
  const roster = page.getByRole("region", { name: "Danh sách giảng viên" });
  await expect(roster).toContainText("Hồ sơ bản 2 chờ duyệt", { timeout: 30_000 });
  await roster.getByRole("button", { name: "Xem hồ sơ" }).click();
  const review = page.getByRole("region", { name: "Hồ sơ Lan Thử" });
  await expect(review).toContainText("Bản 2 chờ duyệt");
  await expect(review.getByTestId("review-reminder")).toContainText("cam kết");
  const ownerCheck = review.getByRole("region", { name: "Trang giảng viên trên app học viên" });
  await expect(ownerCheck.getByTestId("check-Hồ sơ")).toContainText("đang chờ duyệt.");
  await expect(ownerCheck.getByTestId("check-Hồ sơ")).not.toContainText("Bạn không phải bấm");
  await expect(ownerCheck.getByTestId("check-Khóa đang hiện")).toContainText("Chưa có khóa nào của giảng viên này đang hiện.");
  await expect(ownerCheck.getByRole("button", { name: "Mở Khóa học của tôi" })).toHaveCount(0);
  await expect(review.getByRole("row", { name: /Một câu giới thiệu · đã đổi/ })).toContainText("Yoga nhẹ, cam kết hiệu quả.");
  await expect(review.getByRole("row", { name: /Chuyên môn · đã đổi/ })).toContainText("Yoga nhẹ, Thở");
  await expect(review.getByRole("row", { name: /^Tên hiển thị/ })).not.toContainText("đã đổi");
  await expect(review.getByRole("button", { name: "Yêu cầu sửa" })).toBeDisabled();
  await review.getByLabel(/Ghi chú Owner/).fill("Mời vì dạy nhẹ nhàng.");
  await review.getByRole("button", { name: "Lưu ghi chú nội bộ" }).click();
  await expect(review.getByRole("status").filter({ hasText: "Đã lưu ghi chú nội bộ" })).toBeVisible();
  await review.getByRole("button", { name: "Duyệt bản 2" }).click();
  await expect(review.getByRole("status").filter({ hasText: "Đã duyệt bản 2" })).toBeVisible();
  await expect(review).toContainText("Không có bản nào chờ duyệt.");
  await expect(ownerCheck.getByTestId("check-Hồ sơ")).toContainText("Owner đã duyệt.");
  await expect(roster).not.toContainText("Hồ sơ bản 2 chờ duyệt");
  expect(sent.find(b => b.action === "owner_internal_save")).toEqual({ action: "owner_internal_save", teacherId: teacher, ownerNote: "Mời vì dạy nhẹ nhàng.", inviteReason: "", expectedRevision: 0 });
  expect(sent.find(b => b.action === "owner_profile_status")).toEqual({ action: "owner_profile_status", teacherId: teacher });
  expect(sent.find(b => b.action === "owner_profile_decide")).toEqual({ action: "owner_profile_decide", teacherId: teacher, seq: 2, decision: "approved", note: null });
});
