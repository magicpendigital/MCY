import { expect, test, type Page, type Route } from "@playwright/test";

// Slice C (Owner 2/12): the teacher's per-certificate "show on my teacher page" choice, the Owner's public-line review, the learner preview
// ("Xem trang như học viên") and the completeness meter. Fictional accounts against the isolated .invalid backend. Fixtures are UI evidence:
// they prove what the pages send and show, not the role checks, the bucket or the sweep (PGlite rehearsal and handler test).
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const owner = "22222222-2222-4222-8222-222222222222";
const cert = "44444444-4444-4444-8444-444444444444";
const session = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const certItem = (patch: Record<string, unknown> = {}) => ({ id: cert, title: "RYT 200 giờ", issuer: "Trường Thử", issued_year: 2020, verify_url: "https://example.test/check", mime: "image/png",
  size_bytes: 2048, status: "accepted", uploaded_at: "2026-11-29T02:00:00Z", decided_at: "2026-11-30T02:00:00Z", teacher_note: "", ...patch });
const publicItem = (patch: Record<string, unknown> = {}) => ({ certificate_id: cert, state: "off", show: false, source: "original", blocked: false, block_note: "",
  consent_version: null, consented_at: null, redacted: { ready: false, mime: null, size_bytes: null },
  line: { title: "RYT 200 giờ", issuer: "Trường Thử", year: 2020, month_seen: "2026-12-01", verify_url: "https://example.test/check", kind: "image" }, ...patch });
const badgeOn = { on: true, accepted: 1, profile_approved: true };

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
    if (body.action === "profile_status") return reply(route, 503, { error: "unavailable" });
    if (body.action === "portrait_read") return reply(route, 200, { items: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
  await expect(page.getByRole("heading", { name: "Hiện chứng chỉ cho học viên" })).toBeVisible({ timeout: 30_000 });
}

test("a teacher shows an accepted certificate only after consent, sees the privacy warning, and one untick takes it off", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let pub = publicItem();
  await openTeacher(page, (route, body) => {
    if (body.action === "certificates_read") return reply(route, 200, { items: [certItem()], badge: badgeOn });
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [pub] });
    sent.push(body);
    if (body.action === "certificate_public_set") {
      pub = body.show ? publicItem({ state: "profile_not_shown", show: true, source: body.source, consent_version: body.consentVersion, consented_at: "2026-12-02T03:00:00Z" }) : publicItem();
      return reply(route, 200, { receipt: { state: pub.state }, copy: { published: true } });
    }
    return reply(route, 400, { error: "unexpected" });
  });
  const p = page.getByRole("region", { name: "Hiện chứng chỉ trên trang giảng viên" });
  await expect(p.getByTestId("public-state")).toHaveText("Chưa hiện cho học viên");
  await p.getByRole("button", { name: "Hiện trên trang giảng viên" }).click();
  await expect(p.getByTestId("public-warning")).toContainText("MCY không tự che");
  await expect(p.getByTestId("public-warning")).toContainText("chứng chỉ gửi trước đây thì chưa");
  await expect(p.getByRole("button", { name: "Lưu lựa chọn hiện" })).toBeDisabled();
  expect(sent).toEqual([]);
  await p.getByRole("checkbox", { name: /Tôi đồng ý cho Một chút yoga công khai/ }).check();
  await p.getByRole("button", { name: "Lưu lựa chọn hiện" }).click();
  await expect(p.getByRole("status").filter({ hasText: "Đã lưu lựa chọn hiện." })).toBeVisible();
  await expect(p.getByTestId("public-state")).toHaveText("Đã bật, chờ trang giảng viên hiện");
  expect(sent).toEqual([{ action: "certificate_public_set", certificateId: cert, show: true, source: "original", consentVersion: "teacher-certificate-public-2026-12-03" }]);
  await p.getByRole("button", { name: "Tắt hiện" }).click();
  await expect(p.getByRole("status").filter({ hasText: "rời trang giảng viên ngay" })).toBeVisible();
  await expect(p.getByTestId("public-state")).toHaveText("Chưa hiện cho học viên");
  expect(sent[1]).toEqual({ action: "certificate_public_set", certificateId: cert, show: false });
});

