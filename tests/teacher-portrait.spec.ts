import { expect, test, type Page, type Route } from "@playwright/test";

// Wave B, slice B4 (Owner 29/11): the teacher's portrait and the Owner's portrait review. Fictional accounts against the isolated
// .invalid backend and a fictional Storage upload. UI evidence only: the role checks, buckets and audit are covered by the PGlite
// rehearsal and the handler test.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const owner = "22222222-2222-4222-8222-222222222222";
const pid = "66666666-6666-4666-8666-666666666666";
const path = `portraits/${teacher}/${pid}`;
const session = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const item = (patch: Record<string, unknown> = {}) => ({ id: pid, status: "pending", size_bytes: 40_000, uploaded_at: "2026-11-30T02:00:00Z", decided_at: null, teacher_note: "", published: false, shown: false, ...patch });
// A 3×2 PNG: the page must crop it to a square and send a JPEG.
const png = { name: "chan-dung.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM4UREQ1ZPy4dklBjgLAGjECwVtSBv6AAAAAElFTkSuQmCC", "base64") };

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
    if (body.action === "certificates_read") return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    // Slice C: the certificate public choice and the learner preview read it (writes are covered by teacher-certificates-public.spec.ts).
    if (body.action === "certificate_public_read") return reply(route, 200, { items: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=teacher");
  await page.getByRole("button", { name: "Hồ sơ của tôi" }).click();
  await expect(page.getByRole("heading", { name: "Ảnh chân dung" })).toBeVisible({ timeout: 30_000 });
}

test("a teacher picks a photo: it is cropped to a square JPEG, consent comes first, then it waits for the Owner", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  const uploads: { url: string; type: string | null }[] = [];
  let items: unknown[] = [];
  await page.route("**/storage/v1/object/upload/sign/**", route => { uploads.push({ url: route.request().url(), type: route.request().headers()["content-type"] ?? null }); return reply(route, 200, { Key: `teacher-private/${path}` }); });
  await openTeacher(page, (route, body) => {
    sent.push(body);
    if (body.action === "portrait_read") return reply(route, 200, { items });
    if (body.action === "portrait_begin") return reply(route, 200, { id: pid, path, token: "fictional-upload-token", bucket: "teacher-private" });
    if (body.action === "portrait_finish") { items = [item()]; return reply(route, 200, { receipt: { id: pid, status: "pending", unchanged: false } }); }
    return reply(route, 400, { error: "unexpected" });
  });
  const r = page.getByRole("region", { name: "Ảnh chân dung" });
  await expect(r.getByTestId("portrait-line")).toHaveText("Trang giảng viên đang hiện chữ cái đầu tên bạn.");
  await expect(r).toContainText("JPG hoặc PNG, tối đa 5 MB. Owner duyệt ảnh như chữ");
  await r.getByTestId("portrait-file").setInputFiles(png);
  await expect(r.getByRole("img", { name: "Ảnh bạn vừa chọn (đã cắt vuông)" })).toBeVisible();
  const dims = await r.getByRole("img", { name: "Ảnh bạn vừa chọn (đã cắt vuông)" }).evaluate(i => [(i as HTMLImageElement).naturalWidth, (i as HTMLImageElement).naturalHeight]);
  expect(dims).toEqual([512, 512]);
  await r.getByRole("button", { name: "Gửi Owner duyệt" }).click();
  await expect(r.getByRole("alert").filter({ hasText: "Cần đồng ý cho Một chút yoga hiển thị ảnh" })).toBeVisible();
  expect(sent.filter(b => b.action !== "portrait_read")).toEqual([]);
  await r.getByRole("checkbox", { name: /Tôi đồng ý cho Một chút yoga hiển thị ảnh này/ }).check();
  await r.getByRole("button", { name: "Gửi Owner duyệt" }).click();
  await expect(r.getByRole("status").filter({ hasText: "Đã gửi ảnh cho Owner duyệt" })).toBeVisible();
  await expect(r.getByTestId("portrait-row")).toContainText("Chờ Owner duyệt");
  const writes = sent.filter(b => b.action !== "portrait_read");
  expect(writes[0].action).toBe("portrait_begin");
  expect(writes[0].consentVersion).toBe("teacher-portrait-2026-12-03");
  expect(writes[0].size).toBeGreaterThan(0);
  expect(writes[0].size).toBeLessThanOrEqual(1024 * 1024);
  expect(Object.keys(writes[0]).sort()).toEqual(["action", "consentVersion", "size"]);
  expect(writes[1]).toEqual({ action: "portrait_finish", portraitId: pid });
  expect(uploads).toHaveLength(1);
  expect(uploads[0].url).toContain(`/storage/v1/object/upload/sign/teacher-private/${path}`);
});

