import { writeFileSync, mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { contrast, hex, inPageMeasure, judge, type Finding, type Measure, type Rgba } from "./support/buttonContrast";
import { answer, cohort, DAY, entitlement, HOUR, makeLive, proposal, session as liveSession } from "./support/liveClassesFake";

// Teacher workspace button contrast (2026-12-19, Owner report: "many buttons use the background colour").
// Renders every teacher panel against fictional fixtures at 375 px and 1280 px, measures every visible button-like control with
// getComputedStyle (default, hover and keyboard focus; disabled and pressed controls where the fixtures produce them) and applies
// the rules in tests/support/buttonContrast.ts:
//   R1 label >= 4.5:1 on its own fill; R2 the fill, the border or a hard ring is >= 3:1 against what is behind the control
//   (a transparent icon button with a >= 3:1 border passes; a borderless "text control" passes only when its label is >= 4.5:1
//   and set apart from the text around it); R3 a visible >= 2 px focus outline; R4 disabled stays a shape; R5 no clipped label.
// UI evidence only: it proves colours on the isolated .invalid backend, not roles, RLS or devices.
// Set MCY_BUTTON_AUDIT_OUT=<dir> to write the raw measurements (JSON) and screenshots for the audit receipt.
const endpoint = "https://mcy-playwright.invalid/functions/v1/owner-control-plane";
const teacher = "33333333-3333-4333-8333-333333333333";
const auth = { access_token: `fictional-${teacher}`, refresh_token: "fictional-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: teacher, aud: "authenticated", role: "authenticated", email: "teacher@example.test", email_confirmed_at: "2026-09-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-09-01T00:00:00Z" } };
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const hash = (c: string) => c.repeat(64);
const row = (patch: Record<string, unknown>) => ({ item_id: "video-aaaaaaaaaaaaaaaa", kind: "video_lesson", author_kind: "teacher", author_label: "Giảng viên Thử", seq: 1, content_hash: hash("a"), title: "Giãn cổ buổi sáng", status: "submitted", origin: "authored", updated_at: "2026-11-08T10:00:00Z", versions: 1, approved_seq: null, review: { decision: "pending", revision: 0 }, ...patch });
const lessonPayload = { youtubeId: "AAAAAAAAAAA", summary: "Một bài nhẹ cho cổ và vai", durationLabel: "5:00", orientation: "landscape", areas: ["neck-shoulders"] };
const items = [
  row({}),
  row({ item_id: "video-bbbbbbbbbbbbbbbb", title: "Thở chậm trước khi ngủ", status: "draft", content_hash: hash("b") }),
  row({ item_id: "video-cccccccccccccccc", title: "Giãn lưng", review: { decision: "approved", revision: 1 }, approved_seq: 1, content_hash: hash("c") }),
  row({ item_id: "video-dddddddddddddddd", title: "Cổ và vai nhẹ", review: { decision: "changes_requested", revision: 1 }, content_hash: hash("d") }),
  row({ item_id: "group-eeeeeeeeeeeeeeee", kind: "course_group", title: "Khóa buổi sáng", content_hash: hash("e"), review: { decision: "approved", revision: 1 }, approved_seq: 1 }),
  row({ item_id: "reading-testtesttest", kind: "reading_unit", title: "Bài đọc về hơi thở", content_hash: hash("f"), review: { decision: "approved", revision: 1 } }),
];
const tracking = items.map(r => ({ item_id: r.item_id, kind: r.kind, shown_seq: r.approved_seq, on_app: !!r.approved_seq, history: [{ event: "submit", seq: 1, at: "2026-11-19T03:00:00Z" }], courses: [] }));
const version = (r: Record<string, unknown>, payload: unknown) => ({ ...r, latest_seq: r.seq, payload, review: { ...(r.review as object), qualification: null, review_basis: null, rights_basis: null, checklist: null } });
const readingUnit = {
  unitId: "mcy.pose.test", revision: "r1", locale: "vi-VN", title: "Bài đọc về hơi thở", intro: "Mở đầu.", stopGuidance: "Đau hoặc choáng thì dừng.",
  learningObjectives: ["Nhìn phần nền"], prerequisites: [], preparation: ["Thảm phẳng"], readTimeNote: "Ước lượng.", productionStatus: "media_draft", blockers: ["Chờ duyệt."],
  steps: [{ id: "step-1", order: 1, title: "Bước một", body: "Nội dung một.", entry: "Vào một", exit: "Ra một", mediaIds: ["img-1"] }, { id: "step-2", order: 2, title: "Bước hai", body: "Nội dung hai.", entry: "", exit: "" }],
  media: [{ id: "img-1", stepId: "step-1", status: "draft_present", sha256: "a".repeat(64), mime: "image/webp", width: 100, height: 100, alt: "Mô tả ảnh một.", caption: "Chú thích." }],
};
const profile = { displayName: "Lan Thử", tagline: "Yoga nhẹ cho người bận rộn.", story: "Tôi dạy từ 2019.", style: "", suitedFor: "", cautions: "Dừng lại khi thấy đau.", yearsTeaching: 6, languages: ["vi"], expertise: ["gentle"], introVideoId: null, socialLinks: [] };
const pageStatus = { public_name: "Lan Thử", portrait: "none", certificates: { accepted: 0, pending: 0 }, verified: false, names_shown: true, live_courses: 0, page_live: false, profile: { state: "none", seq: null, submitted_at: null, owner_note: null, has_shown: false, draft_complete: false, draft_unsent: false } };

const live = makeLive({
  cohorts: [cohort(1, { title: "Yoga buổi tối · đợt thử", max_learners: 12 })],
  sessions: [liveSession(1, 1, 10 * HOUR), liveSession(2, 1, 3 * DAY)],
  entitlements: [entitlement(1, 1, "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa")],
  proposals: [proposal(1)],
});
live.role = "teacher";
live.actor = teacher;

type Walk = { where: string; failed?: string };
const unreached: Walk[] = [];

async function installTeacher(page: Page) {
  await page.addInitScript(value => localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value)), auth);
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  // The "Kịch bản nháp" drafts live behind teacher-control-plane; the MFA status stays unanswered (the server decides, as in the other teacher specs).
  await page.route("**/functions/v1/teacher-control-plane", route => {
    const body = route.request().postDataJSON() as Record<string, any>;
    if (body.action === "list_drafts") return reply(route, 200, { drafts: [{ session_id: "44444444-4444-4444-8444-444444444444", version_id: "55555555-5555-4555-8555-555555555555", version_no: 1, title: "Thả lỏng vai sau giờ làm", locale: "vi-VN", status: "draft", updated_at: "2026-10-02T00:00:00Z" }] });
    if (body.action === "read_draft") return reply(route, 200, { draft: { title: "Thả lỏng vai sau giờ làm", summary: "Một khoảng thực hành nhẹ.", objective: "Lắng nghe cơ thể.", segments: [{ position: 1, start_ms: 0, end_ms: 60000, movement_name: "Xoay vai nhẹ", instruction: "Di chuyển nhẹ.", safety_note: "", breath_note: "" }], session_id: "44444444-4444-4444-8444-444444444444", expected_version: 1, version_id: "55555555-5555-4555-8555-555555555555", version_no: 1, locale: "vi-VN", status: "draft", duration_seconds: 300, updated_at: "2026-10-02T00:01:00Z" } });
    return reply(route, 404, { error: "not_available" });
  });
  await page.route("**/functions/v1/teacher-collaboration", route => reply(route, 404, { error: "not_available" }));
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Player fixture</title>" }));
  await page.route("https://i.ytimg.com/**", route => route.abort("blockedbyclient"));
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Record<string, any>;
    const a = await answer(live, body);
    if (a && body.action !== "list_content") return reply(route, a.status, a.body);
    switch (body.action) {
      case "list_content": return reply(route, 200, { role: "teacher", items });
      case "read_tracking": return reply(route, 200, { items: tracking });
      case "read_author_notes": return reply(route, 200, { notes: [{ seq: 1, note: "Tóm tắt nên nói rõ tập ở ghế.", at: "2026-11-09T01:00:00Z" }] });
      case "read_content": {
        const r = items.find(i => i.item_id === body.itemId) ?? items[0];
        const payload = r.kind === "course_group" ? { summary: "Cho người mới", lessonIds: [items[2].item_id] } : r.kind === "reading_unit" ? readingUnit : lessonPayload;
        return reply(route, 200, { version: version(r, payload), published: r.status !== "draft" });
      }
      case "profile_read": return reply(route, 200, { public_name: "Lan Thử", draft: { payload: profile, revision: 2 }, shown: null, pending: null, versions: [] });
      case "profile_status": return reply(route, 200, { status: pageStatus });
      case "certificates_read": return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
      case "certificate_public_read": case "portrait_read": return reply(route, 200, { items: [] });
      case "notify_unread": return reply(route, 404, { error: "live_classes_unavailable" });
      case "notify_list": return reply(route, 200, { items: [], folded: [] });
      case "notify_settings_read": return reply(route, 200, { prefs: { reminder_day: true, access_ending: true, pt_left: true, revision: 0 } });
      default: return reply(route, 400, { error: "invalid_request" });
    }
  });
}

