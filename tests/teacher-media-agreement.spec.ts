import { expect, test, type Page, type Route } from "@playwright/test";
import { staffMfaOffStatus } from "./support/staffMfaOff";
import { TEACHER_MEDIA_AGREEMENT_TEXT as TEXT, TEACHER_MEDIA_AGREEMENT_TEXT_HASH as HASH, TEACHER_MEDIA_AGREEMENT_VERSION as VERSION } from "../supabase/functions/_shared/teacherMediaAgreementContract";

// Teacher media agreement screens (boards TM1-TM7, Owner approved 21/12/2026). A fictional teacher against the isolated .invalid backend.
// The fake server below keeps the agreement the way the real one should (one row per request id, withdrawing A also withdraws B,
// 409 media_agreement_required on accept_invite while A is missing). Fixtures are UI evidence: they prove what the screens send and show,
// not the Edge, RLS, the database or any device.
const teacherEndpoint = "https://mcy-playwright.invalid/functions/v1/teacher-control-plane";
const ownerEndpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const ownerPayload = { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sessionFor = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

type Fake = {
  required: boolean; active: boolean; a: boolean; b: boolean; written: boolean; at: string | null; version: string;
  /** A and B were agreed on an older text: the server answers needs_reagree and still holds part_a / part_b. */
  old: boolean;
  /** What get_agreement_status does instead of answering: 503, a dropped connection, a request that never ends, or an older server that does not know the action. */
  status: "" | "503" | "drop" | "hang" | "unsupported";
  /** What the next record/withdraw does instead of working: a stale answer, the text mismatch, or a lost connection (before or after the write). */
  next: "" | "stale" | "text_changed" | "unavailable" | "drop_before" | "drop_after"; delayMs: number;
  /** The text hash the server holds when it differs from this build's (a withdraw still works then; only agreeing is refused). */
  hash: string;
  seen: Set<string>; calls: Record<string, any>[]; activated: boolean;
};
const fake = (over: Partial<Fake> = {}): Fake => ({ required: true, active: false, a: false, b: false, written: false, at: null, version: VERSION, old: false, status: "", hash: HASH, next: "", delayMs: 0, seen: new Set(), calls: [], activated: false, ...over });

function stateOf(s: Fake) {
  const status = !s.written ? "none" : !s.a ? "withdrawn_a" : s.old ? "needs_reagree" : s.b ? "agreed_a_b" : "agreed_a";
  return { status, part_a: s.a, part_b: s.b, agreed_version: s.a ? (s.old ? "teacher-media-0.1" : VERSION) : null, current_version: s.version, current_text_hash: s.hash, required: s.required, last_event_at: s.at };
}

async function open(page: Page, s: Fake, viewport?: { width: number; height: number }) {
  if (viewport) await page.setViewportSize(viewport);
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), sessionFor(teacher, "teacher@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route(ownerEndpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "list_content") return reply(route, 200, { role: "teacher", items: [] });
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.route(teacherEndpoint, async route => {
    const body = route.request().postDataJSON() as Record<string, any>;
    if (body.action === "staff_mfa_status") return reply(route, 200, staffMfaOffStatus("teacher"));
    s.calls.push(body);
    if (body.action === "get_agreement_status") {
      if (s.status === "503") return reply(route, 503, { error: "teacher_service_unavailable" });
      if (s.status === "drop") return route.abort("failed");
      if (s.status === "hang") return new Promise<void>(() => undefined);
      if (s.status === "unsupported") return reply(route, 400, { error: "unsupported_action" });
      return reply(route, 200, { agreement: stateOf(s) });
    }
    if (body.action === "list_drafts") return s.active ? reply(route, 200, { drafts: [] }) : reply(route, 403, { error: "workspace_access_required" });
    if (body.action === "accept_invite") {
      if (s.required && !s.a) return reply(route, 409, { error: "media_agreement_required" });
      s.active = true; s.activated = true;
      return reply(route, 200, { status: "active" });
    }
    if (body.action === "record_agreement" || body.action === "withdraw_agreement") {
      if (s.delayMs) await new Promise(done => setTimeout(done, s.delayMs));
      const failure = s.next; s.next = "";
      if (failure === "drop_before") return route.abort("failed");
      if (failure === "stale") { s.version = "teacher-media-0.2"; return reply(route, 409, { error: "agreement_version_stale" }); }
      if (failure === "text_changed") { s.hash = "0".repeat(64); return reply(route, 409, { error: "agreement_text_changed" }); }
      if (failure === "unavailable") return reply(route, 503, { error: "agreement_text_unavailable" });
      if (body.version_id !== s.version) return reply(route, 409, { error: "agreement_version_stale" });
      if (body.action === "record_agreement" && s.hash !== HASH) return reply(route, 409, { error: "agreement_text_changed" });
      let changed = false;
      if (!s.seen.has(body.request_id)) {
        s.seen.add(body.request_id);
        if (body.action === "record_agreement") { s.a = true; s.b = body.part_b === true; s.old = false; }
        else if (body.part === "a") { s.a = false; s.b = false; s.old = false; }
        else s.b = false;
        s.written = true; s.at = "2026-12-21T05:00:00Z"; changed = true;
      }
      if (failure === "drop_after") return route.abort("failed");
      return reply(route, 200, { changed, agreement: stateOf(s) });
    }
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.goto("/?workspace=teacher");
}

const agreeButton = (page: Page) => page.getByRole("button", { name: /^(Đồng ý và tiếp tục|Đang ghi…|Thử lại)$/ });
const later = (page: Page) => page.getByRole("button", { name: TEXT.buttons.later, exact: true });
const boxA = (page: Page) => page.getByRole("checkbox", { name: TEXT.partA.heading });
const boxB = (page: Page) => page.getByRole("checkbox", { name: TEXT.partB.heading });
const title = (page: Page) => page.getByRole("heading", { level: 1, name: TEXT.title });

test("with the server switch off the workspace opens as before: no screen, no Cá nhân", async ({ page }) => {
  const s = fake({ required: false, active: true });
  await open(page, s);
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cá nhân", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toHaveCount(0);
  expect(s.calls.filter(c => c.action === "record_agreement" || c.action === "withdraw_agreement")).toHaveLength(0);
});

test("the invitee sees the approved text word for word, nothing ticked, and A turns the button on; A is saved before the invitation is accepted", async ({ page }) => {
  const s = fake();
  await open(page, s);
  await expect(title(page)).toBeVisible();
  await expect(title(page)).toBeFocused();
  const main = page.getByRole("main");
  for (const line of [TEXT.intro, TEXT.partA.heading, ...TEXT.partA.paragraphs, TEXT.partB.heading, ...TEXT.partB.paragraphs]) await expect(main).toContainText(line);
  const terms = main.locator(".tma-terms");
  for (const line of TEXT.common) expect((await terms.innerText()).replace(/\s+/g, " ")).toContain(line.replace(/\s+/g, " "));
  await expect(main).toContainText(`Phiên bản văn bản: ${VERSION}`);
  await expect(boxA(page)).not.toBeChecked();
  await expect(boxB(page)).not.toBeChecked();
  await expect(boxA(page)).toHaveAttribute("aria-required", "true");
  const agree = agreeButton(page);
  await expect(agree).toHaveAttribute("aria-disabled", "true");
  await expect(main).toContainText("Chọn phần A để bật nút \"Đồng ý và tiếp tục\".");
  await agree.click({ force: true });                            // aria-disabled, not disabled: the click is refused while A is not ticked
  expect(s.calls.filter(c => c.action === "record_agreement")).toHaveLength(0);
  await boxA(page).check();
  await expect(agree).not.toHaveAttribute("aria-disabled", "true");
  await expect(main).toContainText("Phần B không bắt buộc. Bạn vẫn tiếp tục được khi không chọn phần B.");
  await agree.click();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  const record = s.calls.filter(c => c.action === "record_agreement");
  expect(record).toHaveLength(1);
  expect(record[0]).toMatchObject({ version_id: VERSION, part_a: true, part_b: false, source: "first_screen" });
  expect(record[0].request_id).toMatch(UUID);
  expect(Object.keys(record[0]).sort()).toEqual(["action", "part_a", "part_b", "request_id", "source", "version_id"]);   // no hash, no user id from the page
  const order = s.calls.map(c => c.action);
  expect(order.indexOf("record_agreement")).toBeLessThan(order.indexOf("accept_invite"));
  expect(s.activated).toBe(true);
});

test("the keyboard order is title, A, B, the two links, the main button, Để sau", async ({ page }) => {
  await open(page, fake());
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Tab"); await expect(boxA(page)).toBeFocused();
  await page.keyboard.press("Tab"); await expect(boxB(page)).toBeFocused();
  await page.keyboard.press("Tab"); await expect(page.getByRole("link", { name: "Chính sách quyền riêng tư" })).toBeFocused();
  await page.keyboard.press("Tab"); await expect(page.getByRole("link", { name: "Điều khoản" })).toBeFocused();
  await page.keyboard.press("Tab"); await expect(agreeButton(page)).toBeFocused();
  await page.keyboard.press("Tab"); await expect(later(page)).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+Tab");   // Để sau, main button, Điều khoản, Chính sách, then B
  await expect(boxB(page)).toBeFocused();
  await page.keyboard.press("Space"); await expect(boxB(page)).toBeChecked();
});

test("saving locks the choices, then B is sent only when ticked", async ({ page }) => {
  const s = fake({ delayMs: 600 });
  await open(page, s);
  await boxA(page).check(); await boxB(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Đang ghi lựa chọn của bạn. Xin đợi một chút." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Đang ghi…" })).toHaveAttribute("aria-busy", "true");
  await expect(boxA(page)).toBeDisabled();
  await expect(later(page)).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  expect(s.calls.filter(c => c.action === "record_agreement")[0]).toMatchObject({ part_a: true, part_b: true });
});

test("a lost connection keeps the choices, says so, and Thử lại sends the same request id so nothing is written twice", async ({ page }) => {
  const s = fake({ next: "drop_after" });
  await open(page, s);
  await boxA(page).check();
  await agreeButton(page).click();
  const alert = page.getByRole("alert").filter({ hasText: "Chưa gửi được vì mạng đang gián đoạn" });
  await expect(alert).toContainText("Kiểm tra mạng rồi bấm \"Thử lại\"; bấm lại không ghi trùng.");
  await expect(boxA(page)).toBeChecked();
  const retry = page.getByRole("button", { name: "Thử lại", exact: true });
  await retry.click();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  const record = s.calls.filter(c => c.action === "record_agreement");
  expect(record).toHaveLength(2);
  expect(record[1].request_id).toBe(record[0].request_id);
  expect(s.seen.size).toBe(1);
});

test("a changed text (409 stale) clears the choices, shows the alert and the button stays off until the teacher chooses again", async ({ page }) => {
  const s = fake({ next: "stale" });
  await open(page, s);
  await boxA(page).check(); await boxB(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Thỏa thuận vừa được cập nhật nên lựa chọn của bạn chưa được ghi." })).toContainText("xin bạn đọc lại và chọn lại");
  expect(s.calls.filter(c => c.action === "get_agreement_status").length).toBeGreaterThanOrEqual(2);
  // This build still holds the old text, so it offers nothing to agree to until the page is reloaded with the new text.
  await expect(page.getByRole("alert").filter({ hasText: "Chưa hiện được văn bản thỏa thuận mới nhất" })).toBeVisible();
  await expect(agreeButton(page)).toHaveCount(0);
  await expect(later(page)).toBeEnabled();
  expect(s.activated).toBe(false);
});

test("503 agreement_text_unavailable offers no consent button, only Để sau", async ({ page }) => {
  const s = fake({ next: "unavailable" });
  await open(page, s);
  await boxA(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Chưa hiện được văn bản thỏa thuận mới nhất" })).toBeVisible();
  await expect(agreeButton(page)).toHaveCount(0);
  await expect(later(page)).toBeVisible();
});

test("an invitee who chooses Để sau stays waiting: nothing is activated, and Xem lại thỏa thuận brings the screen back", async ({ page }) => {
  const s = fake();
  await open(page, s);
  await later(page).click();
  const waiting = page.getByRole("region", { name: "Lời mời đang chờ" });
  await expect(waiting).toContainText("Lời mời của bạn đang chờ");
  await expect(waiting).toContainText("Bạn chưa đồng ý phần A nên tài khoản giảng viên chưa được kích hoạt.");
  expect(s.activated).toBe(false);
  await expect(page.getByRole("button", { name: "Cá nhân", exact: true })).toHaveCount(0);
  await waiting.getByRole("button", { name: "Xem lại thỏa thuận" }).click();
  await expect(title(page)).toBeVisible();
  await later(page).click();                                      // Để sau again: back to the waiting card
  await expect(waiting).toBeVisible();
  await waiting.getByRole("button", { name: "Xem lại thỏa thuận" }).click();
  await boxA(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  expect(s.activated).toBe(true);
});

test("the screen comes back at every sign-in until the teacher chooses (a reload asks again)", async ({ page }) => {
  const s = fake();
  await open(page, s);
  await later(page).click();
  await expect(page.getByRole("region", { name: "Lời mời đang chờ" })).toBeVisible();
  await page.reload();
  await expect(title(page)).toBeVisible();
});

test("an active teacher who chooses Để sau gets the read-only banner, disabled create tiles with the reason, and Cá nhân still works", async ({ page }) => {
  const s = fake({ active: true });
  await open(page, s);
  await later(page).click();
  const banner = page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" });
  await expect(banner).toContainText("Bạn đang xem ở chế độ chỉ đọc");
  await expect(banner).toContainText("Việc viết bài và xuất bản sẽ mở lại khi bạn đồng ý phần A của thỏa thuận hình ảnh. Bài đã hiện cho học viên vẫn giữ nguyên.");
  const lesson = page.getByRole("button", { name: /^Tạo bài video/ });
  await expect(lesson).toHaveAttribute("aria-disabled", "true");
  await expect(lesson).toContainText("Mở lại khi bạn đồng ý phần A.");
  await lesson.click({ force: true });                           // aria-disabled: nothing opens
  await expect(page.getByRole("form", { name: "Soạn bài video" })).toHaveCount(0);
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  const compose = page.getByRole("button", { name: "Soạn bài mới" });
  await expect(compose).toHaveAttribute("aria-disabled", "true");            // not the native attribute: the reason below stays reachable
  await expect(compose).not.toHaveAttribute("disabled", /.*/);
  await expect(compose).toHaveAccessibleDescription("Mở lại khi bạn đồng ý phần A.");
  await compose.focus(); await expect(compose).toBeFocused();
  await compose.click({ force: true });
  await expect(page.getByRole("form", { name: "Soạn bài video" })).toHaveCount(0);
  expect((await compose.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  const card = page.getByRole("region", { name: "Thỏa thuận hình ảnh", exact: true });
  await expect(card).toContainText("Chưa đồng ý");
  await banner.getByRole("button", { name: "Xem lại thỏa thuận" }).click();
  await expect(title(page)).toBeVisible();
  await boxA(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toHaveCount(0);
  expect(s.calls.filter(c => c.action === "record_agreement")[0]).toMatchObject({ source: "personal", part_a: true });
  await page.getByRole("button", { name: "Bài video của tôi", exact: true }).click();
  await expect(page.getByRole("button", { name: "Soạn bài mới" })).toBeEnabled();
});

test("Cá nhân: withdraw B with a safe default, agree to B later, withdraw A (which also drops B) and the banner appears", async ({ page }) => {
  const s = fake({ active: true, a: true, b: true, written: true, at: "2026-12-20T05:00:00Z" });
  await open(page, s);
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  const card = page.getByRole("region", { name: "Thỏa thuận hình ảnh", exact: true });
  await expect(card).toContainText(`Phiên bản ${VERSION}`);
  await expect(card).toContainText("[email hỗ trợ]");
  const withdrawB = card.getByRole("button", { name: "Rút phần B" });
  await withdrawB.click();
  const dialog = page.getByRole("dialog", { name: "Rút phần B?" });
  await expect(dialog).toContainText("Chúng tôi sẽ ngừng dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của bạn để giới thiệu ứng dụng và khoá học.");
  await expect(dialog).toContainText("Sau khi rút: chúng tôi ngừng dùng cho nội dung mới");
  await expect(dialog.getByRole("button", { name: "Giữ nguyên" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(withdrawB).toBeFocused();
  await withdrawB.click();
  await page.getByRole("dialog", { name: "Rút phần B?" }).getByRole("button", { name: "Rút phần B" }).click();
  await expect(card.getByRole("status")).toContainText("Đã ghi việc rút phần B ngày 21/12/2026. Phần A vẫn còn hiệu lực.");
  expect(s.calls.filter(c => c.action === "withdraw_agreement")[0]).toMatchObject({ part: "b", source: "personal", version_id: VERSION });
  expect(s.b).toBe(false); expect(s.a).toBe(true);
  await card.getByRole("button", { name: "Đồng ý phần B" }).click();
  const ask = page.getByRole("dialog", { name: "Đồng ý phần B?" });
  await expect(ask.getByRole("button", { name: "Hủy" })).toBeFocused();
  const go = ask.getByRole("button", { name: "Đồng ý phần B" });
  await expect(go).toHaveAttribute("aria-disabled", "true");
  await ask.getByRole("checkbox").check();
  await go.click();
  await expect(card.getByRole("button", { name: "Rút phần B" })).toBeVisible();
  expect(s.b).toBe(true);
  await card.getByRole("button", { name: "Rút phần A" }).click();
  const sure = page.getByRole("dialog", { name: "Rút phần A?" });
  await expect(sure).toContainText("Rút phần A cũng là rút phần B.");
  // Honest copy: the page promises nothing the server does not do yet (no hiding of lessons, no server refusal of composing).
  const said = (await sure.innerText()).replace(/\s+/g, " ");
  expect(said).not.toContain("sẽ được gỡ khỏi ứng dụng");
  expect(said).not.toContain("chưa soạn hoặc xuất bản được");
  expect(said).toContain("Sau khi rút: chúng tôi ngừng dùng cho nội dung mới và gỡ khỏi trang web, ứng dụng, cửa hàng trong thời gian hợp lý.");   // the approved sentence, word for word
  await sure.getByRole("button", { name: "Rút phần A" }).click();
  await expect(card.getByRole("status")).toContainText("Trang giảng viên chuyển sang chế độ chỉ đọc cho tới khi bạn đồng ý lại phần A.");
  await expect(card.getByRole("status")).not.toContainText("chưa soạn hoặc xuất bản được");
  expect(s.calls.filter(c => c.action === "withdraw_agreement").pop()).toMatchObject({ part: "a" });
  expect(s.a).toBe(false); expect(s.b).toBe(false);
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toContainText("Bạn đang xem ở chế độ chỉ đọc");
  await expect(card).toContainText("Đã rút");
  await card.getByRole("button", { name: "Đọc lại toàn văn thỏa thuận" }).click();
  await expect(card).toContainText(TEXT.partB.paragraphs[0]);
});

test("a withdraw that loses the connection says so and Thử lại reuses the request id", async ({ page }) => {
  const s = fake({ active: true, a: true, b: true, written: true, at: "2026-12-20T05:00:00Z", next: "drop_after" });
  await open(page, s);
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("region", { name: "Thỏa thuận hình ảnh", exact: true }).getByRole("button", { name: "Rút phần B" }).click();
  const dialog = page.getByRole("dialog", { name: "Rút phần B?" });
  await dialog.getByRole("button", { name: "Rút phần B" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Chưa gửi được vì mạng đang gián đoạn");
  await dialog.getByRole("button", { name: "Thử lại" }).click();
  await expect(dialog).toHaveCount(0);
  const withdraws = s.calls.filter(c => c.action === "withdraw_agreement");
  expect(withdraws).toHaveLength(2);
  expect(withdraws[1].request_id).toBe(withdraws[0].request_id);
});

test("a small phone (360 x 640): no sideways scroll, targets are at least 44 px, both buttons sit in one row", async ({ page }) => {
  await open(page, fake(), { width: 360, height: 640 });
  await expect(title(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const agree = await agreeButton(page).boundingBox();
  const defer = await later(page).boundingBox();
  expect(agree && defer).toBeTruthy();
  expect(Math.abs(agree!.y - defer!.y)).toBeLessThan(2);          // one row
  expect(agree!.height).toBeGreaterThanOrEqual(44);
  for (const box of [await boxA(page).locator("xpath=ancestor::label").boundingBox(), await boxB(page).locator("xpath=ancestor::label").boundingBox()]) expect(box!.height).toBeGreaterThanOrEqual(56);
  await boxA(page).check();
  await expect(agreeButton(page)).toBeInViewport();                // the sticky footer keeps the buttons reachable
});

test("the Owner roster shows the five agreement badges with date and version, and no address or hash", async ({ page }) => {
  const owner = "22222222-2222-4222-8222-222222222222";
  const ids = ["a1", "a2", "a3", "a4", "a5"].map((_, i) => `${i + 1}0000000-0000-4000-8000-000000000000`);
  const row = (user_id: string, status: string, part_a: boolean, part_b: boolean, agreed_version: string | null, last_event_at: string | null) => ({ user_id, active: true, status, part_a, part_b, agreed_version, last_event_at });
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), sessionFor(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(ownerEndpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "read_ai") return reply(route, 200, ownerPayload);
    if (body.action === "teacher_roster") return reply(route, 200, { teachers: ids.map((user_id, i) => ({ user_id, label: `Giảng viên ${i + 1}`, email_masked: "t***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 })), invites: [] });
    return reply(route, 400, { error: "invalid_request" });
  });
  await page.route(teacherEndpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "staff_mfa_status") return reply(route, 200, staffMfaOffStatus("owner"));
    if (body.action === "list_agreement_status") return reply(route, 200, { agreements: { current_version: "teacher-media-0.2", current_text_hash: HASH, required: true, teachers: [
      row(ids[0], "agreed_a_b", true, true, "teacher-media-0.2", "2026-12-21T05:00:00Z"), row(ids[1], "agreed_a", true, false, "teacher-media-0.2", "2026-12-20T05:00:00Z"),
      row(ids[2], "none", false, false, null, null), row(ids[3], "withdrawn_a", false, false, null, "2026-12-19T05:00:00Z"), row(ids[4], "needs_reagree", true, false, "teacher-media-0.1", "2026-12-01T05:00:00Z")] } });
    return reply(route, 200, { status: "sent" });
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Giảng viên", exact: true }).click();
  const items = page.getByRole("region", { name: "Danh sách giảng viên" }).getByRole("list", { name: "Giảng viên" }).getByRole("listitem");
  await expect(items).toHaveCount(5);
  await expect(items.nth(0)).toContainText("Đã đồng ý A và B · 21/12/2026 · teacher-media-0.2");
  await expect(items.nth(1)).toContainText("Đã đồng ý A · 20/12/2026 · teacher-media-0.2");
  await expect(items.nth(2)).toContainText("Chưa đồng ý · (chưa có)");
  await expect(items.nth(3)).toContainText("Đã rút phần A · 19/12/2026");
  await expect(items.nth(4)).toContainText("Cần đồng ý lại: văn bản đã đổi · 01/12/2026 · teacher-media-0.1 (hiện hành: 0.2)");
  const text = await page.getByRole("region", { name: "Danh sách giảng viên" }).innerText();
  expect(text.includes(HASH)).toBe(false);
});

test("needs_reagree: the card shows the A and B the server really holds, offers both withdrawals and Xem lại thỏa thuận, and never says Chưa đồng ý for what is held", async ({ page }) => {
  const s = fake({ active: true, a: true, b: true, old: true, written: true, at: "2026-12-01T05:00:00Z" });
  await open(page, s);
  await later(page).click();                                                           // the text changed, so the screen asks again; Để sau leaves the held choices as they are
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  const card = page.getByRole("region", { name: "Thỏa thuận hình ảnh", exact: true });
  const rows = card.locator(".tma-prow");
  await expect(rows.nth(0)).toContainText("Đã đồng ý bản cũ teacher-media-0.1: cần đồng ý lại");
  await expect(rows.nth(1)).toContainText("Đã đồng ý bản cũ teacher-media-0.1: cần đồng ý lại");
  await expect(rows.nth(0)).not.toContainText("Chưa đồng ý");
  await expect(rows.nth(1)).not.toContainText("Chưa đồng ý");
  await expect(rows.nth(0).getByRole("button", { name: "Rút phần A" })).toBeVisible();
  await expect(rows.nth(0).getByRole("button", { name: "Xem lại thỏa thuận" })).toBeVisible();
  await expect(rows.nth(1).getByRole("button", { name: "Rút phần B" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Đồng ý phần B" })).toHaveCount(0);          // B cannot be added on top of a text that is no longer current
  await rows.nth(1).getByRole("button", { name: "Rút phần B" }).click();
  await page.getByRole("dialog", { name: "Rút phần B?" }).getByRole("button", { name: "Rút phần B" }).click();
  await expect(card.getByRole("status")).toContainText("Đã ghi việc rút phần B ngày 21/12/2026.");
  await expect(card.getByRole("status")).not.toContainText("Phần A vẫn còn hiệu lực");        // A was agreed on the old text: it is not in force
  expect(s.calls.filter(c => c.action === "withdraw_agreement")[0]).toMatchObject({ part: "b", version_id: VERSION });
  await expect(rows.nth(1)).toContainText("Chưa đồng ý");
  await expect(rows.nth(0)).toContainText("Đã đồng ý bản cũ teacher-media-0.1");
  await rows.nth(0).getByRole("button", { name: "Rút phần A" }).click();
  await page.getByRole("dialog", { name: "Rút phần A?" }).getByRole("button", { name: "Rút phần A" }).click();
  await expect(rows.nth(0)).toContainText("Đã rút");
  expect(s.calls.filter(c => c.action === "withdraw_agreement").pop()).toMatchObject({ part: "a" });
});

test("a status read that fails for an active teacher opens the page with a clear notice and Thử lại, never silently; a retry reads again and writes nothing", async ({ page }) => {
  const s = fake({ active: true, status: "503" });
  await open(page, s);
  const notice = page.getByRole("alert").filter({ hasText: "Chưa kiểm tra được thỏa thuận hình ảnh" });
  await expect(notice).toContainText("chưa biết bạn đã đồng ý phần A hay chưa");
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  s.status = "drop";
  await notice.getByRole("button", { name: "Thử lại" }).click();
  await expect(notice).toBeVisible();                                                  // still failing: still says so, and the button is back
  await expect(notice.getByRole("button", { name: "Thử lại" })).toBeVisible();
  s.status = ""; s.a = false;                                                          // the server answers now: part A is not held
  await notice.getByRole("button", { name: "Thử lại" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toContainText("Bạn đang xem ở chế độ chỉ đọc");
  await expect(page.getByRole("button", { name: "Cá nhân", exact: true })).toBeVisible();
  expect(s.calls.filter(c => c.action === "record_agreement" || c.action === "withdraw_agreement")).toHaveLength(0);
  expect(s.calls.filter(c => c.action === "get_agreement_status").length).toBe(3);
});

test("a status read that never answers ends in the same notice (no endless Đang xác minh…)", async ({ page }) => {
  test.setTimeout(60000);
  const s = fake({ active: true, status: "hang" });
  await open(page, s);
  await expect(page.getByRole("status").filter({ hasText: "Đang xác minh quyền giảng viên…" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Chưa kiểm tra được thỏa thuận hình ảnh" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
});

test("a server that does not know the action yet (older Edge) opens the workspace as before, without a notice", async ({ page }) => {
  const s = fake({ active: true, status: "unsupported" });
  await open(page, s);
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "thỏa thuận hình ảnh" })).toHaveCount(0);
});

test("an invitee whose first read fails sees the waiting card with Thử lại; retrying brings the agreement screen, and nothing is activated meanwhile", async ({ page }) => {
  const s = fake({ status: "503" });
  await open(page, s);
  const waiting = page.getByRole("region", { name: "Lời mời đang chờ" });
  await expect(waiting.getByRole("alert")).toContainText("Chưa đọc được thỏa thuận vì mạng hoặc máy chủ đang gián đoạn");
  s.status = "drop";
  await waiting.getByRole("button", { name: "Thử lại" }).click();
  await expect(waiting.getByRole("alert")).toBeVisible();
  await expect(waiting.getByRole("button", { name: "Thử lại" })).toBeVisible();
  s.status = "";
  await waiting.getByRole("button", { name: "Thử lại" }).click();
  await expect(title(page)).toBeVisible();
  expect(s.activated).toBe(false);
  await boxA(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("heading", { name: "Chào bạn, hôm nay bạn muốn làm gì?" })).toBeVisible();
  expect(s.activated).toBe(true);
});

test("Xem lại thỏa thuận on the waiting card: a failed read shows the error and Thử lại instead of nothing", async ({ page }) => {
  const s = fake();
  await open(page, s);
  await later(page).click();
  const waiting = page.getByRole("region", { name: "Lời mời đang chờ" });
  s.status = "503";
  await waiting.getByRole("button", { name: "Xem lại thỏa thuận" }).click();
  await expect(waiting.getByRole("alert")).toContainText("Chưa có lựa chọn nào của bạn được ghi hay đổi");
  s.status = "";
  await waiting.getByRole("button", { name: "Thử lại" }).click();
  await expect(title(page)).toBeVisible();
});

test("from the read-only banner a failed Xem lại thỏa thuận says so with Thử lại", async ({ page }) => {
  const s = fake({ active: true });
  await open(page, s);
  await later(page).click();
  const banner = page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" });
  s.status = "503";
  await banner.getByRole("button", { name: "Xem lại thỏa thuận" }).click();
  const notice = page.getByRole("alert").filter({ hasText: "Chưa mở lại được thỏa thuận hình ảnh" });
  await expect(notice).toBeVisible();
  s.status = "";
  await notice.getByRole("button", { name: "Thử lại" }).click();
  await expect(title(page)).toBeVisible();
});

test("read-only controls keep their reason reachable: aria-disabled and aria-describedby, in the tab order, 44 px, and a click does nothing", async ({ page }) => {
  const s = fake({ active: true });
  await open(page, s);
  await later(page).click();
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toBeVisible();
  const start = page.getByRole("region", { name: "Bắt đầu" }).getByRole("button", { name: "Tạo bài", exact: true });
  await expect(start).toHaveAttribute("aria-disabled", "true");
  await expect(start).not.toHaveAttribute("disabled", /.*/);
  await expect(start).toHaveAccessibleDescription("Mở lại khi bạn đồng ý phần A.");
  await start.click({ force: true });
  await expect(page.getByRole("form", { name: "Soạn bài video" })).toHaveCount(0);
  expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Khóa học của tôi", exact: true }).click();
  const course = page.getByRole("button", { name: "Tạo khóa mới" });
  await expect(course).toHaveAttribute("aria-disabled", "true");
  await expect(course).toHaveAccessibleDescription("Mở lại khi bạn đồng ý phần A.");
  await course.click({ force: true });
  await expect(page.getByRole("heading", { name: "Khóa học của tôi" })).toBeVisible();
  expect((await course.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("409 agreement_text_changed is handled like a stale text: the choices clear, the text is read again and no consent button is offered for text this page does not hold", async ({ page }) => {
  const s = fake({ next: "text_changed" });
  await open(page, s);
  await boxA(page).check(); await boxB(page).check();
  await agreeButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Thỏa thuận vừa được cập nhật nên lựa chọn của bạn chưa được ghi." })).toBeVisible();
  expect(s.calls.filter(c => c.action === "get_agreement_status").length).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("alert").filter({ hasText: "Chưa hiện được văn bản thỏa thuận mới nhất" })).toBeVisible();
  await expect(agreeButton(page)).toHaveCount(0);
  await expect(later(page)).toBeEnabled();
  expect(s.activated).toBe(false);
  expect(s.a).toBe(false);
});

test("Cá nhân: agreeing to B on changed text is refused with the stale notice, but a withdraw answers 200 with the different stored text and the card takes it", async ({ page }) => {
  const s = fake({ active: true, a: true, written: true, at: "2026-12-20T05:00:00Z", next: "text_changed" });
  await open(page, s);
  await page.getByRole("button", { name: "Cá nhân", exact: true }).click();
  const card = page.getByRole("region", { name: "Thỏa thuận hình ảnh", exact: true });
  await card.getByRole("button", { name: "Đồng ý phần B" }).click();
  const ask = page.getByRole("dialog", { name: "Đồng ý phần B?" });
  await ask.getByRole("checkbox").check();
  await ask.getByRole("button", { name: "Đồng ý phần B" }).click();
  await expect(ask.getByRole("alert")).toContainText("Thỏa thuận vừa được cập nhật nên lựa chọn của bạn chưa được ghi.");
  expect(s.b).toBe(false);
  await ask.getByRole("button", { name: "Hủy" }).click();
  await expect(card.getByRole("button", { name: "Đồng ý phần B" })).toHaveCount(0);   // the page does not hold the server's text: no B offered
  await card.getByRole("button", { name: "Rút phần A" }).click();
  await page.getByRole("dialog", { name: "Rút phần A?" }).getByRole("button", { name: "Rút phần A" }).click();
  await expect(card.getByRole("status")).toContainText("Đã ghi việc rút phần A ngày 21/12/2026.");   // 200, no error shown
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toContainText("Đã rút");
  expect(s.a).toBe(false);
  await expect(page.getByRole("region", { name: "Thông báo về thỏa thuận hình ảnh" })).toContainText("Bạn đang xem ở chế độ chỉ đọc");
});
