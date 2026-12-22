import { expect, test, type Page, type Route } from "@playwright/test";
import { answerStaffMfaOff, staffMfaOffBody } from "./support/staffMfaOff";
import { TEACHER_MEDIA_AGREEMENT_TEXT_HASH as HASH } from "../supabase/functions/_shared/teacherMediaAgreementContract";

// Boards TM8 (notice and queue) and TM9 (per-lesson review), Owner approved 21/12/2026. A fictional Owner against the isolated .invalid
// backend; the fake owner control plane keeps the withdrawal cases the way plan section 16 says the real one should (one decision per
// request id, 409 withdrawal_item_changed when the expected state is old, live classes and proposals only keep). Fixtures are UI
// evidence: they prove what the screens send and show, not the Edge, RLS, the database, TalkBack or any device.
const ownerEndpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacherEndpoint = "https://mcy-playwright.invalid/functions/v1/teacher-control-plane";
const owner = "22222222-2222-4222-8222-222222222222";
const T1 = "10000000-0000-4000-8000-000000000001";
const T2 = "10000000-0000-4000-8000-000000000002";
const T3 = "10000000-0000-4000-8000-000000000003";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ownerPayload = { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" };
const sessionFor = (id: string, email: string) => ({ access_token: `fictional-${id}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

const DAY = 86400000;
const two = (n: number) => (n < 10 ? "0" : "") + n;
const dmy = (iso: string) => { const d = new Date(iso); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
// Three whole days and an hour ago, so the queue says "chờ 3 ngày" on any clock.
const WITHDRAWN = new Date(Date.now() - 3 * DAY - 3600000).toISOString();
const HANDLED_AT = "2026-12-15T05:00:00Z";
const DECIDED_AT = "2026-12-16T05:00:00Z";

type Item = { item_id: string; kind: "lesson" | "live_class" | "proposal"; title: string; state: "waiting" | "removed" | "kept"; decided_at: string | null; reason: string | null };
type Case = { case_id: string; teacher_user_id: string; withdrawn_at: string; status: "pending" | "handled"; reagreed_at: string | null; items: Item[] };
type Fake = {
  cases: Case[];
  /** What the next decide does instead of working: a 409, a 503, or a dropped connection before the server saw it. */
  next: "" | "409" | "404" | "503" | "drop";
  /** What withdrawal_summary does: answer, 500, or an older server that does not know the action. */
  summary: "" | "500" | "unsupported";
  decides: Record<string, any>[]; reads: string[];
  seen: Map<string, Item>;
};

const lesson = (id: string, title: string, state: Item["state"] = "waiting", reason: string | null = null): Item =>
  ({ item_id: id, kind: "lesson", title, state, decided_at: state === "waiting" ? null : DECIDED_AT, reason });
const baseCases = (): Case[] => [
  { case_id: "c1", teacher_user_id: T1, withdrawn_at: WITHDRAWN, status: "pending", reagreed_at: null, items: [
    lesson("L1", "Thở chậm buổi sáng"),
    { item_id: "6a0c1f52-1111-4111-8111-000000000001", kind: "live_class", title: "Lớp trực tiếp mẫu", state: "waiting", decided_at: null, reason: null },
  ] },
  { case_id: "c2", teacher_user_id: T3, withdrawn_at: HANDLED_AT, status: "handled", reagreed_at: null, items: [
    lesson("L2", "Giãn vai mẫu", "removed", "Bài có hình giảng viên."), lesson("L3", "Ngồi thiền mẫu", "kept", "Chỉ có giọng đọc của MCY."),
  ] },
];
const fake = (over: Partial<Fake> = {}): Fake => ({ cases: baseCases(), next: "", summary: "", decides: [], reads: [], seen: new Map(), ...over });

const counts = (s: Fake) => {
  const pending = s.cases.filter(c => c.status === "pending");
  return { pending_cases: pending.length, pending_items: pending.reduce((n, c) => n + c.items.filter(i => i.state === "waiting").length, 0) };
};
const roster = { teachers: [
  { user_id: T1, label: "Giảng viên Mẫu 1", email_masked: "g***@example.test", verified: true, profile_active: false, role_active: false, since: "2026-11-20T03:00:00Z", lessons: 1, courses: 0, waiting: 0 },
  { user_id: T2, label: "Giảng viên Mẫu 2", email_masked: "g***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 0, courses: 0, waiting: 0 },
  { user_id: T3, label: "Giảng viên Mẫu 3", email_masked: "g***@example.test", verified: true, profile_active: true, role_active: true, since: "2026-11-20T03:00:00Z", lessons: 2, courses: 0, waiting: 0 },
], invites: [] };

async function open(page: Page, s: Fake, viewport?: { width: number; height: number }) {
  if (viewport) await page.setViewportSize(viewport);
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), sessionFor(owner, "owner@example.test"));
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(ownerEndpoint, async route => {
    const body = route.request().postDataJSON();
    s.reads.push(body.action);
    if (body.action === "read_ai") return reply(route, 200, ownerPayload);
    if (body.action === "staff_mfa_status" || body.action === "staff_mfa_reset_log") return answerStaffMfaOff(route, body.action, "owner");
    if (body.action === "teacher_roster") return reply(route, 200, roster);
    if (body.action === "withdrawal_summary") {
      if (s.summary === "500") return reply(route, 500, { error: "owner_service_unavailable" });
      if (s.summary === "unsupported") return reply(route, 400, { error: "unsupported_action" });
      return reply(route, 200, counts(s));
    }
    if (body.action === "list_withdrawal_cases") return reply(route, 200, { cases: s.cases.filter(c => c.status === body.filter), ...counts(s) });
    if (body.action === "read_content") return reply(route, 200, { version: { kind: "video_lesson", title: "Thở chậm buổi sáng", seq: 2, payload: { summary: "Một bài thở ngắn.", youtubeId: "abcdefghijk", durationLabel: "8 phút", orientation: "portrait" } } });
    if (body.action === "decide_withdrawal_item") {
      s.decides.push(body);
      if (s.next === "drop") { s.next = ""; return route.abort("connectionreset"); }
      if (s.next === "503") { s.next = ""; return reply(route, 503, { error: "owner_service_unavailable" }); }
      if (s.next === "409") { s.next = ""; return reply(route, 409, { error: "withdrawal_item_changed" }); }
      if (s.next === "404") { s.next = ""; return reply(route, 404, { error: "withdrawal_item_not_found" }); }
      const replay = s.seen.get(body.request_id);
      if (replay) return reply(route, 200, { item: replay, changed: false });
      const c = s.cases.filter(x => x.case_id === body.case_id)[0];
      const item = c?.items.filter(i => i.item_id === body.item_id)[0];
      if (!c || !item) return reply(route, 404, { error: "withdrawal_item_not_found" });
      if (item.state !== body.expected_state) return reply(route, 409, { error: "withdrawal_item_changed" });
      if (item.kind !== "lesson" && body.decision === "remove") return reply(route, 400, { error: "withdrawal_decision_not_allowed" });
      const reason = String(body.reason ?? "");
      if (reason.trim().length < 1 || reason.length > 500) return reply(route, 400, { error: "invalid_withdrawal_request" });
      item.state = body.decision === "remove" ? "removed" : "kept"; item.decided_at = "2026-12-21T05:00:00Z"; item.reason = reason;
      if (c.items.every(i => i.state !== "waiting")) c.status = "handled";
      s.seen.set(body.request_id, { ...item });
      return reply(route, 200, { item: { ...item }, changed: true, ...(item.state === "removed" ? { snapshotSynced: true } : {}) });
    }
    return reply(route, 400, { error: "unsupported_action" });
  });
  await page.route(teacherEndpoint, route => {
    const body = route.request().postDataJSON();
    const quiet = staffMfaOffBody(body.action, "owner");
    if (body.action === "list_agreement_status") return reply(route, 200, { agreements: { current_version: "teacher-media-0.2", current_text_hash: HASH, required: true, teachers: [
      { user_id: T1, active: false, status: "withdrawn_a", part_a: false, part_b: false, agreed_version: null, last_event_at: WITHDRAWN },
      { user_id: T2, active: true, status: "withdrawn_a", part_a: false, part_b: false, agreed_version: null, last_event_at: "2026-12-10T05:00:00Z" },
      { user_id: T3, active: true, status: "withdrawn_a", part_a: false, part_b: false, agreed_version: null, last_event_at: HANDLED_AT },
    ] } });
    return quiet ? reply(route, 200, quiet) : reply(route, 400, { error: "unsupported_action" });
  });
  await page.goto("/?workspace=owner");
}

const tabs = (page: Page) => page.getByRole("navigation", { name: "Các phần quản trị" });
const queueTable = (page: Page) => page.getByRole("table", { name: "Hàng đợi xem bài" });
async function openReview(page: Page) {
  await page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" }).getByRole("button", { name: "Mở" }).click();
  await queueTable(page).getByRole("button", { name: "Xem Giảng viên Mẫu 1" }).click();
  await expect(page.getByRole("heading", { name: "Giảng viên Mẫu 1", level: 3 })).toBeFocused();
}
const card = (page: Page, title: string) => page.getByRole("group", { name: title });

test("TM8: home line, tab count, strip, bell and roster column show the waiting work and open the queue", async ({ page }) => {
  const s = fake();
  await open(page, s);
  const home = page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" });
  await expect(home).toContainText("Xem bài sau khi giảng viên rút phần A");
  await expect(home).toContainText("1 giảng viên · 2 bài chờ bạn quyết");
  await expect(tabs(page).getByRole("button", { name: "Giảng viên, 1 việc cần xem" })).toBeVisible();
  expect(s.reads).not.toContain("list_withdrawal_cases");                     // the queue loads only when opened

  await tabs(page).getByRole("button", { name: "Giảng viên, 1 việc cần xem" }).click();
  const strip = page.getByRole("region", { name: "Việc cần Owner xem" });
  await expect(strip).toContainText("1 giảng viên đã rút phần A. 2 bài đang hiện chờ bạn quyết.");
  await expect(strip).toContainText("Bài chưa quyết vẫn hiện cho học viên.");
  const items = page.getByRole("region", { name: "Danh sách giảng viên" }).getByRole("list", { name: "Giảng viên" }).getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("Việc xem bài: Chờ xem · 2 bài");
  await expect(items.nth(0)).toContainText("Đã kết thúc hoặc chưa có quyền");      // 8.8: the stopped account keeps its row
  await expect(items.nth(1)).toContainText("Việc xem bài: Không có bài đang hiện");
  await expect(items.nth(2)).toContainText("Việc xem bài: Đã xử lý · 1 gỡ, 1 giữ");
  await items.nth(2).getByRole("button", { name: "Xem lại" }).click();
  await expect(page.getByRole("heading", { name: "Giảng viên Mẫu 3", level: 3 })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Đã xem xong 2 bài: 1 bài đã gỡ, 1 bài giữ lại." })).toBeVisible();

  await tabs(page).getByRole("button", { name: "Lớp trực tuyến" }).click();
  const bell = page.getByRole("region", { name: "Chuông thông báo của Owner" });
  await expect(bell).toContainText("Giảng viên Mẫu 1 đã rút phần A");
  await expect(bell).toContainText(`2 bài đang hiện chờ bạn xem · ${dmy(WITHDRAWN)} · trong app`);
  await bell.getByRole("button", { name: "Mở hàng đợi xem bài" }).click();
  await expect(page.getByRole("heading", { name: "Xem bài sau khi giảng viên rút phần A" })).toBeFocused();
});

test("TM8 queue: filters with aria-pressed, the six columns, pending first, chờ N ngày, footer, and back to the right row", async ({ page }) => {
  await open(page, fake());
  await page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" }).getByRole("button", { name: "Mở" }).click();
  await expect(page.getByText("Giảng viên rút phần A không làm bài tự bị gỡ. Bạn xem và quyết từng bài.")).toBeVisible();
  const filters = page.getByRole("group", { name: "Lọc hàng đợi" });
  await expect(filters.getByRole("button", { name: "Chờ xem (1)" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Đã xử lý (1)" })).toHaveAttribute("aria-pressed", "false");
  const table = queueTable(page);
  await expect(table.getByRole("columnheader")).toHaveText(["Giảng viên", "Ngày rút", "Bài cần xem", "Đã quyết", "Trạng thái", "Mở"]);
  await expect(table.getByRole("row")).toHaveCount(2);
  const first = table.getByRole("row").nth(1);
  await expect(first).toContainText("Giảng viên Mẫu 1Tài khoản đã ngừng");
  await expect(first).toContainText(`${dmy(WITHDRAWN)}chờ 3 ngày`);
  await expect(first).toContainText("0 trên 2");
  await expect(first).toContainText("Chờ xem");
  await filters.getByRole("button", { name: "Tất cả (2)" }).click();
  await expect(filters.getByRole("button", { name: "Tất cả (2)" })).toHaveAttribute("aria-pressed", "true");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("row").nth(2)).toContainText("Giảng viên Mẫu 3Tài khoản đang hoạt động");
  await expect(table.getByRole("row").nth(2)).toContainText("2 trên 2");
  await expect(table.getByRole("row").nth(2)).not.toContainText("chờ");
  await expect(page.getByText("Chỉ hiện giảng viên đã rút phần A và còn bài đang hiện lúc rút. Không hiện email hay mã tài khoản.")).toBeVisible();
  await expect(page.locator(".owx-queue")).not.toContainText("@example.test");
  await table.getByRole("button", { name: "Xem Giảng viên Mẫu 1" }).click();
  await page.getByRole("button", { name: "← Quay lại hàng đợi" }).first().click();
  await expect(table.getByRole("button", { name: "Xem Giảng viên Mẫu 1" })).toBeFocused();
});

test("TM9: remove needs a reason, a confirmation box with focus on its title; Escape closes; the decision is sent once with its request id", async ({ page }) => {
  const s = fake();
  await open(page, s);
  await openReview(page);
  await expect(page.getByRole("note")).toHaveText("Bài chỉ bị gỡ khi bạn bấm \"Gỡ khỏi học viên\". Bài chưa quyết vẫn hiện cho học viên. Bản nháp của giảng viên luôn còn.");
  await expect(page.getByText(`Đã rút phần A · ${dmy(WITHDRAWN)}`)).toBeVisible();
  await expect(page.getByText("Chờ xem · đã quyết 0 trên 2")).toBeVisible();
  const l1 = card(page, "Thở chậm buổi sáng");
  await expect(l1).toContainText("Chưa rõ, bấm \"Xem trước\" để kiểm");
  // Q9 and the contract: a live class has no "Gỡ khỏi học viên", only "Giữ lại"; nothing decides several lessons at once.
  await expect(card(page, "Lớp trực tiếp mẫu").getByRole("button", { name: "Gỡ khỏi học viên" })).toHaveCount(0);
  await expect(card(page, "Lớp trực tiếp mẫu").getByRole("button", { name: "Giữ lại" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  const remove = l1.getByRole("button", { name: "Gỡ khỏi học viên" });
  await remove.click();
  await expect(remove).toHaveAttribute("aria-expanded", "true");
  const reason = l1.getByRole("textbox", { name: "Lý do gỡ bài này" });
  await expect(reason).toHaveAttribute("aria-required", "true");
  await expect(reason).toHaveCSS("font-size", "16px");
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(l1.getByRole("alert")).toHaveText("Hãy viết lý do trước khi tiếp tục.");
  await expect(reason).toHaveAttribute("aria-invalid", "true");
  await expect(reason).toBeFocused();
  await reason.fill("  Bài có hình giảng viên.  ");
  await expect(l1.getByText("23 trên 500 ký tự")).toBeVisible();
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  const dialog = page.getByRole("dialog", { name: "Gỡ bài này khỏi học viên?" });
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog.getByRole("heading", { name: "Gỡ bài này khỏi học viên?" })).toBeFocused();
  await expect(dialog).toContainText("Bài \"Thở chậm buổi sáng\" sẽ không còn hiện cho học viên trong ứng dụng, kể cả ở danh mục và khóa. Bản nháp của giảng viên vẫn còn. Lý do của bạn được ghi lại.");
  await expect(dialog).toContainText("Lý do của bạnBài có hình giảng viên.");
  // Tab stays inside the box.
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Quay lại" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Gỡ khỏi học viên" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Quay lại" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(s.decides).toHaveLength(0);
  await expect(reason).toHaveValue("  Bài có hình giảng viên.  ");
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  await dialog.getByRole("button", { name: "Gỡ khỏi học viên" }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.decides).toHaveLength(1);
  expect(s.decides[0]).toMatchObject({ action: "decide_withdrawal_item", case_id: "c1", item_id: "L1", decision: "remove", reason: "Bài có hình giảng viên.", expected_state: "waiting" });
  expect(s.decides[0].request_id).toMatch(UUID);
  await expect(l1).toContainText("Đã gỡ · 21/12/2026");
  await expect(l1).toContainText("Không còn hiện cho học viên. Bản nháp của giảng viên vẫn còn.");
  await expect(l1).toContainText("Lý do của OwnerBài có hình giảng viên.");
  await expect(page.getByText("Chờ xem · đã quyết 1 trên 2")).toBeVisible();
  // The decided lesson moves below the one still waiting.
  await expect(page.locator(".owx-item").first()).toContainText("Lớp trực tiếp mẫu");
});

test("TM9: keep shows the ⚑ pháp lý box; deciding the last lesson shows state C; Đổi quyết định reuses the boxes (Q4)", async ({ page }) => {
  const s = fake();
  s.cases[0].items[0] = lesson("L1", "Thở chậm buổi sáng", "removed", "Đã gỡ trước.");
  await open(page, s);
  await openReview(page);
  const lc = card(page, "Lớp trực tiếp mẫu");
  await lc.getByRole("button", { name: "Giữ lại" }).click();
  await lc.getByRole("textbox", { name: "Lý do giữ bài này" }).fill("Lớp đã có học viên đăng ký.");
  await lc.getByRole("button", { name: "Tiếp tục" }).click();
  const keep = page.getByRole("dialog", { name: "Giữ bài này lại?" });
  await expect(keep).toContainText("Bài \"Lớp trực tiếp mẫu\" tiếp tục hiện cho học viên, kể cả hình ảnh hoặc giọng nói của giảng viên đã rút phần A. Lý do của bạn được ghi lại. Giảng viên chỉ được báo kết quả, không kèm lý do.");
  await expect(keep).toContainText("⚑ pháp lý");
  await keep.getByRole("button", { name: "Giữ lại" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã xem xong 2 bài: 1 bài đã gỡ, 1 bài giữ lại." })).toContainText("Hàng trong hàng đợi chuyển sang \"Đã xử lý\". Bạn vẫn xem lại lý do và đổi quyết định được.");
  // Q4: removed → keep opens the keep box.
  const l1 = card(page, "Thở chậm buổi sáng");
  await l1.getByRole("button", { name: "Đổi quyết định" }).click();
  await l1.getByRole("textbox", { name: "Lý do giữ bài này" }).fill("Giảng viên gửi lại bản không có hình.");
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByRole("dialog", { name: "Giữ bài này lại?" })).toContainText("⚑ pháp lý");
  await page.getByRole("dialog").getByRole("button", { name: "Quay lại" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The tab count is gone once nothing waits.
  await expect(tabs(page).getByRole("button", { name: "Giảng viên", exact: true })).toBeVisible();
});

for (const code of ["409", "404"] as const) test(`TM9 state G: a ${code} (changed or no longer in the case) writes nothing and asks to reload; Tải lại trang reads again`, async ({ page }) => {
  const s = fake({ next: code });
  await open(page, s);
  await openReview(page);
  const l1 = card(page, "Thở chậm buổi sáng");
  await l1.getByRole("button", { name: "Giữ lại" }).click();
  await l1.getByRole("textbox", { name: "Lý do giữ bài này" }).fill("Giữ.");
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Giữ lại" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Bài này vừa có người xử lý hoặc vừa đổi. Hãy tải lại trang để xem tình trạng mới nhất." });
  await expect(alert).toBeVisible();
  await expect(l1).toContainText("Chờ xem");
  const before = s.reads.filter(a => a === "list_withdrawal_cases").length;
  await alert.getByRole("button", { name: "Tải lại trang" }).click();
  await expect(alert).toHaveCount(0);
  await expect.poll(() => s.reads.filter(a => a === "list_withdrawal_cases").length).toBeGreaterThan(before);
});

test("TM9 states E and F: a failed save keeps the reason and resends the same request id; offline disables Gỡ and Giữ", async ({ page }) => {
  const s = fake({ next: "503" });
  await open(page, s);
  await openReview(page);
  const l1 = card(page, "Thở chậm buổi sáng");
  await l1.getByRole("button", { name: "Gỡ khỏi học viên" }).click();
  await l1.getByRole("textbox", { name: "Lý do gỡ bài này" }).fill("Có hình giảng viên.");
  await l1.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Gỡ khỏi học viên" }).click();
  const failed = l1.getByRole("alert").filter({ hasText: "Chưa lưu được quyết định. Chưa có bài nào bị đổi. Lý do của bạn vẫn còn ở khung, hãy thử lại." });
  await expect(failed).toBeVisible();
  await expect(l1.getByRole("textbox", { name: "Lý do gỡ bài này" })).toHaveValue("Có hình giảng viên.");
  s.next = "drop";
  await failed.getByRole("button", { name: "Thử lại" }).click();
  const offline = page.getByRole("alert").filter({ hasText: "Chưa có mạng. Bạn xem được trang này, nhưng chưa quyết được. Khi có mạng lại, hãy bấm \"Thử lại\"." });
  await expect(offline).toBeVisible();
  await expect(card(page, "Lớp trực tiếp mẫu").getByRole("button", { name: "Giữ lại" })).toHaveAttribute("aria-disabled", "true");
  await card(page, "Lớp trực tiếp mẫu").getByRole("button", { name: "Giữ lại" }).dispatchEvent("click");   // aria-disabled: Playwright would wait forever
  await expect(card(page, "Lớp trực tiếp mẫu").getByRole("textbox")).toHaveCount(0);
  await offline.getByRole("button", { name: "Thử lại" }).click();
  await expect(l1).toContainText("Đã gỡ · 21/12/2026");
  await expect(offline).toHaveCount(0);
  expect(s.decides).toHaveLength(3);
  expect(new Set(s.decides.map(d => d.request_id)).size).toBe(1);                // one request id for every resend
});

test("TM9 states A and D: nothing shown, and a teacher who agreed again", async ({ page }) => {
  const s = fake();
  s.cases.push({ case_id: "c3", teacher_user_id: T2, withdrawn_at: "2026-12-10T05:00:00Z", status: "pending", reagreed_at: null, items: [] });
  s.cases[0].reagreed_at = "2026-12-20T05:00:00Z";
  await open(page, s);
  await page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" }).getByRole("button", { name: "Mở" }).click();
  await queueTable(page).getByRole("button", { name: "Xem Giảng viên Mẫu 2" }).click();
  await expect(page.getByText("Không cần làm gì")).toBeVisible();
  await expect(page.getByText("Giảng viên này không có bài nào đang hiện cho học viên.")).toBeVisible();
  await page.getByRole("button", { name: "← Quay lại hàng đợi" }).first().click();
  await queueTable(page).getByRole("button", { name: "Xem Giảng viên Mẫu 1" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Giảng viên đã đồng ý lại phần A ngày ${dmy("2026-12-20T05:00:00Z")}.` }))
    .toContainText("Các bài chưa quyết không cần xem nữa. Bài bạn đã gỡ vẫn giữ trạng thái \"Đã gỡ\" cho đến khi bạn đổi.");
  await expect(card(page, "Thở chậm buổi sáng").getByRole("button", { name: "Gỡ khỏi học viên" })).toHaveCount(0);
});