test("an Owner block is shown with its note and the teacher cannot turn it on; a certificate not yet accepted cannot be shown", async ({ page }) => {
  const sent: string[] = [];
  const second = "55555555-5555-4555-8555-555555555555";
  await openTeacher(page, (route, body) => {
    if (body.action === "certificates_read") return reply(route, 200, { items: [certItem(), certItem({ id: second, title: "Yin 50 giờ", status: "pending", decided_at: null })], badge: badgeOn });
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [
      publicItem({ state: "blocked", blocked: true, block_note: "Che số chứng chỉ rồi gửi lại." }),
      publicItem({ certificate_id: second, state: "waiting_owner", line: { title: "Yin 50 giờ", issuer: "Trường Thử", year: 2021, month_seen: null, verify_url: null, kind: "image" } })] });
    sent.push(body.action);
    return reply(route, 400, { error: "unexpected" });
  });
  const p = page.getByRole("region", { name: "Hiện chứng chỉ trên trang giảng viên" });
  const rows = p.getByTestId("public-cert");
  await expect(rows.nth(0).getByTestId("public-blocked")).toContainText("Che số chứng chỉ rồi gửi lại.");
  await expect(rows.nth(0).getByRole("button", { name: "Hiện trên trang giảng viên" })).toHaveCount(0);
  await expect(rows.nth(1).getByTestId("public-state")).toHaveText("Chờ Owner nhận chứng chỉ");
  await expect(rows.nth(1)).toContainText("Bật được sau khi Owner nhận chứng chỉ.");
  await expect(rows.nth(1).getByRole("button", { name: "Hiện trên trang giảng viên" })).toHaveCount(0);
  expect(sent).toEqual([]);
});

test("the covered copy is required before saving; the teacher uploads it through a one-time signed upload", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  const uploads: string[] = [];
  let pub = publicItem();
  await page.route("**/storage/v1/object/upload/sign/**", route => { uploads.push(route.request().url()); return reply(route, 200, { Key: "teacher-private/x" }); });
  await openTeacher(page, (route, body) => {
    if (body.action === "certificates_read") return reply(route, 200, { items: [certItem()], badge: badgeOn });
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [pub] });
    sent.push(body);
    if (body.action === "certificate_redacted_begin") return reply(route, 200, { path: `certificates/${teacher}/r-66666666-6666-4666-8666-666666666666`, token: "fictional-token", bucket: "teacher-private", snapshotChanged: false });
    if (body.action === "certificate_redacted_finish") { pub = publicItem({ redacted: { ready: true, mime: "image/png", size_bytes: 4096 } }); return reply(route, 200, { receipt: { ready: true } }); }
    return reply(route, 400, { error: "unexpected" });
  });
  const p = page.getByRole("region", { name: "Hiện chứng chỉ trên trang giảng viên" });
  await p.getByRole("button", { name: "Hiện trên trang giảng viên" }).click();
  await p.getByRole("radio", { name: "Tải bản đã che thông tin" }).check();
  await p.getByRole("checkbox", { name: /Tôi đồng ý cho Một chút yoga công khai/ }).check();
  await expect(p.getByRole("button", { name: "Lưu lựa chọn hiện" })).toBeDisabled();
  // A real, tiny PNG so the browser can re-encode it to JPEG (this is also the EXIF-stripping path).
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");
  await p.getByLabel(/Chọn bản đã che/).setInputFiles({ name: "da-che.png", mimeType: "image/png", buffer: png });
  await expect(p.getByRole("status").filter({ hasText: "Đã tải bản đã che lên." })).toBeVisible();
  await expect(p.getByTestId("redacted-ready")).toContainText("Đã có bản đã che");
  await expect(p.getByRole("button", { name: "Lưu lựa chọn hiện" })).toBeEnabled();
  expect(sent[0]).toMatchObject({ action: "certificate_redacted_begin", certificateId: cert, mime: "image/jpeg" });
  expect(sent[1]).toEqual({ action: "certificate_redacted_finish", certificateId: cert, path: `certificates/${teacher}/r-66666666-6666-4666-8666-666666666666` });
  expect(uploads).toHaveLength(1);
});

test("Xem trang như học viên shows the draft in the learner layout with a plain 'not shown yet' banner; the meter is soft and names what is missing", async ({ page }) => {
  await openTeacher(page, (route, body) => {
    if (body.action === "certificates_read") return reply(route, 200, { items: [certItem()], badge: badgeOn });
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [publicItem({ state: "shown", show: true, consented_at: "2026-12-02T03:00:00Z" })] });
    return reply(route, 400, { error: "unexpected" });
  });
  const meter = page.getByTestId("profile-completeness");
  await expect(meter).toContainText("Trang đầy đủ 1/7");
  await expect(meter).toContainText("Không bắt buộc và không chặn việc gửi");
  await expect(meter).toContainText("Ảnh chân dung — Khuôn mặt giúp học viên tin người dạy.");
  await expect(page.getByTestId("teacher-preview")).toHaveCount(0);
  await page.getByRole("button", { name: "Xem trang như học viên" }).click();
  const preview = page.getByTestId("teacher-preview");
  await expect(preview).toContainText("Bản xem thử, chưa hiện cho học viên.");
  await expect(preview.getByRole("heading", { name: "Lan Thử" })).toBeVisible();
  await expect(preview.getByText("Chứng chỉ yoga")).toBeVisible();
  await expect(preview).toContainText("RYT 200 giờ");
  await expect(preview).toContainText("không thay thế ý kiến bác sĩ");
  // A preview never builds a public file link: no image is loaded and no sheet opens from the badge.
  await expect(preview.locator("img[src*='teacher-certificates-public']")).toHaveCount(0);
  await page.getByRole("button", { name: "Ẩn bản xem thử" }).click();
  await expect(page.getByTestId("teacher-preview")).toHaveCount(0);
});

