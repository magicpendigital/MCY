import { expect, test, type Page } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

// Board D1-1 (Owner approved 24/12/2026): "Xem bài học" saves the check-in before it opens Khám phá, and a guest's answer after
// a video lesson is kept on this device. All data here is fictional.
test.use({ viewport: { width: 390, height: 844 } });

const KEY = "mcy.guest.journal.v1";
type StoredEntry = { id: string; kind: string; status: string | null; outcome?: string; lessonTitle?: string; note?: string; pace?: string; observations: { region: string; level: string | null }[] };
const stored = (page: Page) => page.evaluate(key => {
  const raw = localStorage.getItem(key);
  return raw === null ? [] : (JSON.parse(raw) as { version: number; entries: StoredEntry[] }).entries;
}, KEY);
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const footer = (page: Page) => page.locator('[data-testid="flow-fixed-footer"]');
const nav = (page: Page, name: string) => footer(page).getByRole("button", { name, exact: true }).click();
const lessons = (page: Page) => footer(page).getByRole("button", { name: "Xem bài học", exact: true }).click();
const notice = (page: Page) => current(page).getByTestId("checkin-saved-notice");
const discover = (page: Page) => current(page).locator('[data-flow-route="discover"]').getByTestId("free-course-catalog");

async function enterAsGuest(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible();
  if (await start.isVisible()) await start.click();
}
async function openCheckin(page: Page) {
  await current(page).getByRole("button", { name: /^(Bắt đầu check-in|Ghi nhận hôm nay)$/ }).click();
  await expect(current(page).locator(".mcy-checkin-page")).toBeVisible();
}
const chooseStatus = (page: Page, name: string) => current(page).locator(".mcy-body-status-actions").getByRole("button", { name, exact: true }).click();
async function chooseNeck(page: Page) {
  await current(page).getByRole("button", { name: "Cổ: Chạm để ghi" }).click();
  await page.getByRole("button", { name: "Đau nhức", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
}

test("a guest's Xem bài học saves the check-in on this device, says so, and shows no account invitation", async ({ page }) => {
  const outbound: string[] = [];
  page.on("request", request => { if (request.method() !== "GET" && !request.url().startsWith("http://127.0.0.1")) outbound.push(request.url()); });
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseNeck(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveText("Đã lưu trên máy này.");
  await expect(notice(page)).toHaveAttribute("role", "status");
  await expect(page.getByTestId("checkin-invite")).toHaveCount(0);
  const entries = await stored(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ kind: "Ghi riêng", status: "reported", observations: [{ region: "neck", level: "Nhiều" }] });
  // The confirmation goes away by itself and the choice stays available to the finder.
  await expect(current(page).getByTestId("finder-checkin-suggestion")).toBeVisible();
  await expect(notice(page)).toHaveCount(0, { timeout: 9_000 });

  await nav(page, "Hành trình");
  await expect(page.getByText("CHỈ LƯU TRÊN MÁY NÀY", { exact: true })).toBeVisible();
  await page.reload();
  await enterAsGuest(page);
  await nav(page, "Hành trình");
  await expect(page.locator(".mcy-snapshot-list")).toContainText("Cổ");
  await expect(page.locator(".mcy-snapshot-heading h2")).toContainText("Ghi riêng");
  expect(outbound).toEqual([]);
});

test("the same choices are never saved twice; a changed or a new check-in is", async ({ page }) => {
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(await stored(page)).toHaveLength(1);

  // "Chỉ ghi lại" with the very same, already saved choices opens Journey on the one record.
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await footer(page).getByRole("button", { name: "Chỉ ghi lại", exact: true }).click();
  const invite = page.getByTestId("checkin-invite");
  await expect(invite.or(page.getByRole("heading", { name: "Hành trình của bạn" }))).toBeVisible();
  if (await invite.isVisible()) await invite.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  expect(await stored(page)).toHaveLength(1);

  // A new check-in opened from Journey is a new record, even with the same answer.
  await current(page).locator(".mcy-journey-page > .mcy-action").click();
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect.poll(async () => (await stored(page)).length).toBe(2);

  // Changed choices are a new record too.
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await chooseStatus(page, "Khó chịu");
  await lessons(page);
  await expect.poll(async () => (await stored(page)).map(entry => entry.status)).toEqual(["tired", "tired", "uncomfortable"]);
});

// The saved key alone does not count: the record must still be there and be today's.
const tomorrow = () => new Date(Date.now() + 24 * 60 * 60 * 1000);
async function lessonsAgain(page: Page) {
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
}
async function deleteNewestRecord(page: Page) {
  await nav(page, "Hành trình");
  await current(page).locator(".mcy-snapshot-card .mcy-delete-link").click();
  await page.getByRole("button", { name: "Xóa bản ghi", exact: true }).click();
  await expect(current(page).locator(".mcy-journey-empty")).toBeVisible();
}

test("the same choices on a later day are saved again", async ({ page }) => {
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await page.clock.setFixedTime(tomorrow());
  await lessonsAgain(page);
  await expect(notice(page)).toHaveText("Đã lưu trên máy này.");
  await expect.poll(async () => (await stored(page)).length).toBe(2);
});

test("the same choices are saved again after the record was deleted in Journey", async ({ page }) => {
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await deleteNewestRecord(page);
  expect(await stored(page)).toEqual([]);
  await lessonsAgain(page);
  await expect(notice(page)).toHaveText("Đã lưu trên máy này.");
  await expect.poll(async () => (await stored(page)).length).toBe(1);
});

test("nothing chosen, or the feeling part skipped, opens Khám phá without a record or a message", async ({ page }) => {
  await enterAsGuest(page);
  await openCheckin(page);
  await expect(footer(page).getByRole("button", { name: "Chỉ ghi lại", exact: true })).toBeDisabled();
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await chooseStatus(page, "Bỏ qua phần cảm nhận");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(await stored(page)).toEqual([]);
});

const blockStorage = (page: Page) => page.addInitScript(() => {
  const blocked = () => { throw new DOMException("blocked", "SecurityError"); };
  Storage.prototype.setItem = blocked;
  Storage.prototype.getItem = blocked;
});

test("with blocked storage Khám phá says the record is temporary", async ({ page }) => {
  await blockStorage(page);
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã ghi tạm, sẽ mất khi đóng app.");
  await nav(page, "Hành trình");
  await expect(page.locator(".mcy-snapshot-card")).toBeVisible();
});

// ---- A guest's answer after a video lesson ----
// The player area grows while the video opens, so tap only when it has settled.
async function openReflectionFromLesson(page: Page) {
  await current(page).getByRole("button", { name: /Một chút chuyển động nhẹ/ }).first().click();
  await page.getByRole("button", { name: /Phát bài học/ }).click();
  // D1-7: a loaded player says nothing, so wait for the video frame and for the loading line to go.
  await expect(page.locator(".mcy-course-video iframe")).toBeVisible();
  await expect(page.getByTestId("course-player-status")).toHaveCount(0);
  const reflect = page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận" });
  await reflect.scrollIntoViewIfNeeded();
  await reflect.click();
  await expect(page.getByRole("heading", { name: "Sau buổi tập, cơ thể bạn thế nào?" })).toBeVisible();
}
async function openReflection(page: Page) {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await enterAsGuest(page);
  await nav(page, "Khám phá");
  await openReflectionFromLesson(page);
}

test("a guest's answer after a video stays on this device and shows in Journey after a reload", async ({ page }) => {
  await openReflection(page);
  await expect(page.locator(".mcy-note-label small")).toHaveText("Mức cảm nhận được ghi trên máy này, không gửi đi đâu. Phần viết thêm và nhịp buổi chỉ giữ trong lần mở app này.");
  await current(page).getByRole("button", { name: "Dễ chịu hơn", exact: true }).click();
  await current(page).getByRole("button", { name: "Hơi nhanh", exact: true }).click();
  await current(page).locator(".mcy-note-label textarea").fill("Ghi chú thử nghiệm");
  await footer(page).getByRole("button", { name: "Ghi nhận phản hồi" }).click();

  await expect(page.getByRole("heading", { name: "Phản hồi cho phiên này đã được ghi nhận." })).toBeVisible();
  await expect(page.getByTestId("sync-lead")).toHaveText("Đã ghi trên máy này. Xem lại trong Hành trình.");
  await expect(page.locator(".mcy-sync-page .mcy-state-pill")).toHaveText("Chỉ trên máy này");
  await expect(page.locator(".mcy-sync-page")).not.toContainText("Bạn chưa cho phép lưu check-in");
  const entries = await stored(page);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ kind: "Sau tập", outcome: "Dễ chịu hơn", status: null, observations: [] });
  expect(entries[0].lessonTitle).toContain("Một chút chuyển động nhẹ");
  // The note and the pace have no place in the device journal: they last for this app opening only, as the screen says.
  expect(JSON.stringify(entries)).not.toContain("Ghi chú thử nghiệm");
  expect(JSON.stringify(entries)).not.toContain("Hơi nhanh");

  await page.getByRole("button", { name: "Mở hành trình" }).click();
  await expect(page.locator(".mcy-snapshot-card")).toContainText("Cảm nhận chung sau buổi: Dễ chịu hơn");
  await page.reload();
  await enterAsGuest(page);
  await nav(page, "Hành trình");
  await expect(page.getByText("CHỈ LƯU TRÊN MÁY NÀY", { exact: true })).toBeVisible();
  await expect(page.locator(".mcy-snapshot-heading h2")).toContainText("Sau tập");
  await expect(page.locator(".mcy-snapshot-card")).toContainText("Cảm nhận chung sau buổi: Dễ chịu hơn");
  // And it can be deleted like any other record.
  await page.getByRole("button", { name: "Xóa bản ghi này" }).click();
  await page.getByRole("button", { name: "Xóa bản ghi", exact: true }).click();
  await expect.poll(() => stored(page)).toEqual([]);
});