test("Xem trước shows the lesson as learners see it, with the click-to-load video", async ({ page }) => {
  await open(page, fake());
  await openReview(page);
  const l1 = card(page, "Thở chậm buổi sáng");
  await l1.getByRole("button", { name: "Xem trước" }).click();
  await expect(l1.getByRole("button", { name: "Xem trước" })).toHaveAttribute("aria-expanded", "true");
  await expect(l1).toContainText("Một bài thở ngắn.");
  await expect(l1.locator("iframe")).toHaveCount(0);
});

test("390 px: queue cards instead of the table, full-width 48 px buttons, every target at least 44 px, no sideways scroll", async ({ page }) => {
  await open(page, fake(), { width: 390, height: 844 });
  const home = page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" });
  await home.getByRole("button", { name: "Mở" }).click();
  await expect(queueTable(page)).toBeHidden();
  const cards = page.getByRole("list", { name: "Hàng đợi xem bài" });
  await expect(cards.getByRole("listitem").first()).toContainText(`Rút ngày ${dmy(WITHDRAWN)} · 2 bài cần xem · đã quyết 0 trên 2 · tài khoản đã ngừng`);
  for (const b of await page.locator(".owx-queue button").all()) {
    const box = await b.boundingBox();
    if (box) expect(box.height).toBeGreaterThanOrEqual(44);
  }
  const open1 = cards.getByRole("button", { name: "Xem Giảng viên Mẫu 1" });
  const box = await open1.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
  expect(box!.width).toBeGreaterThan(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await open1.click();
  const l1 = card(page, "Thở chậm buổi sáng");
  for (const b of await l1.getByRole("button").all()) {
    const bb = await b.boundingBox();
    expect(bb!.height).toBeGreaterThanOrEqual(48);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

for (const summary of ["500", "unsupported"] as const) {
  test(`silent reads: a summary answered ${summary} shows no count, no strip, no home line and no withdrawal alert`, async ({ page }) => {
    const s = fake({ summary });
    await open(page, s);
    await expect(tabs(page).getByRole("button", { name: "Giảng viên", exact: true })).toBeVisible();
    await expect.poll(() => s.reads.includes("withdrawal_summary")).toBe(true);
    await expect(page.getByRole("region", { name: "Trang đầu của Owner: việc cần làm" })).toHaveCount(0);
    await tabs(page).getByRole("button", { name: "Giảng viên", exact: true }).click();
    await expect(page.getByRole("region", { name: "Việc cần Owner xem" })).toHaveCount(0);
    await expect(page.getByRole("alert").filter({ hasText: /rút phần A|hàng đợi/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Nhập mã 6 số" })).toHaveCount(0);   // a failed summary never opens the code screen
  });
}
