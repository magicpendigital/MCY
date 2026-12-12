import { expect, test, type Page, type Route } from "@playwright/test";

// Wave B, slice B2 (Owner 29/11): "Chứng chỉ yoga" for a teacher and the Owner's certificate review. Fictional accounts against the
// isolated .invalid backend and a fictional Storage upload. Fixtures are UI evidence: they prove what the pages send and show, not the
// role checks, the bucket or the audit, which the PGlite rehearsal and the handler test cover.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const owner = "22222222-2222-4222-8222-222222222222";
const cert = "44444444-4444-4444-8444-444444444444";
const path = `certificates/${teacher}/${cert}`;
const session = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const item = (patch: Record<string, unknown> = {}) => ({ id: cert, title: "RYT 200 giờ", issuer: "Trường Thử", issued_year: 2020, verify_url: "https://example.test/check", mime: "image/png",
  size_bytes: 2048, status: "pending", uploaded_at: "2026-11-29T02:00:00Z", decided_at: null, teacher_note: "", ...patch });
const badgeOff = { on: false, accepted: 0, profile_approved: true };
// A real 1x1 PNG: since slice C3 the browser decodes a picture and sends it again as a smaller JPEG (that drops EXIF), so fake bytes are refused.
const png = { name: "chung-chi.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64") };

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
    if (body.action === "profile_read") return reply(route, 200, { public_name: "Lan Thử", draft: null, shown: null, pending: null, versions: [] });
    // Fix B5 adds the read-only checklist above the profile (covered by teacher-profile-wave-b.spec.ts); a failed read keeps the page usable.
    if (body.action === "profile_status") return reply(route, 503, { error: "unavailable" });
    if (body.action === "portrait_read") return reply(route, 200, { items: [] });
    // Slice C: the per-certificate public choice and the learner preview read it; the writes are covered by teacher-certificates-public.spec.ts.
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
  await expect(page.getByRole("heading", { name: "Chứng chỉ yoga" })).toBeVisible({ timeout: 30_000 });
}

test("a teacher adds a certificate: consent first, a one-time signed upload, then it waits for the Owner", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  const uploads: string[] = [];
  let items: unknown[] = [];
  await page.route("**/storage/v1/object/upload/sign/**", route => { uploads.push(route.request().url()); return reply(route, 200, { Key: `teacher-private/${path}` }); });
  await openTeacher(page, (route, body) => {
    sent.push(body);
    if (body.action === "certificates_read") return reply(route, 200, { items, badge: badgeOff });
    if (body.action === "certificate_begin") return reply(route, 200, { id: cert, path, token: "fictional-upload-token", bucket: "teacher-private" });
    if (body.action === "certificate_finish") { items = [item()]; return reply(route, 200, { receipt: { id: cert, status: "pending", unchanged: false } }); }
    return reply(route, 400, { error: "unexpected" });
  });
  const c = page.getByRole("region", { name: "Chứng chỉ yoga" });
  await expect(c).toContainText("Chưa có chứng chỉ nào.");
  await expect(c.getByTestId("badge-line")).toContainText("chưa có chứng chỉ nào được Owner nhận");
  await c.getByRole("button", { name: "Thêm chứng chỉ" }).click();
  await c.getByLabel("Tên chứng chỉ *").fill("RYT 200 giờ");
  await c.getByLabel("Nơi cấp *").fill("Trường Thử");
  await c.getByLabel("Năm cấp *").fill("2020");
  await c.getByLabel("Link kiểm tra (không bắt buộc)").fill("https://example.test/check");
  await c.getByLabel("Tệp chứng chỉ *").setInputFiles(png);
  await c.getByRole("button", { name: "Gửi Owner xem" }).click();
  await expect(c.getByRole("alert").filter({ hasText: "Cần đồng ý cho Một chút yoga lưu tệp" })).toBeVisible();
  expect(sent.filter(b => b.action !== "certificates_read")).toEqual([]);
  await c.getByRole("checkbox", { name: /Tôi đồng ý cho Một chút yoga lưu tệp này/ }).check();
  await c.getByRole("button", { name: "Gửi Owner xem" }).click();
  await expect(c.getByRole("status").filter({ hasText: "Đã gửi chứng chỉ cho Owner xem" })).toBeVisible();
  await expect(c.getByRole("row", { name: /RYT 200 giờ/ })).toContainText("Chờ Owner xem");
  const writes = sent.filter(b => b.action !== "certificates_read");
  expect(writes).toEqual([
    { action: "certificate_begin", fields: { title: "RYT 200 giờ", issuer: "Trường Thử", issuedYear: 2020, verifyUrl: "https://example.test/check" }, mime: "image/jpeg", size: expect.any(Number), consentVersion: "teacher-certificate-2026-12-03" },
    { action: "certificate_finish", certificateId: cert }]);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toContain(`/storage/v1/object/upload/sign/teacher-private/${path}`);
  expect(uploads[0]).toContain("token=fictional-upload-token");
  expect(sent.some(b => "actorId" in b || "teacherId" in b)).toBe(false);
});