const out = process.env.MCY_BUTTON_AUDIT_OUT;
const probed = new Set<string>();
const all: Finding[] = [];
const measures: Array<Measure & { where: string; viewport: number }> = [];

async function audit(page: Page, where: string, viewport: number) {
  const t0 = Date.now();
  let probes = 0;
  await page.mouse.move(0, 0);   // a hover left over from the last click must not be read as the resting look
  await page.waitForTimeout(250);
  const list = await page.evaluate(inPageMeasure) as Measure[];
  const seen = new Set<string>();
  for (const m of list) {
    measures.push({ ...m, where, viewport });
    all.push(...judge(m, viewport, where));
    const key = `${viewport}|${m.sig}`;
    if (probed.has(key) || seen.has(key) || m.disabled) continue;
    seen.add(key);
    probed.add(key);
    probes++;
    const target = page.locator(`[data-bc="${m.idx}"]`).first();
    try {
      await target.scrollIntoViewIfNeeded({ timeout: 1500 });
      await target.hover({ timeout: 1500, force: true });
      const [hov] = await page.evaluate(inPageMeasure, m.idx) as Measure[];
      if (hov) { hov.state = `${m.state}+hover`; measures.push({ ...hov, where, viewport }); all.push(...judge(hov, viewport, where)); }
      await page.mouse.move(0, 0);
      await target.evaluate(el => (el as HTMLElement).focus({ focusVisible: true } as FocusOptions));
      const [foc] = await page.evaluate(inPageMeasure, m.idx) as Measure[];
      if (foc) { foc.state = `${m.state}+focus`; measures.push({ ...foc, where, viewport }); all.push(...judge(foc, viewport, where)); }
      await target.evaluate(el => (el as HTMLElement).blur());
    } catch { /* an element that moved or went away is measured again in its next view */ }
  }
  if (process.env.MCY_BUTTON_AUDIT_LOG) console.log(`audit ${viewport} ${where}: ${list.length} controls, ${probes} probes, ${Date.now() - t0} ms`);
}

