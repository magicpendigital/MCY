import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

test.use({ viewport: { width: 390, height: 844 } });

// Bài đã lưu theo tài khoản (plan 2026-12-01-bai-da-luu-tai-khoan, board R2c approved by the Owner 1/12). A fictional
// signed-in learner against the isolated .invalid backend; `learner-practice` is a fixture. This proves what the app sends
// and shows, not the staging function, RLS, two real browsers or a real device.
const origin = "https://mcy-playwright.invalid";
const key = "sb-mcy-playwright-auth-token";
const A = "44444444-4444-4444-8444-444444444444";
const session = {
  access_token: "fictional-sync-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "sync-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const ACCOUNT_CACHE = `mcy.savedLessons.v1:${A}`;
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const savedMemory = (saved: { courseId: string; lessonId: string; savedAt?: string }[]) => JSON.stringify({ saved, opened: [], last: null, progress: {} });

type Options = { signedIn?: boolean; remote?: unknown[]; seed?: Record<string, string>; abortSavedPut?: boolean };
async function backend(page: Page, options: Options = {}) {
  const calls: Record<string, unknown>[] = [];
  const unexpected: string[] = [];
  const state = { abortSavedPut: options.abortSavedPut ?? false };
  // The fixture server keeps what it was sent, like the real function: after a successful saved_put the next saved_list
  // returns it. A fixed list would make a synced lesson vanish from the screen after the pull, so the row could be gone
  // before a test looks at it.
  const stored = new Map<string, Record<string, unknown>>();
  for (const item of (options.remote ?? []) as Record<string, unknown>[]) stored.set(`${item.courseId}:${item.lessonId}`, item);
  await page.addInitScript(({ key, value, seed, signedIn }) => {
    if (signedIn && !sessionStorage.getItem("signedOut") && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    if (!sessionStorage.getItem("seeded")) { for (const [name, raw] of Object.entries(seed)) localStorage.setItem(name, raw); sessionStorage.setItem("seeded", "1"); }
  }, { key, value: session, seed: options.seed ?? {}, signedIn: options.signedIn ?? true });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async (route: Route) => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/reading-published/manifest.json") || pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Fixture S", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: false } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/logout")) return route.fulfill({ status: 204, body: "" });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (pathname.endsWith("/mcy-early-access")) return route.fulfill({ status: 404, json: { error: "unavailable" } });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    if (pathname.endsWith("/record_my_consent_event") || pathname.endsWith("/record_consent_event")) return route.fulfill({ json: null });
    if (pathname.endsWith("/functions/v1/learner-practice")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.push(body);
      if (body.action === "saved_put") {
        if (state.abortSavedPut) return route.abort("internetdisconnected");
        for (const item of body.items as Record<string, unknown>[]) stored.set(`${item.courseId}:${item.lessonId}`, item);
        return route.fulfill({ json: { result: { saved: (body.items as unknown[]).length } } });
      }
      if (body.action === "saved_list") return route.fulfill({ json: { result: { items: [...stored.values()] } } });
      if (body.action === "data_delete") return route.fulfill({ json: { result: { savedDeleted: 2, journalDeleted: 0 } } });
      if (body.action === "list") return route.fulfill({ json: { result: { entries: [] } } });
      if (body.action === "save") return route.fulfill({ json: { result: { saved: (body.entries as unknown[]).length, created: 1 } } });
      unexpected.push(`learner-practice:${String(body.action)}`);
      return route.fulfill({ status: 400, json: { error: "fixture" } });
    }
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  return { calls, unexpected, state };
}
const byAction = (calls: Record<string, unknown>[], action: string) => calls.filter(call => call.action === action);
type Item = { courseId: string; lessonId: string; saved: boolean };
const puts = (calls: Record<string, unknown>[]) => byAction(calls, "saved_put").flatMap(call => call.items as Item[]).map(item => `${item.lessonId}:${item.saved}`);

async function signedInHome(page: Page) {
  await page.goto("/?mode=web");
  await expect(page.getByTestId("chut-card")).toBeVisible();
}
async function openGentle(page: Page) {
  await nav(page, "Khám phá").click();
  // The course card, not a saved row in Bài đã lưu above it.
  await current(page).getByRole("button", { name: /Một chút chuyển động nhẹ/ }).last().click();
  return current(page).last();
}
async function openSavedList(page: Page) {
  await nav(page, "Hành trình").click();
  await current(page).getByTestId("journey-saved-lessons").click();
  return current(page).getByTestId("saved-lessons-screen");
}

test("a guest's list stays on this device: Hành trình shows Bài đã lưu (n) and nothing is sent", async ({ page }) => {
  const seed = { "mcy.lessonMemory.v1": savedMemory([{ courseId: "gentle", lessonId: "01", savedAt: "2026-11-20T08:00:00.000Z" }]) };
  const fixture = await backend(page, { signedIn: false, seed });
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await nav(page, "Hành trình").click();
  await expect(current(page).getByTestId("journey-saved-lessons")).toHaveText(/Bài đã lưu \(1\)/);
  await current(page).getByTestId("journey-saved-lessons").click();
  const screen = current(page).getByTestId("saved-lessons-screen");
  await expect(screen).toContainText("1 bài · trên máy này");
  await expect(screen.getByTestId("saved-row")).toContainText("01 · Thư giãn nhẹ");
  expect(fixture.calls).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Q1: at sign-in the guest list joins the account once with the notice; lessons from another phone are marked", async ({ page }) => {
  const seed = { "mcy.lessonMemory.v1": savedMemory([{ courseId: "gentle", lessonId: "01", savedAt: "2026-11-20T08:00:00.000Z" }, { courseId: "gentle", lessonId: "02", savedAt: "2026-11-21T08:00:00.000Z" }]) };
  const remote = [{ courseId: "poses", lessonId: "19", saved: true, at: "2026-11-25T08:00:00.000Z" }, { courseId: "gentle", lessonId: "01", saved: true, at: "2026-11-28T08:00:00.000Z" }];
  const fixture = await backend(page, { seed, remote });
  await signedInHome(page);
  await expect(page.getByTestId("saved-merge-toast")).toContainText("Đã thêm 1 bài lưu trên máy này vào tài khoản");
  expect(puts(fixture.calls)).toEqual(["02:true"]);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("mcy.lessonMemory.v1")))!).saved, "the guest list is emptied once merged").toEqual([]);

  const screen = await openSavedList(page);
  await expect(screen).toContainText("3 bài · trong tài khoản s***@example.test");
  const rows = screen.getByTestId("saved-row");
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: "từ máy khác" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "02 · Kéo giãn gân kheo nhẹ" })).not.toContainText("từ máy khác");

  // A reload neither merges again nor repeats the notice.
  const lists = byAction(fixture.calls, "saved_list").length;
  await page.reload();
  await expect(page.getByTestId("chut-card")).toBeVisible();
  await expect.poll(() => byAction(fixture.calls, "saved_list").length).toBeGreaterThan(lists);
  await expect(page.getByTestId("saved-merge-toast")).toHaveCount(0);
  expect(puts(fixture.calls)).toEqual(["02:true"]);
  expect(fixture.unexpected).toEqual([]);
});