test("the Owner sees the exact public line, can accept without showing publicly (the block is sent with the decision), and can lift the block later", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let status = "pending";
  let pub = publicItem({ state: "waiting_owner", show: true, consented_at: "2026-12-02T03:00:00Z" });
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "teacher_roster") return reply(route, 200, { teachers: [{ user_id: teacher, label: "Lan Thử", email_masked: "t***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 }], invites: [] });
    if (body.action === "owner_profiles_pending") return reply(route, 200, { items: [] });
    if (body.action === "owner_certificates_pending") return reply(route, 200, { items: [{ teacher_id: teacher, count: status === "pending" ? 1 : 0 }] });
    if (body.action === "owner_profile_read") return reply(route, 200, { teacher_id: teacher, public_name: "Lan Thử", shown: null, pending: null, versions: [], internal: { owner_note: "", invite_reason: "", revision: 0, updated_at: null } });
    if (body.action === "owner_certificates_read") return reply(route, 200, { teacher_id: teacher, items: [{ ...certItem({ status }), owner_note: "" }], badge: status === "accepted" ? badgeOn : { on: false, accepted: 0, profile_approved: true } });
    if (body.action === "owner_certificate_public_read") return reply(route, 200, { items: [pub] });
    if (body.action === "read_ai") return reply(route, 200, { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" });
    if (!body.action.includes("certificate")) return reply(route, 200, { items: [] });   // portraits and the profile status are other panels' reads
    sent.push(body);
    if (body.action === "owner_certificate_decide") {
      status = "accepted";
      pub = publicItem({ state: "blocked", show: true, blocked: true, block_note: body.publicBlock?.note ?? "", consented_at: "2026-12-02T03:00:00Z" });
      return reply(route, 200, { receipt: { id: cert, status: "accepted", badge: { on: true } } });
    }
    if (body.action === "owner_certificate_public_decide") { pub = publicItem({ state: "waiting_owner", show: true, consented_at: "2026-12-02T03:00:00Z" }); return reply(route, 200, { receipt: { blocked: false } }); }
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Giảng viên", exact: true }).click();
  await page.getByRole("region", { name: "Danh sách giảng viên" }).getByRole("button", { name: "Xem hồ sơ" }).click();
  const certs = page.getByRole("region", { name: "Chứng chỉ" });
  const line = certs.getByTestId("owner-public-line");
  await expect(line).toContainText("Dòng chữ học viên sẽ thấy");
  await expect(line).toContainText("RYT 200 giờ");
  await expect(line).toContainText("Cấp bởi Trường Thử · 2020");
  await expect(line).toContainText("Đã duyệt tháng 12/2026");
  await expect(line).toContainText("Nhắc: tệp công khai có lộ số chứng chỉ");
  await certs.getByRole("button", { name: "Nhận chứng chỉ" }).click();
  await certs.getByLabel(/Bạn đã kiểm điều gì\?/).fill("Đã tra mã.");
  await certs.getByRole("checkbox", { name: "Nhận, nhưng không cho hiện công khai" }).check();
  await expect(certs.getByRole("button", { name: "Xác nhận nhận, không hiện công khai" })).toBeDisabled();
  await certs.getByLabel(/Lời nhắn cho giảng viên về việc không hiện công khai/).fill("Che số chứng chỉ rồi gửi lại.");
  await certs.getByRole("button", { name: "Xác nhận nhận, không hiện công khai" }).click();
  await expect.poll(() => sent.map(b => b.action)).toEqual(["owner_certificate_decide"]);
  expect(sent[0]).toMatchObject({ decision: "accepted", note: "Đã tra mã.", publicBlock: { note: "Che số chứng chỉ rồi gửi lại." } });
  await expect(certs.getByTestId("owner-public-state")).toHaveText("Đã chặn hiện công khai");
  await certs.getByRole("button", { name: "Cho hiện công khai trở lại" }).click();
  await expect.poll(() => sent.map(b => b.action)).toEqual(["owner_certificate_decide", "owner_certificate_public_decide"]);
  expect(sent[1]).toMatchObject({ allow: true });
});