test("a failed upload never claims the certificate was sent, and a not-accepted note reaches the teacher", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/storage/v1/object/upload/sign/**", route => reply(route, 500, { error: "fictional" }));
  await openTeacher(page, (route, body) => {
    sent.push(body.action);
    if (body.action === "certificates_read") return reply(route, 200, { items: [item({ id: "55555555-5555-4555-8555-555555555555", title: "Yin 50 giờ", status: "not_accepted", teacher_note: "Ảnh bị mờ, chụp lại cả tờ." })], badge: badgeOff });
    if (body.action === "certificate_begin") return reply(route, 200, { id: cert, path, token: "fictional-upload-token", bucket: "teacher-private" });
    return reply(route, 400, { error: "unexpected" });
  });
  const c = page.getByRole("region", { name: "Chứng chỉ yoga" });
  await expect(c.getByTestId("cert-teacher-note")).toContainText("Ảnh bị mờ, chụp lại cả tờ.");
  await c.getByRole("button", { name: "Thêm chứng chỉ" }).click();
  await c.getByLabel("Tên chứng chỉ *").fill("RYT 200 giờ");
  await c.getByLabel("Nơi cấp *").fill("Trường Thử");
  await c.getByLabel("Năm cấp *").fill("1900");
  await c.getByLabel("Tệp chứng chỉ *").setInputFiles(png);
  await c.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await c.getByRole("button", { name: "Gửi Owner xem" }).click();
  await expect(c.getByRole("alert").filter({ hasText: "năm cấp từ 1950" })).toBeVisible();
  expect(sent.filter(a => a !== "certificates_read")).toEqual([]);
  await c.getByLabel("Năm cấp *").fill("2021");
  await c.getByRole("button", { name: "Gửi Owner xem" }).click();
  await expect(c.getByRole("alert").filter({ hasText: "Tải tệp lên chưa xong" })).toBeVisible();
  await expect(c.getByRole("status").filter({ hasText: "Đã gửi chứng chỉ" })).toHaveCount(0);
  expect(sent.filter(a => a !== "certificates_read")).toEqual(["certificate_begin"]);
});

test("the Owner sees the waiting certificate, opens the 5-minute file link, and accepts it only with a note of what was checked", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let decided = false;
  await page.addInitScript(() => { (window as unknown as { open: (u: string) => void }).open = (u: string) => { (window as unknown as { opened: string[] }).opened = [...((window as unknown as { opened?: string[] }).opened ?? []), u]; }; });
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.action === "teacher_roster") return reply(route, 200, { teachers: [{ user_id: teacher, label: "Lan Thử", email_masked: "t***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 }], invites: [] });
    if (body.action === "owner_profiles_pending") return reply(route, 200, { items: [] });
    if (body.action === "owner_certificates_pending") return reply(route, 200, { items: decided ? [] : [{ teacher_id: teacher, count: 1 }] });
    if (body.action === "owner_profile_read") return reply(route, 200, { teacher_id: teacher, public_name: "Lan Thử", shown: null, pending: null, versions: [], internal: { owner_note: "", invite_reason: "", revision: 0, updated_at: null } });
    if (body.action === "owner_certificates_read") return reply(route, 200, { teacher_id: teacher, items: [decided ? item({ status: "accepted", owner_note: "Đã tra mã trên trang trường." }) : { ...item(), owner_note: "" }],
      badge: decided ? { on: true, accepted: 1, profile_approved: true } : badgeOff });
    if (body.action === "certificate_open") return reply(route, 200, { url: "https://mcy-playwright.invalid/signed/fictional", mime: "image/png", expiresIn: 300 });
    if (body.action === "owner_certificate_decide") { decided = true; return reply(route, 200, { receipt: { id: cert, status: "accepted", badge: { on: true } } }); }
    if (body.action === "read_ai") return reply(route, 200, { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" });
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Giảng viên", exact: true }).click();
  const roster = page.getByRole("region", { name: "Danh sách giảng viên" });
  await expect(roster).toContainText("1 chứng chỉ chờ xem", { timeout: 30_000 });
  await roster.getByRole("button", { name: "Xem hồ sơ" }).click();
  const certs = page.getByRole("region", { name: "Chứng chỉ" });
  await expect(certs.getByTestId("owner-cert-row")).toContainText("RYT 200 giờ · 2020 · Trường Thử");
  await expect(certs.getByTestId("owner-badge-line")).toContainText("Nhãn xác minh đang tắt");
  await expect(certs.getByRole("link", { name: "Mở link kiểm tra" })).toHaveAttribute("href", "https://example.test/check");
  await certs.getByRole("button", { name: "Xem tệp (link 5 phút)" }).click();
  await expect(certs.getByRole("status").filter({ hasText: "Link chỉ dùng được 5 phút" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { opened?: string[] }).opened)).toEqual(["https://mcy-playwright.invalid/signed/fictional"]);
  await certs.getByRole("button", { name: "Nhận chứng chỉ" }).click();
  await expect(certs.getByRole("button", { name: "Xác nhận nhận" })).toBeDisabled();
  await certs.getByLabel(/Bạn đã kiểm điều gì\?/).fill("  Đã tra mã trên trang trường. ");
  await certs.getByRole("button", { name: "Xác nhận nhận" }).click();
  await expect(certs.getByRole("status").filter({ hasText: "Đã nhận chứng chỉ. Nhãn xác minh hiện bật." })).toBeVisible();
  await expect(certs.getByTestId("owner-badge-line")).toContainText("Nhãn xác minh đang bật: 1 chứng chỉ");
  await expect(certs.getByRole("button", { name: "Thu hồi" })).toBeVisible();
  expect(sent.find(b => b.action === "certificate_open")).toEqual({ action: "certificate_open", certificateId: cert });
  expect(sent.find(b => b.action === "owner_certificate_decide")).toEqual({ action: "owner_certificate_decide", teacherId: teacher, certificateId: cert, decision: "accepted", note: "Đã tra mã trên trang trường." });
});