test("saving while signed in goes to the account; unsave on the list has Hoàn tác", async ({ page }) => {
  const fixture = await backend(page, { remote: [] });
  await signedInHome(page);
  const detail = await openGentle(page);
  await detail.getByRole("button", { name: "Lưu bài này" }).click();
  await expect(detail.getByRole("button", { name: "Đã lưu", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => puts(fixture.calls)).toEqual(["01:true"]);
  await page.getByRole("button", { name: "Quay lại" }).last().click();
  const mine = current(page).getByTestId("my-lessons");
  await expect(mine.getByRole("heading", { name: "Bài đã lưu", exact: true })).toBeVisible();
  await expect(mine).toContainText("trong tài khoản s***@example.test");

  const screen = await openSavedList(page);
  await screen.getByRole("button", { name: "Bỏ lưu 01 · Thư giãn nhẹ" }).click();
  await expect(screen.getByTestId("saved-undo")).toContainText("Đã bỏ lưu “01 · Thư giãn nhẹ”.");
  await expect(screen.getByTestId("saved-empty")).toBeVisible();
  await screen.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(screen.getByTestId("saved-row")).toHaveCount(1);
  await expect.poll(() => puts(fixture.calls)).toEqual(["01:true", "01:false", "01:true"]);
  expect(fixture.unexpected).toEqual([]);
});

test("board R2c 9: at 60 the save stops and suggests lessons to unsave; choosing one swaps them", async ({ page }) => {
  // 37 real lessons saved longest ago, 23 placeholders saved later; gentle/01 is the one left to save.
  const real = [
    ...Array.from({ length: 17 }, (_, i) => ["gentle", String(i + 2).padStart(2, "0")]),
    ...Array.from({ length: 13 }, (_, i) => ["poses", String(i + 19)]),
    ...Array.from({ length: 7 }, (_, i) => ["sequences", String(i + 32)]),
  ];
  const day = (n: number) => new Date(Date.UTC(2026, 5, 1 + n, 8)).toISOString();
  const remote = [
    ...real.map(([courseId, lessonId], i) => ({ courseId, lessonId, saved: true, at: day(i) })),
    ...Array.from({ length: 23 }, (_, i) => ({ courseId: "gentle", lessonId: `x${i}`, saved: true, at: day(100 + i) })),
  ];
  const fixture = await backend(page, { remote });
  await signedInHome(page);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]").length, ACCOUNT_CACHE)).toBe(60);
  const detail = await openGentle(page);
  await detail.getByRole("button", { name: "Lưu bài này" }).click();
  await expect(page.getByRole("dialog", { name: "Đã đủ 60 bài" })).toBeVisible();
  const sheet = page.getByTestId("saved-limit-sheet");
  const suggested = sheet.locator(".mcy-saved-row");
  await expect(suggested).toHaveCount(3);
  await expect(suggested.first()).toContainText("02 · Kéo giãn gân kheo nhẹ");
  await expect(suggested.first()).toContainText(/chưa mở lại/);
  expect(puts(fixture.calls), "nothing changes before the learner chooses").toEqual([]);
  await sheet.getByRole("button", { name: "Bỏ lưu 02 · Kéo giãn gân kheo nhẹ" }).click();
  await expect(page.getByRole("dialog", { name: "Đã đủ 60 bài" })).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "Đã lưu", exact: true })).toBeVisible();
  await expect.poll(() => puts(fixture.calls)).toEqual(["02:false", "01:true"]);
  expect(fixture.unexpected).toEqual([]);
});