test("a check-in saved on the way to a video is not written again as a before-practice record", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseNeck(page);
  await lessons(page);
  await openReflectionFromLesson(page);
  // The reflection still compares before and after.
  await expect(current(page).locator(".mcy-reflection-region-row")).toHaveCount(1);
  await current(page).getByRole("button", { name: "Như cũ", exact: true }).click();
  await footer(page).getByRole("button", { name: "Ghi nhận phản hồi" }).click();
  await expect(page.getByTestId("sync-lead")).toBeVisible();
  expect((await stored(page)).map(entry => entry.kind)).toEqual(["Ghi riêng", "Sau tập"]);
});

test("a guest who skips the reflection writes nothing and is told so", async ({ page }) => {
  await openReflection(page);
  await footer(page).getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bạn đã chọn bỏ qua phản hồi" })).toBeVisible();
  await expect(page.getByTestId("sync-lead")).toHaveText("Không ghi gì. Bỏ qua không bị tính là tốt hơn hay kém hơn.");
  await expect(page.locator(".mcy-sync-page .mcy-state-pill")).toHaveText("Không ghi");
  await expect(page.locator(".mcy-sync-card p")).toHaveText("Phần vùng cơ thể chưa được ghi.");
  expect(await stored(page)).toEqual([]);
});

