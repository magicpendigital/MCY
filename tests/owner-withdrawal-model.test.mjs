// TM8/TM9 (Owner approved 21/12/2026): the pure logic of the Owner's queue after a teacher withdrew part A, and static iOS 15 checks of
// the new screens. Offline; imports the TypeScript model directly (type stripping).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyDecision, canRemove, caseCounts, changeTo, dayText, daysWaiting, finishedNotice, isWithdrawalCase, isWithdrawalItem, isWithdrawalList,
  isWithdrawalSummary, latestCaseFor, mergeCases, OWX, queueCardLine, reasonLength, reasonValid, rosterCell, sortCases, sortItems,
} from "../src/staff/ownerWithdrawalModel.ts";

const item = (id, state = "waiting", extra = {}) => ({
  item_id: id, kind: "lesson", title: `Bài ${id}`, state,
  decided_at: state === "waiting" ? null : "2026-12-21T03:00:00Z", reason: state === "waiting" ? null : "Lý do", ...extra,
});
const kase = (id, teacher, at, status = "pending", items = [item(id + "-1"), item(id + "-2")], reagreed_at = null) => ({
  case_id: id, teacher_user_id: teacher, withdrawn_at: at, status, reagreed_at, items,
});

test("shapes: only what the contract allows is accepted", () => {
  assert.ok(isWithdrawalSummary({ pending_cases: 2, pending_items: 5 }));
  assert.ok(!isWithdrawalSummary({ pending_cases: -1, pending_items: 5 }));
  assert.ok(!isWithdrawalSummary({ pending_cases: 1.5, pending_items: 5 }));
  assert.ok(!isWithdrawalSummary(null));
  assert.ok(isWithdrawalItem(item("a")));
  assert.ok(isWithdrawalItem(item("a", "kept")));
  assert.ok(!isWithdrawalItem({ ...item("a"), kind: "course" }));
  assert.ok(!isWithdrawalItem({ ...item("a"), state: "gone" }));
  assert.ok(!isWithdrawalItem({ ...item("a", "removed"), decided_at: null }), "a decided item carries its time");
  assert.ok(!isWithdrawalItem({ ...item("a"), decided_at: "2026-12-21T03:00:00Z" }), "a waiting item carries no time");
  assert.ok(isWithdrawalCase(kase("c1", "t1", "2026-12-19T02:00:00Z")));
  assert.ok(!isWithdrawalCase({ ...kase("c1", "t1", "2026-12-19T02:00:00Z"), status: "open" }));
  assert.ok(!isWithdrawalCase({ ...kase("c1", "t1", "not a date") }));
  assert.ok(isWithdrawalList({ cases: [], pending_cases: 0, pending_items: 0 }));
  assert.ok(!isWithdrawalList({ cases: [{}], pending_cases: 0, pending_items: 0 }));
  assert.ok(!isWithdrawalList({ pending_cases: 0, pending_items: 0 }));
});

test("order: waiting cases first, then the oldest withdrawal; lessons not decided on top", () => {
  const a = kase("a", "t1", "2026-12-15T02:00:00Z", "handled");
  const b = kase("b", "t2", "2026-12-19T02:00:00Z");
  const c = kase("c", "t3", "2026-12-10T02:00:00Z");
  assert.deepEqual(sortCases([a, b, c]).map(x => x.case_id), ["c", "b", "a"]);
  // A case found by both reads keeps the handled copy, and is listed once.
  const merged = mergeCases([b, c], [a, { ...b, status: "handled" }]);
  assert.deepEqual(merged.map(x => `${x.case_id}:${x.status}`), ["c:pending", "a:handled", "b:handled"]);
  const items = [item("1", "kept"), item("2"), item("3", "removed"), item("4")];
  assert.deepEqual(sortItems(items).map(i => i.item_id), ["2", "4", "1", "3"]);
});

test("counts, roster cell and the latest case of a teacher", () => {
  const c = kase("c", "t1", "2026-12-19T02:00:00Z", "pending", [item("1"), item("2", "removed"), item("3", "kept"), item("4", "kept")]);
  assert.deepEqual(caseCounts(c), { total: 4, waiting: 1, removed: 1, kept: 2, decided: 3 });
  assert.deepEqual(rosterCell([c], "t1", true), { kind: "pending", caseId: "c", waiting: 1 });
  const h = { ...c, status: "handled", items: [item("2", "removed"), item("3", "kept")] };
  assert.deepEqual(rosterCell([h], "t1", true), { kind: "handled", caseId: "c", removed: 1, kept: 1 });
  assert.deepEqual(rosterCell([], "t1", true), { kind: "nothing_shown" });
  assert.deepEqual(rosterCell([], "t1", false), { kind: "none" });
  const older = kase("old", "t1", "2026-11-01T00:00:00Z", "handled");
  assert.equal(latestCaseFor([older, c], "t1").case_id, "c");
  assert.equal(latestCaseFor([older, c], "t9"), null);
});

test("reason: trimmed, 1 to 500 characters as the person sees them", () => {
  assert.equal(reasonValid(""), false);
  assert.equal(reasonValid("   \n "), false);
  assert.equal(reasonValid(" Giữ "), true);
  assert.equal(reasonLength(" Giữ "), 3);
  assert.equal(reasonValid("a".repeat(500)), true);
  assert.equal(reasonValid("a".repeat(501)), false);
  // The server counts JavaScript length (backend plan section 17, adjustment 5): an emoji counts twice, so the screen never lets through what the Edge refuses.
  assert.equal(reasonLength("🙂".repeat(250)), 500);
  assert.equal(reasonValid("🙂".repeat(250)), true);
  assert.equal(reasonValid("🙂".repeat(251)), false);
});