test("offline, a save waits and reads 'chờ gửi'; the list says it is the last update", async ({ page, context }) => {
  const fixture = await backend(page, { remote: [], abortSavedPut: true });
  await signedInHome(page);
  const detail = await openGentle(page);
  await detail.getByRole("button", { name: "Lưu bài này" }).click();
  await expect(detail.getByRole("button", { name: "Đã lưu", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quay lại" }).last().click();
  const screen = await openSavedList(page);
  await expect(screen.getByTestId("saved-row")).toContainText("chờ gửi");
  await context.setOffline(true);
  await expect(screen).toContainText("Đang mất mạng. Đây là danh sách lần cập nhật trước");
  fixture.state.abortSavedPut = false;
  await context.setOffline(false);
  await expect(screen.getByTestId("saved-row")).not.toContainText("chờ gửi");
  expect(fixture.unexpected).toEqual([]);
});

test("Q2: sign-out asks first, then takes the account list off this device", async ({ page }) => {
  const fixture = await backend(page, { remote: [{ courseId: "gentle", lessonId: "01", saved: true, at: "2026-11-28T08:00:00.000Z" }] });
  await signedInHome(page);
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), ACCOUNT_CACHE)).not.toBeNull();
  await nav(page, "Cá nhân").click();
  const signOut = () => current(page).getByRole("button", { name: "Đăng xuất thiết bị này", exact: true }).click();
  await signOut();
  const sheet = page.getByRole("dialog", { name: "Đăng xuất?" });
  await expect(sheet).toContainText("Bài đã lưu vẫn ở trong tài khoản. Máy này sẽ không hiện chúng nữa cho tới khi bạn đăng nhập lại.");
  await sheet.getByRole("button", { name: "Thôi" }).click();
  await expect(sheet).toHaveCount(0);
  await signOut();
  await page.getByTestId("sign-out-sheet").getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(current(page).getByRole("button", { name: "Tạo tài khoản hoặc đăng nhập" })).toBeVisible();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), ACCOUNT_CACHE)).toBeNull();
  await nav(page, "Hành trình").click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  await expect(current(page).getByTestId("journey-saved-lessons")).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});

test("Quyền riêng tư has no on/off row any more; Xóa dữ liệu đã lưu empties the account list", async ({ page }) => {
  const fixture = await backend(page, { remote: [{ courseId: "gentle", lessonId: "01", saved: true, at: "2026-11-28T08:00:00.000Z" }] });
  await signedInHome(page);
  await nav(page, "Hành trình").click();
  await expect(current(page).getByTestId("journey-saved-lessons")).toHaveText(/Bài đã lưu \(1\)/);
  await nav(page, "Cá nhân").click();
  await page.getByRole("button", { name: /Quyền riêng tư và đồng ý/ }).click();
  await expect(page.getByTestId("account-sync-row")).toHaveCount(0);
  const panel = page.getByTestId("practice-delete-panel");
  await panel.getByRole("button", { name: "Xóa dữ liệu đã lưu" }).click();
  await page.getByTestId("practice-delete-sheet").getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("Đã xóa dữ liệu đã lưu trong tài khoản.");
  expect(byAction(fixture.calls, "data_delete")).toEqual([{ action: "data_delete" }]);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]").length, ACCOUNT_CACHE)).toBe(0);
  expect(fixture.unexpected).toEqual([]);
});