test("a file that is too large or not a photo is refused before anything is sent; a declined portrait shows the Owner's note", async ({ page }) => {
  const sent: string[] = [];
  await openTeacher(page, (route, body) => {
    sent.push(body.action);
    if (body.action === "portrait_read") return reply(route, 200, { items: [item({ status: "not_approved", teacher_note: "Ảnh hơi tối, chụp chỗ sáng hơn." })] });
    return reply(route, 400, { error: "unexpected" });
  });
  const r = page.getByRole("region", { name: "Ảnh chân dung" });
  await expect(r.getByTestId("portrait-teacher-note")).toContainText("Ảnh hơi tối");
  await r.getByTestId("portrait-file").setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
  await expect(r.getByRole("alert").filter({ hasText: "Chọn ảnh JPG hoặc PNG, tối đa 5 MB." })).toBeVisible();
  await r.getByTestId("portrait-file").setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(r.getByRole("alert").filter({ hasText: "Chọn ảnh JPG hoặc PNG, tối đa 5 MB." })).toBeVisible();
  expect(sent.filter(a => a !== "portrait_read")).toEqual([]);
});

test("the Owner sees the waiting portrait, opens it through a 5-minute link, and approves it", async ({ page }) => {
  const sent: Record<string, any>[] = [];
  let decided = false;
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), session(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("https://mcy-playwright.invalid/signed/**", route => route.fulfill({ status: 200, contentType: "image/png", body: png.buffer }));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.action === "teacher_roster") return reply(route, 200, { teachers: [{ user_id: teacher, label: "Lan Thử", email_masked: "t***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 }], invites: [] });
    if (body.action === "owner_profiles_pending" || body.action === "owner_certificates_pending") return reply(route, 200, { items: [] });
    if (body.action === "owner_portraits_pending") return reply(route, 200, { items: decided ? [] : [{ teacher_id: teacher, id: pid }], unpublished: [] });
    if (body.action === "owner_profile_read") return reply(route, 200, { teacher_id: teacher, public_name: "Lan Thử", shown: null, pending: null, versions: [], internal: { owner_note: "", invite_reason: "", revision: 0, updated_at: null } });
    if (body.action === "owner_certificates_read") return reply(route, 200, { teacher_id: teacher, items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === "owner_portrait_read") return reply(route, 200, { teacher_id: teacher, items: [decided ? item({ status: "approved", published: true, shown: true, owner_note: "" }) : item({ owner_note: "" })] });
    if (body.action === "portrait_open") return reply(route, 200, { url: "https://mcy-playwright.invalid/signed/portrait", expiresIn: 300 });
    if (body.action === "owner_portrait_decide") { decided = true; return reply(route, 200, { receipt: { id: pid, status: "approved" }, published: true, snapshotSynced: true }); }
    if (body.action === "read_ai") return reply(route, 200, { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" });
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Giảng viên", exact: true }).click();
  const roster = page.getByRole("region", { name: "Danh sách giảng viên" });
  await expect(roster).toContainText("Ảnh chờ duyệt", { timeout: 30_000 });
  await roster.getByRole("button", { name: "Xem hồ sơ" }).click();
  const r = page.getByRole("region", { name: "Ảnh chân dung" });
  await expect(r.getByTestId("owner-portrait-row")).toContainText("Chờ duyệt");
  await r.getByRole("button", { name: "Xem ảnh (link 5 phút)" }).click();
  await expect(r.getByRole("img", { name: "Ảnh chân dung giảng viên gửi" })).toBeVisible();
  await expect(r.getByRole("status").filter({ hasText: "link 5 phút" })).toBeVisible();
  await r.getByRole("button", { name: "Duyệt ảnh" }).click();
  await r.getByRole("button", { name: "Xác nhận duyệt" }).click();
  await expect(r.getByRole("status").filter({ hasText: "Đã duyệt ảnh. Ảnh đã lên trang giảng viên." })).toBeVisible();
  await expect(r.getByTestId("owner-portrait-row")).toContainText("Đang hiện");
  await expect(r.getByRole("button", { name: "Gỡ ảnh" })).toBeVisible();
  expect(sent.find(b => b.action === "portrait_open")).toEqual({ action: "portrait_open", portraitId: pid });
  expect(sent.find(b => b.action === "owner_portrait_decide")).toEqual({ action: "owner_portrait_decide", teacherId: teacher, portraitId: pid, decision: "approved", note: "" });
});