test("decisions: live classes and proposals only keep; Q4 change boxes; a case turns handled when nothing waits", () => {
  assert.equal(canRemove(item("a")), true);
  assert.equal(canRemove(item("a", "waiting", { kind: "live_class" })), false);
  assert.equal(canRemove(item("a", "waiting", { kind: "proposal" })), false);
  assert.equal(changeTo(item("a", "removed")), "keep");
  assert.equal(changeTo(item("a", "kept")), "remove");
  assert.equal(changeTo(item("a", "kept", { kind: "live_class" })), null);
  assert.equal(changeTo(item("a")), null);
  const c = kase("c", "t1", "2026-12-19T02:00:00Z");
  const one = applyDecision(c, item("c-1", "removed"));
  assert.equal(one.status, "pending");
  const two = applyDecision(one, item("c-2", "kept"));
  assert.equal(two.status, "handled");
  assert.deepEqual(finishedNotice(two), { title: "Đã xem xong 2 bài: 1 bài đã gỡ, 1 bài giữ lại.", text: OWX.doneText });
  assert.equal(finishedNotice(one), null);
  // State D: the teacher agreed again; the notice says so whatever is left.
  const again = { ...c, reagreed_at: "2026-12-20T05:00:00Z" };
  assert.equal(applyDecision(again, item("c-1", "removed")).status, "handled");
  assert.match(finishedNotice(again).title, /^Giảng viên đã đồng ý lại phần A ngày \d\d\/12\/2026\.$/);
});

test("Q3: the app only counts days; never negative", () => {
  const at = "2026-12-19T00:00:00Z";
  assert.equal(daysWaiting(at, Date.parse("2026-12-19T12:00:00Z")), 0);
  assert.equal(daysWaiting(at, Date.parse("2026-12-22T01:00:00Z")), 3);
  assert.equal(daysWaiting(at, Date.parse("2026-12-01T00:00:00Z")), 0);
  assert.equal(daysWaiting("nonsense", Date.now()), 0);
  assert.equal(OWX.waitingDays(3), "chờ 3 ngày");
});

test("words built from data match the boards", () => {
  assert.equal(OWX.strip(2, 5), "2 giảng viên đã rút phần A. 5 bài đang hiện chờ bạn quyết.");
  assert.equal(OWX.homeLine(2, 5), "2 giảng viên · 5 bài chờ bạn quyết");
  assert.equal(OWX.tabCount(2), "2 việc cần xem");
  assert.equal(OWX.cellPending(2), "Chờ xem · 2 bài");
  assert.equal(OWX.cellHandled(3, 2), "Đã xử lý · 3 gỡ, 2 giữ");
  assert.equal(OWX.filterPending(2), "Chờ xem (2)");
  assert.equal(OWX.decidedOf(0, 2), "0 trên 2");
  assert.equal(OWX.counter(12), "12 trên 500 ký tự");
  assert.equal(OWX.bellLine(5, "22/12/2026"), "5 bài đang hiện chờ bạn xem · 22/12/2026 · trong app");
  assert.equal(OWX.removeText("Thở 4-7-8"), "Bài \"Thở 4-7-8\" sẽ không còn hiện cho học viên trong ứng dụng, kể cả ở danh mục và khóa. Bản nháp của giảng viên vẫn còn. Lý do của bạn được ghi lại.");
  const c = kase("c", "t1", "2026-12-19T12:00:00", "pending");
  assert.equal(queueCardLine(c, false), "Rút ngày 19/12/2026 · 2 bài cần xem · đã quyết 0 trên 2 · tài khoản đã ngừng");
  const h = kase("h", "t1", "2026-12-15T12:00:00", "handled", [1, 2, 3, 4, 5].map(i => item(String(i), "kept")));
  assert.equal(queueCardLine(h, true), "Rút ngày 15/12/2026 · 5 bài · đã quyết 5 trên 5");
  assert.equal(dayText(null), "");
  assert.equal(dayText("2026-12-19T12:00:00"), "19/12/2026");
});

test("iOS 15 and boundary checks on the new screens", () => {
  const files = ["OwnerWithdrawalNotices.tsx", "OwnerWithdrawalQueue.tsx", "OwnerWithdrawalReview.tsx", "ownerWithdrawalApi.ts", "ownerWithdrawalModel.ts"]
    .map(name => readFileSync(new URL(`../src/staff/${name}`, import.meta.url), "utf8"));
  for (const source of files) {
    assert.doesNotMatch(source, /crypto\.randomUUID|structuredClone|AbortSignal\.timeout|\.at\(|findLast|toSorted|\(\?<[=!]/);
    assert.doesNotMatch(source, /<dialog|\sinert[\s=>{]|\.inert\b/, "no native dialog element and no inert attribute");
  }
  const css = readFileSync(new URL("../src/staff/owner-withdrawal.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /:has\(|@container|@layer|color-mix|[0-9](dvh|svh|lvh|cqi)\b/);
  assert.match(css, /\.owx-ta \{[^}]*font: 400 16px/, "the reason box keeps 16px text");
  assert.doesNotMatch(css, /:focus,\s*[^{]*:focus-visible|:focus-visible,\s*[^{]*:focus\b/, ":focus and :focus-visible stay in separate rules");
  // Q9: one lesson at a time, no bulk decision anywhere.
  const review = files[2];
  assert.doesNotMatch(review, /type="checkbox"|decide_all|Chọn tất cả/);
  // The API file is the only client of the three actions; teacherAgreementApi.ts stays untouched by them.
  const agreementApi = readFileSync(new URL("../src/staff/teacherAgreementApi.ts", import.meta.url), "utf8");
  assert.doesNotMatch(agreementApi, /withdrawal_summary|list_withdrawal_cases|decide_withdrawal_item/);
});