async function closeDialog(page: Page) {
  const dialog = page.getByRole("dialog");
  if (await dialog.count() === 0) return;
  await dialog.first().getByRole("button", { name: /^(Hủy|Đóng|Không)/ }).first().click().catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(200);
}

async function step(page: Page, where: string, viewport: number, action: () => Promise<unknown>, ready?: () => Promise<unknown>) {
  try { await action(); if (ready) await ready(); } catch (error) { unreached.push({ where, failed: String(error).split("\n")[0] }); return; }
  await audit(page, where, viewport);
  if (out) { mkdirSync(out, { recursive: true }); await page.screenshot({ path: `${out}/${viewport}-${where.replace(/[^a-z0-9]+/gi, "-")}.png` }).catch(() => undefined); }
}

async function openNav(page: Page, name: string, narrow: boolean) {
  if (narrow) {
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
  }
  await page.getByRole("button", { name, exact: true }).first().click();
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
  test(`teacher workspace buttons stay visible at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(480_000);
    const narrow = viewport.width < 1025;
    await page.setViewportSize(viewport);
    page.setDefaultTimeout(6000);
    await installTeacher(page);
    await page.goto("/?workspace=teacher");
    await page.getByRole("heading", { name: /^Chào/ }).waitFor({ timeout: 45_000 });
    const w = viewport.width;
    await step(page, "home", w, async () => undefined);
    await step(page, "home-menu-open", w, async () => { if (narrow) await page.getByRole("button", { name: "Menu", exact: true }).click(); });
    await step(page, "lessons", w, () => openNav(page, "Bài video của tôi", narrow));
    await step(page, "lessons-detail", w, () => page.getByRole("button", { name: /Giãn lưng/ }).first().click());
    await step(page, "lessons-detail-changes", w, () => page.getByRole("button", { name: /Cổ và vai nhẹ/ }).first().click());
    await step(page, "lesson-wizard-1", w, () => page.getByRole("button", { name: /^Soạn bài mới|^Tạo bài video/ }).first().click());
    const form = page.getByRole("form", { name: "Soạn bài video" });
    await step(page, "lesson-wizard-1-filled", w, async () => {
      await form.getByLabel("Dán link YouTube của bạn").fill("https://youtu.be/CCCCCCCCCCC");
      await form.getByLabel("Thời lượng (phút:giây)").fill("5:00");
    });
    for (const n of [2, 3, 4, 5]) {
      await step(page, `lesson-wizard-${n}`, w, async () => {
        if (n === 3) {
          await form.getByRole("textbox", { name: /^Tên bài/ }).fill("Bài thử");
          await form.getByRole("textbox", { name: /^Tóm tắt/ }).fill("Tóm tắt thử");
          await form.getByRole("checkbox").first().check();
        }
        await form.getByRole("button", { name: /^Tiếp: / }).click();
      });
    }
    await step(page, "courses", w, () => openNav(page, "Khóa học của tôi", narrow));
    await step(page, "courses-detail", w, () => page.getByRole("button", { name: /Khóa buổi sáng/ }).first().click());
    await step(page, "course-wizard-1", w, () => page.getByRole("button", { name: /^Tạo khóa mới|^Tạo khóa/ }).first().click());
    const course = page.getByRole("form", { name: "Soạn khóa miễn phí" });
    await step(page, "course-wizard-2", w, async () => {
      await course.getByLabel("Tên khóa").fill("Buổi sáng");
      await course.getByLabel("Mô tả: khóa dành cho ai, học được gì").fill("Cho người ngồi nhiều");
      await course.getByRole("button", { name: /^Tiếp: / }).click();
    });
    await step(page, "course-wizard-3", w, async () => { await course.getByRole("checkbox").first().check(); await course.getByRole("button", { name: /^Tiếp: / }).click(); });
    await step(page, "readings", w, () => openNav(page, "Bài đọc của tôi", narrow));
    await step(page, "readings-detail", w, () => page.getByRole("button", { name: /Bài đọc về hơi thở/ }).first().click());
    await step(page, "reading-editor", w, () => page.getByRole("button", { name: "Sửa (phiên bản mới)" }).click());
    await step(page, "tracking", w, () => openNav(page, "Theo dõi", narrow), () => page.getByRole("heading", { name: "Theo dõi" }).first().waitFor());
    await step(page, "profile", w, () => openNav(page, "Hồ sơ của tôi", narrow), () => page.getByRole("heading", { name: "Học viên thấy gì về bạn" }).waitFor());
    await step(page, "live", w, () => openNav(page, "Đợt học của tôi", narrow), () => page.getByRole("region", { name: "Đợt học của tôi" }).waitFor());
    await step(page, "live-roster", w, () => page.getByRole("button", { name: /^Học viên \(/ }).first().click());
    await step(page, "live-sessions", w, () => page.getByRole("button", { name: /^Buổi học \(/ }).first().click());
    await step(page, "live-add-session", w, () => page.getByRole("button", { name: "Thêm buổi" }).first().click(), () => page.getByRole("dialog").waitFor());
    await closeDialog(page);
    await step(page, "proposals", w, () => openNav(page, "Đề xuất lớp", narrow), () => page.getByRole("region", { name: "Đề xuất của tôi" }).waitFor());
    await step(page, "proposals-new", w, () => page.getByRole("button", { name: /^Đề xuất lớp mới/ }).first().click(), () => page.getByRole("dialog").waitFor());
    await closeDialog(page);
    await step(page, "notifications", w, () => openNav(page, "Thông báo", narrow), () => page.waitForTimeout(600));
    await step(page, "guide", w, () => openNav(page, "Hướng dẫn", narrow), () => page.getByRole("region", { name: "Hướng dẫn" }).waitFor());
    await step(page, "scripts", w, () => openNav(page, "Kịch bản nháp", narrow), () => page.getByRole("heading", { name: "Bản nháp" }).waitFor({ timeout: 15_000 }));
    await step(page, "scripts-editor", w, () => page.getByRole("button", { name: "Tạo bản nháp" }).first().click(), () => page.getByLabel("Tiêu đề bài học").waitFor());
    await step(page, "review", w, () => openNav(page, "Duyệt nội dung được giao", narrow), () => page.waitForTimeout(600));
    await step(page, "account", w, () => openNav(page, "Tài khoản", narrow), () => page.waitForTimeout(800));

    if (out) {
      writeFileSync(`${out}/measures-${w}.json`, JSON.stringify({ measures: measures.filter(m => m.viewport === w), findings: all.filter(f => f.viewport === w).map(({ m: _m, ...f }) => f), unreached }, null, 1));
    }
    const mine = all.filter(f => f.viewport === w);
    const summary = new Map<string, string>();
    for (const f of mine) summary.set(`${f.rule} | ${f.selector} | ${f.state}`, `${f.detail} [${f.where}: "${f.label}"]`);
    // A button that is not reached is a hole in this audit, so it fails the spec rather than hiding.
    expect(unreached.filter(u => u.where && true), `panels or states not reached: ${JSON.stringify(unreached)}`).toEqual([]);
    expect(Array.from(summary, ([k, v]) => `${k} => ${v}`), "buttons that break the contrast rules").toEqual([]);
    expect(measures.filter(m => m.viewport === w).length).toBeGreaterThan(40);
  });
}

test("the contrast helper itself: a transparent icon button with a 3:1 border passes, a faint border fails", () => {
  const behind: Rgba = [255, 252, 247, 1];
  const base = { idx: 0, sig: "x", tag: "button", selector: "button", label: "x", cls: "", state: "default", fontPx: 14, bold: false, disabled: false, fg: [40, 61, 49, 1] as Rgba, fill: behind, behind, parentFg: [40, 61, 49, 1] as Rgba, hasOwnFill: false, borderPx: 1, ring: null, outlinePx: 0, outline: null, underlined: false, opacity: 1, clipped: false, box: { w: 44, h: 44 }, hasBgImage: false, pseudo: null };
  expect(judge({ ...base, border: [66, 93, 72, 1] }, 1, "t")).toEqual([]);
  expect(judge({ ...base, border: [226, 228, 219, 1] }, 1, "t").map(f => f.rule)).toEqual(["R2 boundary"]);
  expect(judge({ ...base, border: null, borderPx: 0 }, 1, "t").map(f => f.rule)).toEqual(["R2 boundary"]);   // plain ink text with no fill, border or ring: indistinguishable from the label next to it
  expect(contrast([66, 93, 72, 1], behind)).toBeGreaterThan(6);
  expect(hex([66, 93, 72, 1])).toBe("#425d48");
});
