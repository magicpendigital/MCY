// "Nhật ký email" (plans/active/2026-12-09-contact-copy-log-viewer.md, board E0f): the owner-control-plane action
// owner_contact_copy_log, the strict answer reader shared by Edge and screen, and the screen's pure helpers. Fake rpc and
// fictional data: fixtures, not RLS, Owner-role or staging evidence (the database side is
// tests/owner-contact-copy-log-rehearsal.cjs, run with PGlite).
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { contactLogFailure, contactLogSince, handleOwnerContactCopyLog } from "../supabase/functions/_shared/ownerContactCopyLog.ts";
import { readContactLogPage } from "../supabase/functions/_shared/ownerContactCopyLogContract.ts";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import {
  activeFilterCount, contactLogBody, contactLogErrorView, copierView, DEFAULT_LOG_FILTERS, learnerView, LOG_COPY, meterView, mergeLogItems,
  shortCode, targetView, totalsLabel,
} from "../src/staff/contactCopyLogView.ts";

const OWNER = "cd000000-0000-4000-8000-0000000000aa";
const LEARNER = "cd000000-0000-4000-8000-0000000000bb";
const PROGRAM = "cd000000-0000-4000-8000-0000000000c1";
const FEEDBACK = "fb123456-0000-4000-8000-0000000000f1";
const NOW = Date.parse("2026-12-10T05:00:00.000Z");
const AT = "2026-12-10T03:00:00.123456+00:00";
const row = (n, over = {}) => ({
  id: `cd000000-0000-4000-8000-${String(n).padStart(12, "0")}`, created_at: AT, source: "program_member", program_id: PROGRAM,
  program_title: "Trợ lý Chút · đợt thử", feedback_id: null, feedback_kind: null, target_gone: false, subject_code: "03b9a1f4",
  subject_name: "Học viên Một", subject_contact_off: false, by_me: true, owner_code: null, owner_deleted: false, ...over,
});
const fbRow = (n, over = {}) => row(n, {
  source: "feedback", program_id: null, program_title: null, feedback_id: FEEDBACK, feedback_kind: "bug", subject_name: null, ...over,
});
const page = (over = {}) => ({
  items: [row(1), fbRow(2)], next: null, mine_24h: 14, per_day: 200, totals: { program_member: 29, feedback: 12 }, other_copiers: false,
  since: "2026-11-10T05:00:00+00:00", ...over,
});

function server(result) {
  const calls = [];
  return { calls, rpc: async (name, args) => { calls.push({ name, args }); return typeof result === "function" ? result(name, args) : result; } };
}
const call = (payload, result) => {
  const s = server(result);
  return handleOwnerContactCopyLog(payload, OWNER, s, () => NOW).then(r => ({ r, calls: s.calls }));
};

test("action: maps to the RPC with the token actor, 50 rows, the range as a window start; returns the checked page", async () => {
  const { r, calls } = await call({ action: "owner_contact_copy_log" }, { data: page(), error: null });
  assert.deepEqual(r, { status: 200, body: page() });
  assert.deepEqual(calls, [{ name: "mcy_owner_contact_copy_log", args: {
    p_actor: OWNER, p_limit: 50, p_before_at: null, p_before_id: null, p_source: null, p_since: "2026-11-10T05:00:00.000Z", p_owner: null,
  } }]);
  const cursor = { before_at: AT, before_id: row(1).id };
  const second = await call({ action: "owner_contact_copy_log", source: "feedback", range: "12m", mine: true, before: cursor }, { data: page(), error: null });
  assert.deepEqual(second.calls[0].args, {
    p_actor: OWNER, p_limit: 50, p_before_at: AT, p_before_id: row(1).id, p_source: "feedback", p_since: null, p_owner: OWNER,
  }, "the cursor time goes back with its microseconds, untouched");
  assert.equal((await call({ action: "owner_contact_copy_log", range: "7d" }, { data: page(), error: null })).calls[0].args.p_since, "2026-12-03T05:00:00.000Z");
  assert.equal(contactLogSince("30d", NOW), "2026-11-10T05:00:00.000Z");
  assert.equal(await handleOwnerContactCopyLog({ action: "owner_feedback_list" }, OWNER, server({})), null, "other actions pass through");
});

