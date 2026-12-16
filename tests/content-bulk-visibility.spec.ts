import { expect, test, type Page, type Route } from "@playwright/test";
// Owner 2/12: bulk "bật hiển thị" of approved lessons and courses. Each item still goes through the same `set_visibility`; the public snapshot is rebuilt once at the end.
// Fictional Owner against the isolated .invalid backend; fixtures are UI evidence, not authentication, role or staging evidence. Nothing here shows anything to a real learner.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const owner = "22222222-2222-4222-8222-222222222222";
const ownerPayload = { config: { enabled: false, model_id: "", system_prompt: "Fictional owner configuration with more than forty characters.", temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, provider: "openrouter", providerKeyConfigured: false, spendControlApproved: false, enableGateOpen: false, environment: "staging" };
const auth = { access_token: `fictional-${owner}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: owner, aud: "authenticated", role: "authenticated", email: "owner@example.test", email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } };
const defaultDisplay = { discover_order: ["editors_choice", "video_groups", "quick_find", "reading"], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [], review_rules: Object.fromEntries(["video_lesson", "course_group", "reading_unit", "screen_text"].map(k => [k, { owner_self_review: true }])) };
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const hash = (c: string) => c.repeat(64);

type Item = { id: string; kind: "video_lesson" | "course_group"; title: string; approved: number | null };
const L1: Item = { id: "video-aaaaaaaaaaaaaaaa", kind: "video_lesson", title: "Bài A", approved: 1 };
const L2: Item = { id: "video-bbbbbbbbbbbbbbbb", kind: "video_lesson", title: "Bài B", approved: 1 };
const L3: Item = { id: "video-cccccccccccccccc", kind: "video_lesson", title: "Bài lẻ", approved: 1 };
const L4: Item = { id: "video-dddddddddddddddd", kind: "video_lesson", title: "Bài đang bật", approved: 1 };
const L5: Item = { id: "video-eeeeeeeeeeeeeeee", kind: "video_lesson", title: "Bài chưa duyệt", approved: null };
const G: Item = { id: "group-ffffffffffffffff", kind: "course_group", title: "Khóa 1", approved: 1 };
const items = [L1, L2, L3, L4, L5, G];
const members: Record<string, string[]> = { [G.id]: [L1.id, L2.id, L4.id, L5.id] };
const inCourse = (lessonId: string) => Object.entries(members).filter(([, l]) => l.includes(lessonId)).map(([c]) => c);

// A small stateful server: the shown versions decide "on_app" the same way the real tracking function does.
function server(calls: Record<string, any>[], opts: { shown?: string[]; refuseAt?: number; badReceiptAt?: number; syncFails?: number } = {}) {
  const shown = new Map<string, number>((opts.shown ?? [L4.id]).map(id => [id, 1]));
  let syncs = 0, writes = 0;
  const onApp = (it: Item) => it.kind === "video_lesson"
    ? shown.has(it.id) && inCourse(it.id).some(c => shown.has(c))
    : shown.has(it.id) && (members[it.id] ?? []).some(l => shown.has(l));
  return (r: Route, body: Record<string, any>) => {
    calls.push(body);
    if (body.action === "list_content") return reply(r, 200, { role: "owner", published: false, items: items.map(it => ({ item_id: it.id, kind: it.kind, author_kind: "mcy", author_label: null, seq: 1, content_hash: hash(it.id.slice(6, 7)), title: it.title, status: "submitted", origin: "authored", updated_at: "2026-11-08T10:00:00Z", versions: 1, approved_seq: it.approved, review: { decision: it.approved ? "approved" : "pending", revision: 1 } })) });
    if (body.action === "read_tracking") return reply(r, 200, { role: "owner", items: items.map(it => ({ item_id: it.id, kind: it.kind, shown_seq: shown.get(it.id) ?? null, on_app: onApp(it), history: [],
      courses: it.kind === "video_lesson" ? inCourse(it.id).map(c => ({ item_id: c, title: "Khóa 1", own: false, shown: shown.has(c) })) : [] })) });
    if (body.action === "set_visibility") {
      const index = writes++;
      if (index === opts.refuseAt) return reply(r, 429, { error: "content_limit_reached" });
      if (body.visible) shown.set(body.itemId, body.seq); else shown.delete(body.itemId);
      return reply(r, 200, { receipt: { item_id: index === opts.badReceiptAt ? "video-someoneelse" : body.itemId, seq: body.seq, visible: body.visible, unchanged: false }, ...(body.deferSnapshot === true ? { snapshotDeferred: true } : { snapshotSynced: true }) });
    }
    if (body.action === "sync_content_snapshot") {
      syncs++;
      if (syncs <= (opts.syncFails ?? 0)) return reply(r, 503, { error: "content_publication_not_ready" });
      return reply(r, 200, { synced: true, groups: 1, lessons: 4 });
    }
    return reply(r, 400, { error: "unexpected" });
  };
}

async function setup(page: Page, handler: (route: Route, body: Record<string, any>) => Promise<unknown> | unknown) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, route => {
    const body = route.request().postDataJSON();
    if (body.action === "read_ai") return reply(route, 200, ownerPayload);
    if (body.action === "teacher_roster") return reply(route, 400, { error: "invalid_request" });
    if (body.action === "read_display") return reply(route, 200, { version_no: 1, config: defaultDisplay, log: [], visibility: [] });
    return handler(route, body);
  });
  await page.goto("/?workspace=owner");
  await page.getByRole("button", { name: "Nội dung", exact: true }).click();
  await page.getByRole("button", { name: "Bật hiển thị hàng loạt", exact: true }).click();
}
const panel = (page: Page) => page.getByRole("region", { name: "Bật hiển thị hàng loạt" });
const writesOf = (calls: Record<string, any>[]) => calls.filter(c => c.action === "set_visibility");
const syncsOf = (calls: Record<string, any>[]) => calls.filter(c => c.action === "sync_content_snapshot");

async function confirmCount(page: Page, count: number, verb = "bật") {
  const section = panel(page);
  await section.getByRole("button", { name: new RegExp(`^${verb === "bật" ? "Bật" : "Tắt"} hiển thị ${count} mục`) }).click();
  const dialog = page.getByRole("alertdialog", { name: "Xác nhận bật hiển thị hàng loạt" });
  const go = dialog.getByRole("button", { name: `Xác nhận ${verb} ${count} mục` });
  await expect(go).toBeDisabled();
  await dialog.getByLabel(/Gõ lại số lượng/).fill(String(count + 1));
  await expect(go).toBeDisabled();
  await dialog.getByLabel(/Gõ lại số lượng/).fill(String(count));
  await go.click();
}

test("lists only approved items that are not shown, lessons before courses, nothing ticked and nothing sent beforehand; the three modes exclude each other", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls));
  const section = panel(page);
  const list = section.getByRole("list", { name: "Mục đã duyệt chưa bật hiển thị" }).getByRole("listitem");
  await expect(list).toHaveCount(4);                                                       // L4 is shown already, L5 is not approved
  await expect(list.nth(0)).toContainText("Bài A");
  await expect(list.nth(1)).toContainText("Bài B");
  await expect(list.nth(2)).toContainText("Bài lẻ");
  await expect(list.nth(3)).toContainText("Khóa 1");
  for (const hidden of ["Bài đang bật", "Bài chưa duyệt"]) await expect(section.getByText(hidden, { exact: true })).toHaveCount(0);
  await expect(section.getByLabel("Bật Bài A")).not.toBeChecked();
  await expect(section.getByRole("button", { name: /^Bật hiển thị \d+ mục/ })).toBeDisabled();
  await expect(section.getByText("Tối đa 200 thay đổi hiển thị mỗi 24 giờ", { exact: false })).toBeVisible();
  expect(writesOf(calls)).toHaveLength(0);
  await page.getByRole("button", { name: "Duyệt hàng loạt", exact: true }).click();
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Bật hiển thị hàng loạt", exact: true }).click();
  await page.getByRole("button", { name: "Chọn nhiều bài", exact: true }).click();
  await expect(panel(page)).toHaveCount(0);
});

test("picking a course also picks its approved lessons; one confirmation by typed count, then one call per item and ONE snapshot rebuild at the end", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls));
  const section = panel(page);
  await section.getByLabel("Bật Khóa 1").check();
  await expect(section.getByLabel("Bật Bài A")).toBeChecked();
  await expect(section.getByLabel("Bật Bài B")).toBeChecked();
  await expect(section.getByLabel("Bật Bài lẻ")).not.toBeChecked();                       // not in the course: never added silently
  await expect(section.getByText("Dự báo: 3/3 mục sẽ lên app", { exact: false })).toBeVisible();
  await section.getByLabel("Bật Bài B").uncheck();                                         // the Owner can untick a lesson
  await expect(section.getByText("Dự báo: 2/2 mục sẽ lên app", { exact: false })).toBeVisible();
  await section.getByLabel("Bật Bài B").check();
  await confirmCount(page, 3);
  await expect(section.getByText("Đã bật hiển thị 3/3 mục", { exact: false })).toBeVisible();
  await expect(section.getByText("Bản công khai cho học viên đã cập nhật", { exact: false })).toBeVisible();
  const writes = writesOf(calls);
  expect(writes.map(c => c.itemId)).toEqual([L1.id, L2.id, G.id]);                         // lessons first, then the course
  for (const c of writes) expect(c).toMatchObject({ action: "set_visibility", seq: 1, visible: true, deferSnapshot: true });
  expect(syncsOf(calls)).toHaveLength(1);
  const order = calls.map(c => c.action);
  expect(order.lastIndexOf("set_visibility")).toBeLessThan(order.indexOf("sync_content_snapshot"));   // rebuilt after the last write, once
  expect(calls.some(c => ["review_content", "save_content", "save_display"].includes(c.action))).toBe(false);
  const left = section.getByRole("list", { name: "Mục đã duyệt chưa bật hiển thị" }).getByRole("listitem");
  await expect(left).toHaveCount(1);                                                       // the list was reloaded: only the lone lesson remains
  await expect(left.first()).toContainText("Bài lẻ");
});

test("a lesson that belongs to no course is forecast and reported as not on the app", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls));
  const section = panel(page);
  await section.getByLabel("Bật Bài lẻ").check();
  await expect(section.getByText("Chưa lên app vì bài chưa nằm trong khóa nào.")).toBeVisible();
  await expect(section.getByText("Dự báo: 0/1 mục sẽ lên app", { exact: false })).toBeVisible();
  await confirmCount(page, 1);
  await expect(section.getByText("0 mục lên app, 1 mục chưa lên app", { exact: false })).toBeVisible();
  const notOn = section.getByRole("list", { name: "Đã bật nhưng chưa lên app" });
  await expect(notOn).toContainText("Bài lẻ");
  await expect(notOn).toContainText("chưa nằm trong khóa nào");
});

test("the batch stops at the 24-hour limit with its own notice, still rebuilds once for what was written, and never retries", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls, { refuseAt: 1 }));
  const section = panel(page);
  await section.getByLabel("Bật Khóa 1").check();
  await confirmCount(page, 3);
  await expect(page.getByTestId("visibility-limit-notice")).toBeVisible();
  await expect(page.getByTestId("visibility-limit-notice")).toContainText("không phải lỗi");
  await expect(section.getByText("Đã bật 1/3 mục", { exact: false })).toBeVisible();
  await expect(section.getByText("Dừng ở \"Bài B\"", { exact: false })).toBeVisible();
  expect(writesOf(calls)).toHaveLength(2);                                                 // the refused one is not retried and the course is not attempted
  expect(syncsOf(calls)).toHaveLength(1);                                                  // the one written item is still published
  await page.getByTestId("visibility-limit-notice").getByRole("button", { name: "Đã hiểu" }).click();
  await expect(page.getByTestId("visibility-limit-notice")).toHaveCount(0);
});

test("a receipt for another item stops the batch", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls, { badReceiptAt: 0 }));
  const section = panel(page);
  await section.getByLabel("Bật Bài A").check();
  await section.getByLabel("Bật Bài B").check();
  await confirmCount(page, 2);
  await expect(section.getByText("biên nhận không khớp", { exact: false })).toBeVisible();
  expect(writesOf(calls)).toHaveLength(1);
  expect(syncsOf(calls)).toHaveLength(0);                                                  // nothing was confirmed, nothing to publish
});

test("when the public snapshot cannot be built the screen says so plainly and offers a retry that only rebuilds", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls, { syncFails: 1 }));
  const section = panel(page);
  await section.getByLabel("Bật Bài lẻ").check();
  await confirmCount(page, 1);
  await expect(section.getByText("Chưa dựng được bản công khai nên học viên chưa thấy thay đổi", { exact: false })).toBeVisible();
  const retry = section.getByRole("button", { name: "Thử dựng lại bản công khai" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(section.getByText("Bản công khai cho học viên đã cập nhật", { exact: false })).toBeVisible();
  expect(syncsOf(calls)).toHaveLength(2);
  expect(writesOf(calls)).toHaveLength(1);                                                 // the retry never writes visibility again
});

test("'Tắt' lists what is shown, switches the shown version off, warns about what falls off the app and rebuilds once", async ({ page }) => {
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls, { shown: [L4.id, G.id] }));                              // L4 is on the app through the shown course
  const section = panel(page);
  await section.getByRole("button", { name: "Tắt", exact: true }).click();
  const list = section.getByRole("list", { name: "Mục đang hiển thị" }).getByRole("listitem");
  await expect(list).toHaveCount(2);
  await expect(list.nth(0)).toContainText("Bài đang bật");
  await expect(list.nth(1)).toContainText("Khóa 1");
  await section.getByLabel("Tắt Khóa 1").check();
  await expect(section.getByText("làm 1 mục khác rời app", { exact: false })).toBeVisible();
  await expect(section.getByText("Bài đang bật", { exact: false }).first()).toBeVisible();
  await confirmCount(page, 1, "tắt");
  await expect(section.getByText("Đã tắt hiển thị 1/1 mục", { exact: false })).toBeVisible();
  expect(writesOf(calls)[0]).toMatchObject({ itemId: G.id, seq: 1, visible: false, deferSnapshot: true });
  expect(syncsOf(calls)).toHaveLength(1);
  await expect(section.getByText("Dự báo:", { exact: false })).toHaveCount(0);
});

test("the shared 200-per-24-hours limit is explained up front", async ({ page }) => {
  // The over-200 warning itself depends on a very large list; its rule is covered by the Node test (overLimit). Here: the shared-limit wording is on screen.
  const calls: Record<string, any>[] = [];
  await setup(page, server(calls));
  await expect(panel(page).getByText("dùng chung với lưu cấu hình hiển thị", { exact: false })).toBeVisible();
});
