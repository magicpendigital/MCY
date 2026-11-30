import { expect, test, type Page, type Route } from "@playwright/test";

// Wave B, slice B1 (Owner 29/11): "Hồ sơ của tôi" for a teacher and the Owner's review from the teacher list. Fictional accounts
// against the isolated .invalid backend. Fixtures are UI evidence: they prove what the pages send and show, not the role checks,
// the version rules or the audit, which the PGlite rehearsal covers. The dev server runs React StrictMode, so a read may repeat;
// the tests count writes, and only require that a read follows a conflict.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const owner = "22222222-2222-4222-8222-222222222222";
const session = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const profile = (patch: Record<string, unknown> = {}) => ({ displayName: "Lan Thử", tagline: "Yoga nhẹ cho người bận rộn.", story: "Tôi dạy từ 2019.", style: "", suitedFor: "", cautions: "Dừng lại khi thấy đau.", yearsTeaching: 6, languages: ["vi"], expertise: ["gentle"], introVideoId: null, socialLinks: [], ...patch });
const version = (seq: number, decision: string, patch: Record<string, unknown> = {}) => ({ seq, decision, submitted_at: "2026-11-29T02:00:00Z", decided_at: decision === "pending" ? null : "2026-11-29T03:00:00Z", owner_note: null, content_hash: String(seq).repeat(64), ...patch });
const empty = { public_name: "Tên khi mời", draft: null, shown: null, pending: null, versions: [] };

async function openTeacher(page: Page, handler: (route: Route, body: Record<string, any>) => unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(teacher, "teacher@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/functions/v1/teacher-control-plane", route => reply(route, 404, { error: "not_available" }));
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "list_content") return reply(route, 200, { role: "teacher", items: [] });
    if (body.action === "read_tracking" || body.action === "read_author_notes") return reply(route, 400, { error: "invalid_request" });
    // Slice B2 adds the certificate list below the profile; it is a read and is covered by teacher-certificates.spec.ts.
    if (body.action === "certificates_read") return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === "portrait_read") return reply(route, 200, { items: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
  await expect(page.getByRole("heading", { name: "Hồ sơ của tôi" })).toBeVisible({ timeout: 30_000 });
}
const panel = (page: Page) => page.getByRole("region", { name: "Hồ sơ của tôi" });

test("a new teacher writes a profile, is reminded about promise words, and sends version 1 after saving the draft", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let state: Record<string, unknown> = empty;
  await openTeacher(page, (route, body) => {
    sent.push(body);
    if (body.action === "profile_read") return reply(route, 200, state);
    if (body.action === "profile_save") return reply(route, 200, { receipt: { revision: 1, updated_at: "2026-11-29T02:00:00Z" } });
    if (body.action === "profile_submit") {
      const saved = sent.find(b => b.action === "profile_save")!.payload;
      state = { ...empty, draft: { payload: saved, revision: 1 }, pending: version(1, "pending", { payload: saved }), versions: [version(1, "pending")] };
      return reply(route, 200, { receipt: { seq: 1, unchanged: false }, published: false });
    }
    return reply(route, 400, { error: "unexpected" });
  });
  const p = panel(page);
  await expect(p.getByTestId("profile-status")).toContainText("Chưa gửi bản nào");
  await expect(p.getByTestId("profile-status")).toContainText("Tên khi mời");
  await p.getByLabel("Tên hiển thị *").fill("  Lan   Thử ");
  await p.getByLabel("Một câu giới thiệu *").fill("Yoga nhẹ cho người bận rộn.");
  await p.getByLabel("Câu chuyện của bạn").fill("Yoga giúp chữa đau lưng.");
  await expect(p.getByTestId("profile-reminder")).toContainText("chữa");
  await p.getByRole("group", { name: "Chuyên môn" }).getByRole("button", { name: "Cho người ngồi văn phòng" }).click();
  await expect(p.getByRole("group", { name: "Chuyên môn" }).getByRole("button", { name: "Cho người ngồi văn phòng" })).toHaveAttribute("aria-pressed", "true");
  await p.getByLabel("Số năm dạy").fill("6");
  await p.getByLabel("Video giới thiệu (YouTube, không bắt buộc)").fill("https://youtu.be/AAAAAAAAAAA");
  await p.getByRole("button", { name: "Gửi Owner duyệt" }).click();
  await expect(p.getByRole("status").filter({ hasText: "Đã gửi bản 1 cho Owner duyệt" })).toBeVisible();
  await expect(p.getByTestId("profile-status")).toContainText("Bản 1 chờ Owner duyệt");
  const writes = sent.filter(b => b.action !== "profile_read");
  expect(writes.map(b => b.action)).toEqual(["profile_save", "profile_submit"]);
  expect(sent.map(b => b.action).lastIndexOf("profile_read")).toBeGreaterThan(sent.map(b => b.action).indexOf("profile_submit"));
  expect(writes[0]).toEqual({ action: "profile_save", expectedRevision: 0, payload: { displayName: "Lan Thử", tagline: "Yoga nhẹ cho người bận rộn.", story: "Yoga giúp chữa đau lưng.",
    style: "", suitedFor: "", cautions: "", yearsTeaching: 6, languages: ["vi"], expertise: ["desk"], introVideoId: "AAAAAAAAAAA", socialLinks: [] } });
  expect(writes[1]).toEqual({ action: "profile_submit", expectedRevision: 1 });
  expect(sent.some(b => "actorId" in b || "actor_id" in b)).toBe(false);
});