test("input: extra keys, an actor or limit in the body, bad filters or a malformed cursor never reach the RPC (400)", async () => {
  const bad = [
    { action: "owner_contact_copy_log", actor: LEARNER },
    { action: "owner_contact_copy_log", limit: 100 },
    { action: "owner_contact_copy_log", owner: OWNER },
    { action: "owner_contact_copy_log", source: "program" },
    { action: "owner_contact_copy_log", range: "1y" },
    { action: "owner_contact_copy_log", range: null },
    { action: "owner_contact_copy_log", mine: "true" },
    { action: "owner_contact_copy_log", before: { before_at: AT } },
    { action: "owner_contact_copy_log", before: { before_at: "yesterday", before_id: row(1).id } },
    { action: "owner_contact_copy_log", before: { before_at: AT, before_id: "x" } },
    { action: "owner_contact_copy_log", before: { before_at: AT, before_id: row(1).id, extra: 1 } },
    { action: "owner_contact_copy_log", before: "cursor" },
  ];
  for (const payload of bad) {
    const { r, calls } = await call(payload, { data: page(), error: null });
    assert.deepEqual(r, { status: 400, body: { error: "invalid_request" } }, JSON.stringify(payload));
    assert.deepEqual(calls, [], JSON.stringify(payload));
  }
});

test("failures: 42501 is 403, 22023 is 400, anything else or an unreadable answer is 503; never a database message", async () => {
  const cases = [
    [{ code: "42501", message: "owner_required" }, 403, "owner_access_required"],
    [{ code: "22023", message: "invalid_request" }, 400, "invalid_request"],
    [{ code: "55000", message: "secret detail" }, 503, "contact_log_unavailable"],
    [{ code: "PT409", message: "x" }, 503, "contact_log_unavailable"],
  ];
  for (const [error, status, code] of cases) {
    const { r } = await call({ action: "owner_contact_copy_log" }, { data: null, error });
    assert.deepEqual(r, { status, body: { error: code } });
    assert.doesNotMatch(JSON.stringify(r), /secret|owner_required/);
  }
  assert.deepEqual((await call({ action: "owner_contact_copy_log" }, { data: { items: [] }, error: null })).r, { status: 503, body: { error: "contact_log_unavailable" } });
  assert.deepEqual((await call({ action: "owner_contact_copy_log" }, () => { throw new Error("boom"); })).r, { status: 503, body: { error: "contact_log_unavailable" } });
  assert.deepEqual(contactLogFailure(null), { status: 503, body: { error: "contact_log_unavailable" } });
});

test("reader: refuses an email, feedback text, a full id, an unknown key or an inconsistent row", () => {
  assert.deepEqual(readContactLogPage(page()), page());
  const refused = [
    page({ items: [row(1, { email: "learner@example.test" })] }),
    page({ items: [fbRow(1, { body: "Văn bản" })] }),
    page({ items: [fbRow(1, { subject_name: "Học viên Một" })] }),
    page({ items: [fbRow(1, { program_id: PROGRAM })] }),
    page({ items: [row(1, { subject_code: LEARNER })] }),
    page({ items: [row(1, { by_me: false, owner_code: OWNER })] }),
    page({ items: [row(1, { by_me: false, owner_code: null })] }),
    page({ items: [row(1, { by_me: true, owner_code: "2c40aa9d" })] }),
    page({ items: [row(1, { subject_code: null })] }),
    page({ items: [row(1, { subject_contact_off: true })] }),
    page({ items: [row(1), row(1)] }),
    page({ items: [row(1, { created_at: "10/12/2026" })] }),
    page({ next: { before_at: AT, before_id: row(9).id } }),
    page({ next: { before_at: AT, before_id: row(2).id }, items: [row(1)] }),
    page({ items: [], next: { before_at: AT, before_id: row(1).id } }),
    page({ totals: { program_member: 1 } }),
    page({ mine_24h: -1 }),
    page({ per_day: 0 }),
    page({ extra: true }),
    null, [], "page",
  ];
  for (const data of refused) assert.equal(readContactLogPage(data), null, JSON.stringify(data));
  const withNext = page({ items: [row(1), fbRow(2)], next: { before_at: AT, before_id: row(2).id } });
  assert.deepEqual(readContactLogPage(withNext).next, { before_at: AT, before_id: row(2).id });
  // A deleted learner, a deleted Owner, another Owner, a gone target and a contact-off member all read.
  const fine = page({ items: [
    row(1, { subject_code: null, subject_name: null }), row(2, { by_me: false, owner_deleted: true }),
    row(3, { by_me: false, owner_code: "2c40aa9d" }), row(4, { program_title: null, target_gone: true, subject_name: null }),
    row(5, { subject_name: null, subject_contact_off: true }), fbRow(6, { feedback_kind: null, target_gone: true }),
  ] });
  assert.equal(readContactLogPage(fine).items.length, 6);
});