test("with blocked storage the reflection screens promise nothing beyond this app opening", async ({ page }) => {
  await blockStorage(page);
  await openReflection(page);
  await current(page).getByRole("button", { name: "Như cũ", exact: true }).click();
  await footer(page).getByRole("button", { name: "Ghi nhận phản hồi" }).click();
  await expect(page.getByTestId("sync-lead")).toHaveText("Máy này đang chặn bộ nhớ, nên ghi nhận chỉ được giữ đến khi bạn đóng hoặc tải lại app. Không gửi đi đâu.");
  await expect(page.locator(".mcy-sync-page .mcy-state-pill")).toHaveText("CHỈ GIỮ TẠM TRONG PHIÊN");
});

// ---- D1-3b (board approved by the Owner 24/12/2026): from "Khó chịu hơn" to the pain screen ----
const PAIN = "Tôi đang đau hoặc khó chịu";
const painLink = (page: Page) => current(page).getByRole("button", { name: PAIN });
const painNotice = (page: Page) => current(page).getByTestId("pain-saved-notice");

for (const width of [320, 390]) test(`the warning and the pain link sit right under the four answers, only for “Khó chịu hơn”, at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
  await openReflection(page);
  await expect(painLink(page)).toHaveCount(0);
  for (const answer of ["Dễ chịu hơn", "Như cũ", "Chưa rõ"]) {
    await current(page).getByRole("button", { name: answer, exact: true }).click();
    await expect(painLink(page)).toHaveCount(0);
    await expect(current(page).locator(".mcy-alert")).toHaveCount(0);
  }
  await current(page).getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await expect(painLink(page)).toBeVisible();
  const box = async (locator: ReturnType<Page["locator"]>) => (await locator.boundingBox())!;
  const answers = await box(current(page).locator(".mcy-reflection-grid")), alert = await box(current(page).locator(".mcy-alert"));
  const link = await box(painLink(page)), pace = await box(current(page).getByRole("heading", { name: /Nhịp buổi này/ }));
  expect(alert.y).toBeGreaterThanOrEqual(answers.y + answers.height);
  expect(alert.y - answers.y - answers.height).toBeLessThanOrEqual(16);
  expect(link.y).toBeGreaterThanOrEqual(alert.y + alert.height);
  expect(link.y + link.height).toBeLessThanOrEqual(pace.y);
  expect(link.height).toBeGreaterThanOrEqual(48);
  expect(link.height).toBeLessThan(60);
  expect(link.x + link.width).toBeLessThanOrEqual(width);
  // Changing the answer takes both away again, and nothing was written.
  await current(page).getByRole("button", { name: "Như cũ", exact: true }).click();
  await expect(painLink(page)).toHaveCount(0);
  expect(await stored(page)).toEqual([]);
});

test("a guest's pain link records the answer once, even on a double tap, then takes the place of the reflection", async ({ page }) => {
  await openReflection(page);
  await current(page).getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await current(page).locator(".mcy-note-label textarea").fill("Ghi chú thử nghiệm");
  await painLink(page).dblclick();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(painNotice(page)).toHaveText("Đã lưu trên máy này.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => (await stored(page)).map(entry => [entry.kind, entry.outcome])).toEqual([["Sau tập", "Khó chịu hơn"]]);
  expect(JSON.stringify(await stored(page))).not.toContain("Ghi chú thử nghiệm");
  // Back goes to the lesson, not to an emptied form.
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await expect(current(page).locator(".mcy-reflection-page")).toHaveCount(0);
  await expect(current(page).getByRole("heading", { level: 1, name: "Một chút chuyển động nhẹ" })).toBeVisible();
  // The pain screen opened from Hôm nay later claims nothing about a save.
  await page.reload();
  await enterAsGuest(page);
  await current(page).getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(painNotice(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await nav(page, "Hành trình");
  await expect(page.locator(".mcy-snapshot-card")).toContainText("Cảm nhận chung sau buổi: Khó chịu hơn");
  expect(await stored(page)).toHaveLength(1);
});

test("the pain screen opened from Hôm nay in the same run does not repeat the saved line", async ({ page }) => {
  await openReflection(page);
  await current(page).getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await painLink(page).click();
  await expect(painNotice(page)).toBeVisible();
  await current(page).getByRole("button", { name: "Về Hôm nay" }).click();
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  await current(page).getByRole("button", { name: PAIN }).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(painNotice(page)).toHaveCount(0);
});

test("with blocked storage the pain screen still opens and says the answer is temporary", async ({ page }) => {
  await blockStorage(page);
  await openReflection(page);
  await current(page).getByRole("button", { name: "Khó chịu hơn", exact: true }).click();
  await painLink(page).click();
  await expect(current(page).getByTestId("chut-pain")).toBeVisible();
  await expect(painNotice(page)).toHaveText("Đã ghi tạm, sẽ mất khi đóng app.");
});

// ---- Signed in ----
const userId = "66666666-6666-4666-8666-666666666666";
const SAVE = "/save_my_checkin_for_current_user_with_current_consent";
async function signIn(page: Page, wellbeing: boolean, onSave: (attempt: number) => "ok" | "fail" | "refuse" | Promise<"ok" | "fail" | "refuse"> = () => "ok") {
  const saves: Record<string, unknown>[] = [];
  const session = { access_token: "fictional-keep-records-token", token_type: "bearer", expires_in: 604800, expires_at: Math.floor(Date.now() / 1000) + 604800, refresh_token: "fictional-refresh", user: { id: userId, aud: "authenticated", role: "authenticated", email: "keep-records@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } };
  await page.addInitScript(auth => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(auth)), session);
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith(SAVE)) {
      saves.push(request.postDataJSON() as Record<string, unknown>);
      const outcome = await onSave(saves.length);
      if (outcome === "fail") return route.abort("failed");
      if (outcome === "refuse") return route.fulfill({ status: 403, json: { code: "42501", message: "Current consent required before saving check-ins" } });
      return route.fulfill({ json: [{ checkin_id: `66000000-0000-4000-8000-00000000000${saves.length}`, created_at: new Date().toISOString() }] });
    }
    if (path.endsWith("/profiles")) return route.fulfill({ json: { user_id: userId, display_name: "Keep Records", locale: "vi-VN", body_display_preference: "neutral" } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: wellbeing } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (path.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    return route.fulfill({ json: path.endsWith("/user") ? session.user : [] });
  });
  await page.goto("/?mode=web");
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
  return saves;
}

test("signed in with consent: one save into the account, then Khám phá says so; no second save", async ({ page }) => {
  const saves = await signIn(page, true);
  await openCheckin(page);
  await chooseNeck(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ p_capture_type: "standalone", p_body_status: "reported", p_expected_user_id: userId });
  expect(await stored(page)).toEqual([]);
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(saves).toHaveLength(1);
});

test("signed in: the same choices are saved again on a later day, as a new record", async ({ page }) => {
  const saves = await signIn(page, true);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  await page.clock.setFixedTime(tomorrow());
  await lessonsAgain(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  expect(saves).toHaveLength(2);
  expect(saves[1].p_local_date).not.toBe(saves[0].p_local_date);
  expect(saves[1].p_idempotency_key).not.toBe(saves[0].p_idempotency_key);
});

test("signed in: the same choices are saved again after the record was deleted in Journey", async ({ page }) => {
  const saves = await signIn(page, true);
  await page.route("https://mcy-playwright.invalid/**/delete_my_checkin", route => route.fulfill({ json: true }));
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  await deleteNewestRecord(page);
  await lessonsAgain(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  expect(saves).toHaveLength(2);
});

test("signed in: a record that cannot be deleted says so without the server's words", async ({ page }) => {
  await signIn(page, true);
  let answer: { status: number; json: unknown } = { status: 500, json: { message: "fictional_server_text" } };
  await page.route("https://mcy-playwright.invalid/**/delete_my_checkin", route => route.fulfill(answer));
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  await nav(page, "Hành trình");
  await current(page).locator(".mcy-snapshot-card .mcy-delete-link").click();
  const remove = page.getByRole("button", { name: "Xóa bản ghi", exact: true });
  await remove.click();
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa xóa được bản ghi.");
  // The app's own sentence for a record the account does not have stays.
  answer = { status: 200, json: false };
  await remove.click();
  await expect(page.locator(".mcy-form-error")).toHaveText("Không tìm thấy bản ghi thuộc tài khoản này.");
});

test("signed in without consent: nothing is written and nothing claims it was", async ({ page }) => {
  const saves = await signIn(page, false);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(saves).toEqual([]);
  expect(await stored(page)).toEqual([]);
});

test("a failed save keeps the choices, says why, retries the same record, and offers a way on without saving", async ({ page }) => {
  let failing = true;
  const saves = await signIn(page, true, () => failing ? "fail" : "ok");
  await openCheckin(page);
  await chooseNeck(page);
  await lessons(page);
  await expect(page.locator(".mcy-form-error")).toHaveText("Chưa lưu được check-in: Kiểm tra mạng rồi thử lại.");
  await expect(page.locator(".mcy-form-error")).toBeInViewport();
  await expect(current(page).locator(".mcy-region-list button.selected")).toContainText("Cổ");
  await expect(footer(page).getByRole("button")).toHaveText(["Xem bài học", "Thử lại bản ghi trước", "Xem bài học, chưa lưu"]);
  const link = footer(page).getByRole("button", { name: "Xem bài học, chưa lưu" });
  await expect(link).toBeInViewport({ ratio: 1 });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  const failed = saves.length;

  // The same record (same idempotency key) goes through later, once.
  failing = false;
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  expect(saves).toHaveLength(failed + 1);
  expect(new Set(saves.map(save => save.p_idempotency_key)).size).toBe(1);
});

test("a failed save does not leave the rest of the app waiting for the account", async ({ page }) => {
  await signIn(page, true, () => "fail");
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await footer(page).getByRole("button", { name: "Xem bài học, chưa lưu" }).click();
  await expect(discover(page)).toBeVisible();
  await nav(page, "Cá nhân");
  await expect(current(page).locator(".mcy-account-home h1")).toHaveText("Chào, Keep Records.");
});

test("Xem bài học while Chỉ ghi lại is still saving opens Khám phá without a second record", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const saves = await signIn(page, true, async () => { await gate; return "ok"; });
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await footer(page).getByRole("button", { name: "Chỉ ghi lại", exact: true }).click();
  await expect.poll(() => saves.length).toBe(1);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  const answered = page.waitForResponse(response => response.url().endsWith(SAVE));
  release();
  await (await answered).finished();
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  expect(saves).toHaveLength(1);
});

// The session ran out and there is no network: nothing can even be sent. The learner still gets the way on.
async function loseSessionAndNetwork(page: Page) {
  await page.route("https://mcy-playwright.invalid/**", route => route.abort("internetdisconnected"));
  await page.evaluate(() => {
    const key = "sb-mcy-playwright-auth-token";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!) as object, expires_at: Math.floor(Date.now() / 1000) - 60 }));
  });
}
const networkLine = "Chưa lưu được check-in: Kiểm tra mạng rồi thử lại.";
for (const button of ["Xem bài học", "Chỉ ghi lại"]) {
  test(`signed in, session expired and offline: ${button} says why in plain words and offers the way on`, async ({ page }) => {
    await page.clock.install();
    const saves = await signIn(page, true);
    await openCheckin(page);
    await chooseStatus(page, "Mệt");
    await loseSessionAndNetwork(page);
    await footer(page).getByRole("button", { name: button, exact: true }).click();
    // The auth client retries the refresh for about half a minute before it gives up.
    await expect.poll(async () => { await page.clock.runFor(5_000); return page.locator(".mcy-form-error").count(); }).toBe(1);
    await expect(page.locator(".mcy-form-error")).toHaveText(networkLine);
    await footer(page).getByRole("button", { name: "Xem bài học, chưa lưu" }).click();
    await expect(discover(page)).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
    expect(saves).toEqual([]);
  });
}

for (const button of ["Xem bài học", "Chỉ ghi lại"]) {
  test(`a refused save never shows the server's own text (${button})`, async ({ page }) => {
    await signIn(page, true, () => "refuse");
    await openCheckin(page);
    await chooseStatus(page, "Mệt");
    await footer(page).getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator(".mcy-form-error")).toHaveText(networkLine);
    await expect(footer(page).getByRole("button", { name: "Xem bài học, chưa lưu" })).toBeVisible();
  });
}

