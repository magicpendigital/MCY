import { expect, test, type Page, type Route } from "@playwright/test";
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from "../src/backend/learnerData";

test.use({ viewport: { width: 390, height: 844 } });

// R3 "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu, boards R2/R2b approved by the Owner 30/11). A fictional
// signed-in learner against the isolated .invalid backend; `learner-practice` is a fixture. This proves what the app sends
// and shows, not the staging function, RLS, the server-side consent and choice checks, or a real device.
const origin = "https://mcy-playwright.invalid";
const key = "sb-mcy-playwright-auth-token";
const A = "44444444-4444-4444-8444-444444444444";
const session = {
  access_token: "fictional-sync-a", refresh_token: "fictional-refresh", token_type: "bearer",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600,
  user: { id: A, email: "sync-a@example.test", aud: "authenticated", role: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" },
};
const current = (page: Page) => page.locator('[data-testid="flow-current"]');
const nav = (page: Page, name: string) => page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name, exact: true });
const savedMemory = (saved: { courseId: string; lessonId: string; savedAt?: string }[]) => JSON.stringify({ saved, opened: [], last: null, progress: {} });

type Choice = { enabled: boolean; explicit: boolean };
type Options = { signedIn?: boolean; wellbeing?: boolean; choice?: Choice; remote?: unknown[]; seed?: Record<string, string>; abortSavedPut?: boolean };
async function backend(page: Page, options: Options = {}) {
  const calls: Record<string, unknown>[] = [];
  const consentEvents: Record<string, unknown>[] = [];
  const unexpected: string[] = [];
  const state = { choice: options.choice ?? { enabled: options.wellbeing ?? false, explicit: false }, abortSavedPut: options.abortSavedPut ?? false };
  await page.addInitScript(({ key, value, seed, signedIn }) => {
    if (signedIn && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    if (!sessionStorage.getItem("seeded")) { for (const [name, raw] of Object.entries(seed)) localStorage.setItem(name, raw); sessionStorage.setItem("seeded", "1"); }
  }, { key, value: session, seed: options.seed ?? {}, signedIn: options.signedIn ?? true });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async (route: Route) => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/reading-published/manifest.json") || pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/profiles")) return route.fulfill({ json: { user_id: A, display_name: "Fixture S", locale: "vi-VN", body_display_preference: "neutral" } });
    if (pathname.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: options.wellbeing ?? false } });
    if (pathname.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith("/checkins") || pathname.endsWith("/checkin_observations")) return route.fulfill({ json: [] });
    if (pathname.endsWith("/user")) return route.fulfill({ json: session.user });
    if (pathname.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (pathname.endsWith("/teacher-collaboration")) return route.fulfill({ status: 404, json: { error: "collaboration_unavailable" } });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    if (pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/record_my_consent_event") || pathname.endsWith("/record_consent_event")) {
      consentEvents.push(request.postDataJSON() as Record<string, unknown>);
      return route.fulfill({ json: null });
    }
    if (pathname.endsWith("/functions/v1/learner-practice")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.push(body);
      const choiceResult = () => ({ ...state.choice, copyVersion: state.choice.explicit ? "account-sync-0.1" : null, changedAt: null, journalConsent: options.wellbeing ?? false, savedCount: 0, journalCount: 0 });
      if (body.action === "sync_get") return route.fulfill({ json: { result: choiceResult() } });
      if (body.action === "sync_set") { state.choice = { enabled: body.enabled === true, explicit: true }; return route.fulfill({ json: { result: choiceResult() } }); }
      if (body.action === "saved_put") {
        if (state.abortSavedPut) return route.abort("internetdisconnected");
        if (!state.choice.enabled) return route.fulfill({ status: 409, json: { error: "account_sync_off" } });
        return route.fulfill({ json: { result: { saved: (body.items as unknown[]).length } } });
      }
      if (body.action === "saved_list") return route.fulfill({ json: { result: { items: options.remote ?? [] } } });
      if (body.action === "data_delete") return route.fulfill({ json: { result: { savedDeleted: 2, journalDeleted: 0 } } });
      if (body.action === "list") return route.fulfill({ json: { result: { entries: [] } } });
      if (body.action === "save") return route.fulfill({ json: { result: { saved: (body.entries as unknown[]).length, created: 1 } } });
      unexpected.push(`learner-practice:${String(body.action)}`);
      return route.fulfill({ status: 400, json: { error: "fixture" } });
    }
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: "Unexpected fixture request" } });
  });
  return { calls, consentEvents, unexpected, state };
}
const byAction = (calls: Record<string, unknown>[], action: string) => calls.filter(call => call.action === action);

async function openJourney(page: Page, guest = false) {
  await page.goto("/?mode=web");
  // A first-time guest sees the welcome once (K0 HV-07).
  // A signed-in learner restores the session and opens Hôm nay (as in practice-sync.spec.ts); only a guest has the welcome to pass.
  if (guest) await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  else await expect(page.getByTestId("chut-card")).toBeVisible();
  await nav(page, "Hành trình").click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
}