test("reader: free text degrades per row (code only, or the gone line), never the whole page; lengths count code points", () => {
  const ch = (...cps) => String.fromCodePoint(...cps);
  const lotus = ch(0x1f9d8);
  const degradedName = ["a@example.test", `Tên${ch(0x200b)}ẩn`, " Học viên", `Hoa${ch(0xa0)}`, `${ch(0x3000)}Hoa`, `Hoa${ch(0x2003)}`,
    `${ch(0x202f)}Hoa`, `Hoa${ch(0x205f)}`, "x".repeat(81), lotus.repeat(81), "", ch(0xa0)];
  for (const name of degradedName) {
    const read = readContactLogPage(page({ items: [row(1, { subject_name: name }), fbRow(2)] }));
    assert.ok(read, `page kept for ${JSON.stringify(name)}`);
    assert.deepEqual([read.items[0].subject_name, read.items[0].subject_code, read.items.length], [null, "03b9a1f4", 2]);
  }
  for (const name of [lotus.repeat(41), lotus.repeat(80), `Ho${ch(0xa0)}a`, "x".repeat(80)]) {
    assert.equal(readContactLogPage(page({ items: [row(1, { subject_name: name })] })).items[0].subject_name, name, "kept as the database emits it");
  }
  for (const title of [lotus.repeat(120), `${ch(0xa0)}Trợ lý`, ch(0x3000)]) {
    assert.equal(readContactLogPage(page({ items: [row(1, { program_title: title })] })).items[0].program_title, title);
  }
  for (const title of [lotus.repeat(121), ""]) {
    assert.equal(readContactLogPage(page({ items: [row(1, { program_title: title })] })).items[0].program_title, null);
  }
  assert.equal(readContactLogPage(page({ items: [fbRow(1, { feedback_kind: "spam" })] })).items[0].feedback_kind, null);
});