test("the Owner's note waits for the teacher, an incomplete profile is not sent, and a conflict reloads without claiming a save", async ({ page }) => {
  const sent: string[] = [];
  const asked = { ...empty, draft: { payload: profile(), revision: 3 }, versions: [version(2, "changes_requested", { owner_note: "Bỏ chữ “chữa” trong câu chuyện." }), version(1, "approved")],
    shown: version(1, "approved", { payload: profile() }), public_name: "Lan Thử" };
  await openTeacher(page, (route, body) => {
    sent.push(body.action);
    if (body.action === "profile_read") return reply(route, 200, asked);
    if (body.action === "profile_save") return reply(route, 409, { error: "profile_conflict" });
    return reply(route, 400, { error: "unexpected" });
  });
  const p = panel(page);
  await expect(p.getByTestId("profile-status")).toContainText("Owner yêu cầu sửa bản 2");
  await expect(p.getByTestId("owner-note")).toContainText("Bỏ chữ “chữa” trong câu chuyện.");
  await expect(p.getByLabel("Tên hiển thị *")).toHaveValue("Lan Thử");
  await p.getByLabel("Tên hiển thị *").fill("");
  await p.getByRole("button", { name: "Gửi Owner duyệt" }).click();
  await expect(p.getByRole("alert").filter({ hasText: "Cần có tên hiển thị" }).first()).toBeVisible();
  expect(sent.filter(a => a !== "profile_read")).toEqual([]);
  await p.getByLabel("Tên hiển thị *").fill("Lan");
  await p.getByRole("button", { name: "Lưu nháp" }).click();
  await expect(p.getByRole("alert").filter({ hasText: "vừa được lưu ở nơi khác" })).toBeVisible();
  await expect(p.getByRole("status").filter({ hasText: "Đã lưu bản nháp" })).toHaveCount(0);
  expect(sent.filter(a => a !== "profile_read")).toEqual(["profile_save"]);
  await expect.poll(() => sent.lastIndexOf("profile_read")).toBeGreaterThan(sent.indexOf("profile_save"));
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
  await expect(roster).not.toContainText("Hồ sơ bản 2 chờ duyệt");
  expect(sent.find(b => b.action === "owner_internal_save")).toEqual({ action: "owner_internal_save", teacherId: teacher, ownerNote: "Mời vì dạy nhẹ nhàng.", inviteReason: "", expectedRevision: 0 });
  expect(sent.find(b => b.action === "owner_profile_decide")).toEqual({ action: "owner_profile_decide", teacherId: teacher, seq: 2, decision: "approved", note: null });
});