test("a guest sees only the quiet 'Tạo tài khoản để lưu' line and nothing is sent", async ({ page }) => {
  const fixture = await backend(page, { signedIn: false });
  await openJourney(page, true);
  await expect(current(page).getByTestId("account-sync-guest")).toHaveText("Tạo tài khoản để lưu");
  await expect(current(page).getByTestId("account-sync-card")).toHaveCount(0);
  expect(fixture.calls).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("the card explains what is saved; without the wellbeing consent 'Chỉ lưu bài đã lưu' sends saved lessons only", async ({ page }) => {
  const seed = { "mcy.lessonMemory.v1": savedMemory([{ courseId: "gentle", lessonId: "01", savedAt: "2026-11-20T08:00:00.000Z" }, { courseId: "gentle", lessonId: "02" }]) };
  const fixture = await backend(page, { wellbeing: false, seed });
  await openJourney(page);
  const card = current(page).getByTestId("account-sync-card");
  await expect(card).toHaveAttribute("data-phase", "offer");
  await expect(card).toContainText("Bài đã lưu và nhật ký buổi đang chỉ ở máy này. Bật để không mất khi đổi máy.");
  expect(byAction(fixture.calls, "saved_put"), "nothing goes before the learner chooses").toEqual([]);
  await card.getByRole("button", { name: "Xem cái gì được lưu" }).click();
  const sheet = page.getByRole("dialog", { name: "Lưu vào tài khoản" });
  await expect(sheet).toContainText("Bài đã lưu (tên bài, thời điểm lưu)");
  await expect(sheet).toContainText("Nhật ký buổi: ngày, vùng, thời lượng, cảm nhận của bạn");
  await expect(sheet).toContainText("Check-in khi còn là khách (vẫn chỉ ở máy này)");
  await expect(sheet).toContainText("Không dùng cho AI, không chia sẻ với giảng viên");
  await sheet.getByRole("button", { name: "Bật lưu vào tài khoản" }).click();
  const consent = page.getByRole("dialog", { name: "Lưu cả cảm nhận sau buổi?" });
  await expect(consent).toBeVisible();
  await consent.getByRole("button", { name: "Chỉ lưu bài đã lưu" }).click();
  await expect(current(page).getByTestId("account-sync-card")).toHaveAttribute("data-phase", "done");
  await expect(current(page).getByTestId("account-sync-card")).toContainText("Đã lưu vào tài khoản.");
  expect(byAction(fixture.calls, "sync_set")).toEqual([{ action: "sync_set", enabled: true, copyVersion: "account-sync-0.1" }]);
  const items = byAction(fixture.calls, "saved_put").flatMap(call => call.items as Record<string, unknown>[]);
  expect(items.map(item => `${item.courseId}:${item.lessonId}:${item.saved}`).sort()).toEqual(["gentle:01:true", "gentle:02:true"]);
  expect(items.find(item => item.lessonId === "01")?.at).toBe("2026-11-20T08:00:00.000Z");
  // Exactly four keys per item: no title, no note, no device data.
  for (const item of items) expect(Object.keys(item).sort()).toEqual(["at", "courseId", "lessonId", "saved"]);
  expect(byAction(fixture.calls, "save"), "the journal stays on this device without the consent").toEqual([]);
  expect(fixture.consentEvents).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Để sau hides the card on this device and nothing is sent", async ({ page }) => {
  const fixture = await backend(page, { wellbeing: false });
  await openJourney(page);
  await current(page).getByTestId("account-sync-card").getByRole("button", { name: "Xem cái gì được lưu" }).click();
  await page.getByRole("dialog", { name: "Lưu vào tài khoản" }).getByRole("button", { name: "Để sau" }).click();
  await expect(current(page).getByTestId("account-sync-card")).toHaveCount(0);
  await page.reload();
  await nav(page, "Hành trình").click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  await page.waitForTimeout(400);
  await expect(current(page).getByTestId("account-sync-card")).toHaveCount(0);
  expect(byAction(fixture.calls, "sync_set")).toEqual([]);
  expect(byAction(fixture.calls, "saved_put")).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("someone whose journal already syncs (X3) counts as on and sees no card", async ({ page }) => {
  const fixture = await backend(page, { wellbeing: true });
  await openJourney(page);
  await expect.poll(() => byAction(fixture.calls, "sync_get").length).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await expect(current(page).getByTestId("account-sync-card")).toHaveCount(0);
  // Saved lessons still wait for an explicit "Bật" (plan §11).
  expect(byAction(fixture.calls, "saved_list")).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("without a network the card says the copy on this device stays, and Thử lại sends it", async ({ page }) => {
  const seed = { "mcy.lessonMemory.v1": savedMemory([{ courseId: "gentle", lessonId: "03", savedAt: "2026-11-21T08:00:00.000Z" }]) };
  const fixture = await backend(page, { wellbeing: false, seed, abortSavedPut: true });
  await openJourney(page);
  await current(page).getByTestId("account-sync-card").getByRole("button", { name: "Xem cái gì được lưu" }).click();
  await page.getByRole("dialog", { name: "Lưu vào tài khoản" }).getByRole("button", { name: "Bật lưu vào tài khoản" }).click();
  await page.getByRole("dialog", { name: "Lưu cả cảm nhận sau buổi?" }).getByRole("button", { name: "Chỉ lưu bài đã lưu" }).click();
  const card = current(page).getByTestId("account-sync-card");
  await expect(card).toHaveAttribute("data-phase", "error");
  await expect(card.getByRole("alert")).toContainText("Chưa lưu được vì mất mạng. Bản trên máy vẫn còn.");
  const outbox = await page.evaluate(userId => JSON.parse(localStorage.getItem(`mcy.accountSync.v1:${userId}`) ?? "null"), A);
  expect(outbox.outbox).toEqual([{ courseId: "gentle", lessonId: "03", saved: true, at: "2026-11-21T08:00:00.000Z" }]);
  // The saved list on this device is untouched.
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("mcy.lessonMemory.v1")))!).saved).toHaveLength(1);
  fixture.state.abortSavedPut = false;
  await card.getByRole("button", { name: "Thử lại" }).click();
  await expect(card).toHaveAttribute("data-phase", "done");
  await expect.poll(() => page.evaluate(userId => localStorage.getItem(`mcy.accountSync.v1:${userId}`), A)).toBeNull();
  expect(fixture.unexpected).toEqual([]);
});

test("while on, lessons saved on another phone are merged in; saving a lesson here goes to the account", async ({ page }) => {
  const remote = [
    { courseId: "gentle", lessonId: "05", saved: true, at: "2026-11-25T08:00:00.000Z" },
    { courseId: "gentle", lessonId: "02", saved: false, at: "2026-11-26T08:00:00.000Z" },
  ];
  const seed = { "mcy.lessonMemory.v1": savedMemory([{ courseId: "gentle", lessonId: "02", savedAt: "2026-11-20T08:00:00.000Z" }]) };
  const fixture = await backend(page, { wellbeing: false, choice: { enabled: true, explicit: true }, remote, seed });
  await page.goto("/?mode=web");
  await expect.poll(() => byAction(fixture.calls, "saved_list").length).toBe(1);
  await expect.poll(async () => JSON.parse((await page.evaluate(() => localStorage.getItem("mcy.lessonMemory.v1")))!).saved.map((item: { lessonId: string }) => item.lessonId)).toEqual(["05"]);

  await nav(page, "Khám phá").click();
  // The course card, not the "Đã lưu" row of lesson 05 in Bài của tôi above it.
  await current(page).getByRole("button", { name: /Một chút chuyển động nhẹ/ }).last().click();
  const detail = page.locator('[data-testid="flow-current"]').last();
  await detail.getByRole("button", { name: "Lưu bài này" }).click();
  await expect(detail.getByRole("button", { name: "Đã lưu trên máy này" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => byAction(fixture.calls, "saved_put").length).toBe(1);
  const [item] = byAction(fixture.calls, "saved_put")[0].items as Record<string, unknown>[];
  expect(item).toMatchObject({ courseId: "gentle", lessonId: "01", saved: true });
  expect(fixture.unexpected).toEqual([]);
});

test("Cá nhân › Quyền riêng tư: turning off stops uploads, and Xóa dữ liệu đã lưu still works while off", async ({ page }) => {
  const fixture = await backend(page, { wellbeing: false, choice: { enabled: true, explicit: true } });
  await page.goto("/?mode=web");
  await nav(page, "Cá nhân").click();
  await page.getByRole("button", { name: /Quyền riêng tư và đồng ý/ }).click();
  const row = page.getByTestId("account-sync-row");
  await expect(row).toContainText("Đang bật");
  await row.getByRole("button", { name: "Tắt lưu vào tài khoản" }).click();
  await expect(row).toContainText("Đang tắt");
  expect(byAction(fixture.calls, "sync_set")).toEqual([{ action: "sync_set", enabled: false, copyVersion: "account-sync-0.1" }]);

  const panel = page.getByTestId("practice-delete-panel");
  await panel.getByRole("button", { name: "Xóa dữ liệu đã lưu" }).click();
  await page.getByTestId("practice-delete-sheet").getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("Đã xóa dữ liệu đã lưu trong tài khoản.");
  expect(byAction(fixture.calls, "data_delete")).toEqual([{ action: "data_delete" }]);

  // Turning on again goes through the explanation sheet, never straight to an upload.
  await row.getByRole("button", { name: "Bật lưu vào tài khoản" }).click();
  await expect(page.getByRole("dialog", { name: "Lưu vào tài khoản" })).toBeVisible();
  expect(byAction(fixture.calls, "sync_set")).toHaveLength(1);
  expect(fixture.unexpected).toEqual([]);
});