test("owner-control-plane: the action is wired after the Owner gates; a non-Owner gets 403 from the database", async () => {
  const seen = [];
  const handler = createOwnerControlPlaneHandler({
    env: name => (name === "SUPABASE_URL" ? "https://mhumbczqrzutdnraafhs.supabase.co" : undefined),
    clients: () => ({
      user: { auth: { getUser: async token => ({ data: { user: { id: token === "owner" ? OWNER : LEARNER, email_confirmed_at: "2026-12-01T00:00:00Z" } }, error: null }) } },
      server: { rpc: async (name, args) => {
        seen.push({ name, args });
        if (args.p_actor !== OWNER) return { data: null, error: { code: "42501", message: "owner_required" } };
        return { data: page(), error: null };
      } },
    }),
    readModels: async () => [],
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const send = async (token, body) => {
    const response = await handler(new Request("https://edge.invalid/functions/v1/owner-control-plane", {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json() };
  };
  assert.deepEqual(await send("owner", contactLogBody(DEFAULT_LOG_FILTERS)), { status: 200, body: page() });
  assert.deepEqual(await send("teacher-or-learner", contactLogBody(DEFAULT_LOG_FILTERS)), { status: 403, body: { error: "owner_access_required" } });
  assert.deepEqual(seen.map(s => [s.name, s.args.p_actor]), [["mcy_owner_contact_copy_log", OWNER], ["mcy_owner_contact_copy_log", LEARNER]]);
});

test("screen helpers: request body, filter count, codes, row views, meter and error copy", () => {
  assert.deepEqual(contactLogBody(DEFAULT_LOG_FILTERS), { action: "owner_contact_copy_log", range: "30d" });
  assert.deepEqual(contactLogBody({ source: "feedback", range: "7d", mine: true }, { before_at: AT, before_id: row(1).id }),
    { action: "owner_contact_copy_log", range: "7d", source: "feedback", mine: true, before: { before_at: AT, before_id: row(1).id } });
  assert.equal(activeFilterCount(DEFAULT_LOG_FILTERS), 0);
  assert.equal(activeFilterCount({ source: "feedback", range: "12m", mine: false }), 2);
  assert.equal(totalsLabel("30d"), "Trong 30 ngày");
  assert.equal(shortCode("HV", "03b9a1f4"), "HV · 03b9…f4");
  assert.equal(shortCode("OW", "2c40aa9d"), "OW · 2c40…9d");
  assert.deepEqual(copierView(row(1)), { label: "Bạn", code: null });
  assert.deepEqual(copierView(row(1, { by_me: false, owner_code: "2c40aa9d" })), { label: "Owner khác", code: "OW · 2c40…9d" });
  assert.deepEqual(copierView(row(1, { by_me: false, owner_deleted: true })), { label: "Owner (tài khoản đã xóa)", code: null });
  assert.deepEqual(targetView(row(1)), { title: "Trợ lý Chút · đợt thử", sub: null, open: "program" });
  assert.deepEqual(targetView(row(1, { program_title: null, target_gone: true })), { title: "Chương trình đã xóa", sub: null, open: null });
  assert.deepEqual(targetView(fbRow(1)), { title: "G-fb123456 · Lỗi", sub: null, open: "feedback" });
  assert.deepEqual(targetView(fbRow(1, { feedback_kind: null, target_gone: true })), { title: "Góp ý đã xóa", sub: "G-fb123456", open: null });
  assert.deepEqual(learnerView(row(1)), { name: "Học viên Một", code: "HV · 03b9…f4", note: null, deleted: false });
  assert.deepEqual(learnerView(fbRow(1)), { name: null, code: "HV · 03b9…f4", note: "mã rút gọn, không tên", deleted: false });
  assert.deepEqual(learnerView(row(1, { subject_name: null, subject_contact_off: true })).note, "đã tắt “Cho phép liên hệ” sau lần chép");
  assert.equal(learnerView(row(1, { subject_code: null, subject_name: null })).deleted, true);
  const meter = meterView(14, 200);
  assert.deepEqual([meter.label, meter.aria, meter.percent, meter.capped], ["Hôm nay bạn đã chép 14 / 200", "Đã chép 14 trên 200 lần trong 24 giờ qua", 7, false]);
  assert.equal(meterView(200, 200).capNotice, "Bạn đã chép 200 / 200 trong 24 giờ qua. Nút “Chép email” mở lại khi lần chép cũ nhất quá 24 giờ.");
  assert.deepEqual(contactLogErrorView("owner_access_required", true), { forbidden: true, message: LOG_COPY.forbidden });
  assert.equal(contactLogErrorView("network", false).message, "Đang ngoại tuyến. Kết nối lại rồi thử lại.");
  assert.equal(contactLogErrorView("contact_log_unavailable", true).message, "Chưa tải được. Thử lại.");
  assert.deepEqual(mergeLogItems([row(1), row(2)], [row(2), row(3)]).map(i => i.id), [row(1).id, row(2).id, row(3).id]);
});

test("static: the panel and helpers use no iOS 15-unsafe API and never render an email field", () => {
  for (const file of ["src/staff/ContactCopyLogPanel.tsx", "src/staff/contactCopyLogView.ts", "supabase/functions/_shared/ownerContactCopyLogContract.ts"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\.at\(|findLast|structuredClone|toSorted|randomUUID|AbortSignal\.timeout|\(\?<[=!]/, file);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|contact_email|\.email\b/, file);
  }
  const css = readFileSync(new URL("../src/staff/owner-contact-log.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /:has\(|@container|@layer|color-mix|[0-9](dvh|svh|lvh|vh|vw)\b/);
});