test("a save that never gets an answer offers the way on, and the retry is the same record", async ({ page }) => {
  test.setTimeout(45_000);
  let answering = false;
  const saves = await signIn(page, true, () => answering ? "ok" : new Promise<"ok">(() => {}));
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await expect.poll(() => saves.length).toBe(1);
  const unsaved = footer(page).getByRole("button", { name: "Xem bài học, chưa lưu" });
  // Not at once: a slow network still has a few seconds to answer.
  await page.waitForTimeout(4_000);
  await expect(unsaved).toHaveCount(0);
  await expect(page.locator(".mcy-form-error")).toHaveText(networkLine, { timeout: 12_000 });
  await expect(unsaved).toBeVisible();

  answering = true;
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu vào tài khoản.");
  expect(saves).toHaveLength(2);
  expect(saves[1].p_idempotency_key).toBe(saves[0].p_idempotency_key);
});

// A guest who already saved on the device, then signs in inside the app (maybe someone else, on a shared phone).
async function accountBehindCode(page: Page, consented: boolean) {
  const saves: unknown[] = [];
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "keep-records@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
  const session = { access_token: "fictional-keep-records-token", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "fictional-refresh", user };
  let consents = consented ? { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } : emptyConsentState;
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/auth/v1/otp")) return route.fulfill({ json: {} });
    if (path.endsWith("/auth/v1/verify")) return route.fulfill({ json: session });
    if (path.endsWith(SAVE)) { saves.push(request.postDataJSON()); return route.fulfill({ json: [{ checkin_id: "66000000-0000-4000-8000-000000000001", created_at: new Date().toISOString() }] }); }
    if (path.endsWith("/record_my_consent")) {
      const body = request.postDataJSON() as { p_purpose: string; p_action: string };
      consents = { ...consents, [body.p_purpose]: body.p_action === "granted" };
      return route.fulfill({ json: {} });
    }
    if (path.endsWith("/profiles")) return route.fulfill({ json: { user_id: userId, display_name: "Keep Records", locale: "vi-VN", body_display_preference: "neutral" } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: consents });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (path.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    return route.fulfill({ json: path.endsWith("/user") ? user : [] });
  });
  return saves;
}
async function enterCode(page: Page) {
  await page.getByLabel("Địa chỉ email").fill("keep-records@example.test");
  await page.getByRole("button", { name: /^Gửi mã( xác minh)?$/ }).click();
  await page.getByLabel("Mã xác minh").fill("12345678");
  await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
}

test("signing in does not carry a check-in the guest already saved into the account", async ({ page }) => {
  const saves = await accountBehindCode(page, true);
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseNeck(page);
  await lessons(page);
  await expect(notice(page)).toHaveText("Đã lưu trên máy này.");
  await nav(page, "Cá nhân");
  await current(page).getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await enterCode(page);
  await expect(current(page).locator(".mcy-account-home h1")).toHaveText("Chào, Keep Records.");
  await nav(page, "Hôm nay");
  await openCheckin(page);
  await expect(current(page).locator(".mcy-region-list button.selected")).toHaveCount(0);
  await lessons(page);
  await expect(discover(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(saves).toEqual([]);
  // The guest's own record is still on the device.
  expect(await stored(page)).toHaveLength(1);
});

test("creating an account afterwards offers no draft to move and writes no check-in", async ({ page }) => {
  const saves = await accountBehindCode(page, false);
  await enterAsGuest(page);
  await openCheckin(page);
  await chooseStatus(page, "Mệt");
  await lessons(page);
  await current(page).getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  await current(page).getByRole("button", { name: "Lưu bài này" }).click();
  await page.getByRole("button", { name: "Quay lại", exact: true }).click();
  await page.getByRole("button", { name: "Tạo tài khoản để giữ khi đổi máy" }).click();
  await enterCode(page);
  await page.getByRole("button", { name: /Để sau|Bỏ qua/ }).click();
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
  await expect(current(page).getByText("Nháp check-in trong phiên này")).toHaveCount(0);
  await expect(footer(page).getByRole("button", { name: "Bỏ nháp" })).toHaveCount(0);
  await current(page).getByRole("button", { name: /Tôi đã đọc và đồng ý/ }).click();
  await current(page).locator(".mcy-consent-card", { hasText: "Lưu check-in cơ thể" }).getByRole("button").click();
  await footer(page).getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await expect(discover(page)).toBeVisible();
  expect(saves).toEqual([]);
});
