import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  courseCheck, filterRows, hideSeq, itemsById, pruneSelection, summarize, toggleCourse, toggleItem,
} from "../src/staff/teacherDeletionContentModel.ts";

// LC3d L4 (plans/active/2026-12-12-lc3d-owner-content-ui.md): the pure part of step 2 "Nội dung của giảng viên". Fictional rows, no network.
const r = (itemId, over = {}) => ({ itemId, kind: "video_lesson", title: `Bài ${itemId}`, latestSeq: 1, latestStatus: "submitted", latestDecision: "approved",
  approvedSeq: 1, shownSeq: 1, learnerVisible: true, visible: true, ...over });
const shared = r("vid-shared", { title: "Thở hộp" });
const rows = [
  r("course-a", { kind: "course_group", title: "Lưng nhẹ", lessons: [r("vid-1"), r("vid-2", { visible: false, shownSeq: null }), shared], otherLessons: 0 }),
  r("course-b", { kind: "course_group", title: "Ngủ ngon", visible: false, shownSeq: null, lessons: [shared, r("vid-3", { visible: false, shownSeq: null })] }),
  r("vid-solo", { title: "Bài lẻ" }),
  r("read-1", { kind: "reading_unit", title: "Ghi chú về hơi thở", visible: false, shownSeq: null, approvedSeq: null }),
];

test("filter works over every loaded row; a course stays when one of its lessons matches and lists only those", () => {
  assert.deepEqual(filterRows(rows, "all").map(v => [v.row.itemId, v.lessons.length]), [["course-a", 3], ["course-b", 2], ["vid-solo", 0], ["read-1", 0]]);
  assert.deepEqual(filterRows(rows, "visible").map(v => [v.row.itemId, v.lessons.map(l => l.itemId)]),
    [["course-a", ["vid-1", "vid-shared"]], ["course-b", ["vid-shared"]], ["vid-solo", []]]);
  assert.deepEqual(filterRows(rows, "hidden").map(v => [v.row.itemId, v.lessons.map(l => l.itemId)]),
    [["course-a", ["vid-2"]], ["course-b", ["vid-3"]], ["read-1", []]]);
  assert.deepEqual(filterRows(rows, "moved"), []);
});

test("Q2: a course selects its own lessons, each lesson can be cleared, the box shows mixed", () => {
  const [a, b] = rows;
  let sel = toggleCourse(new Set(), a);
  assert.deepEqual([...sel].sort(), ["course-a", "vid-1", "vid-2", "vid-shared"]);
  assert.equal(courseCheck(sel, a), "true");
  assert.equal(courseCheck(sel, b), "mixed", "the shared lesson is chosen through the other course");
  sel = toggleItem(sel, "vid-2");
  assert.equal(courseCheck(sel, a), "mixed");
  sel = toggleCourse(sel, a);
  assert.deepEqual([...sel], []);
  assert.equal(courseCheck(sel, a), "false");
});

test("summary: a lesson in two courses counts and is sent once; reading units and hide targets are named", () => {
  let sel = toggleCourse(new Set(), rows[0]);
  sel = toggleCourse(sel, rows[1]);
  sel = toggleItem(toggleItem(sel, "read-1"), "vid-solo");
  const s = summarize(sel, rows);
  assert.deepEqual(s.ids, ["course-a", "vid-1", "vid-2", "vid-shared", "course-b", "vid-3", "vid-solo", "read-1"]);
  assert.deepEqual([s.courses, s.inCourse, s.lessons, s.reading, s.total], [2, 4, 1, 1, 8]);
  assert.deepEqual(s.readingTitles, ["Ghi chú về hơi thở"]);
  assert.deepEqual(s.lines.map(l => [l.title, l.lessons]), [["Lưng nhẹ", ["Bài vid-1", "Bài vid-2", "Thở hộp"]], ["Ngủ ngon", ["Bài vid-3"]], ["Bài lẻ", []], ["Ghi chú về hơi thở", []]]);
  assert.deepEqual(s.hide.map(h => [h.itemId, h.seq]), [["course-a", 1], ["vid-1", 1], ["vid-shared", 1], ["vid-solo", 1]]);
  assert.equal(s.alreadyHidden, 4);
  // A lesson chosen on its own (its course not chosen) counts as a lesson, not "in course".
  const only = summarize(new Set(["vid-1"]), rows);
  assert.deepEqual([only.courses, only.inCourse, only.lessons, only.total], [0, 0, 1, 1]);
});

test("hide uses the version learners see, else the approved one, else the latest; unknown ids are pruned after a reload", () => {
  assert.equal(hideSeq(r("x", { shownSeq: 3, approvedSeq: 2, latestSeq: 4 })), 3);
  assert.equal(hideSeq(r("x", { shownSeq: null, approvedSeq: 2, latestSeq: 4 })), 2);
  assert.equal(hideSeq(r("x", { shownSeq: null, approvedSeq: null, latestSeq: 4 })), 4);
  assert.deepEqual([...pruneSelection(new Set(["vid-1", "gone", "read-1"]), rows)], ["vid-1", "read-1"]);
  assert.equal(itemsById(rows).size, 8);
});

test("iOS 15 source scan of the new step 2 files", () => {
  for (const file of ["../src/staff/teacherDeletionContentModel.ts", "../src/staff/TeacherDeletionContent.tsx", "../src/staff/LearnerPreviewCard.tsx"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    for (const pattern of [/\.at\(/, /structuredClone/, /crypto\.randomUUID/, /\(\?<[=!]/, /AbortSignal\.timeout/, /findLast/, /toSorted/, /\bstatic\s*\{/,
      /localStorage|sessionStorage|indexedDB/, /console\.(log|info|warn|error)\(/]) {
      assert.equal(pattern.test(source), false, `${file} ${pattern}`);
    }
  }
});

test("recipients: active teachers first, stopped ones shown but not choosable, the leaving teacher left out, no email kept", async () => {
  const { readRecipients } = await import("../src/staff/teacherDeletionContentModel.ts");
  const t = (id, label, over = {}) => ({ user_id: `3c000000-0000-4000-8000-0000000000${id}`, label, email_masked: "a***@x.vn", verified: true, profile_active: true, role_active: true, lessons: 6, ...over });
  const list = readRecipients({ teachers: [t("f1", "Giảng viên F", { role_active: false }), t("d1", "Giảng viên D"), t("a1", "Giảng viên A"), t("b1", " ", { lessons: -1 }), { user_id: "x" }], invites: [] }, "Giảng viên A");
  assert.deepEqual(list.map(r => [r.label, r.active, r.lessons]), [["Giảng viên 1", true, 0], ["Giảng viên D", true, 6], ["Giảng viên F", false, 6]]);
  assert.equal(JSON.stringify(list).includes("***"), false);
  // L6: two teachers share the leaving teacher's name -> nobody is left out, and the two read differently; unnamed ones are numbered.
  const twins = readRecipients({ teachers: [t("a1", "Cô Lan"), t("a2", "Cô Lan"), t("c1", ""), t("c2", null), t("a1", "Cô Lan")] }, "Cô Lan");
  assert.deepEqual(twins.map(r => r.label), ["Cô Lan", "Cô Lan (2)", "Giảng viên 1", "Giảng viên 2"]);
  assert.equal(new Set(twins.map(r => r.userId)).size, 4);
  // No name on the request: nobody is left out by name.
  assert.equal(readRecipients({ teachers: [t("a1", "Cô Lan"), t("c1", "")] }, null).length, 2);
  assert.equal(readRecipients(null, "A"), null);
  assert.equal(readRecipients({}, "A"), null);
  // C (plan 2026-12-12-lc3d-leaver-id-and-republish): with the leaving teacher's id, exactly that entry goes and a namesake stays,
  // whatever the names say; a bad or missing id falls back to the name rule above.
  const a1 = "3c000000-0000-4000-8000-0000000000a1", a2 = "3c000000-0000-4000-8000-0000000000a2";
  const byId = readRecipients({ teachers: [t("a1", "Cô Lan"), t("a2", "Cô Lan"), t("c1", "Cô Mai")] }, "Cô Lan", a2);
  assert.deepEqual(byId.map(r => [r.userId, r.label]), [[a1, "Cô Lan"], ["3c000000-0000-4000-8000-0000000000c1", "Cô Mai"]]);
  assert.deepEqual(readRecipients({ teachers: [t("a1", "Cô Lan"), t("c1", "Cô Mai")] }, "Cô Mai", a1).map(r => r.label), ["Cô Mai"], "the id wins over the name");
  assert.equal(readRecipients({ teachers: [t("a1", "Cô Lan"), t("a2", "Cô Lan")] }, "Cô Lan", "Cô Lan").length, 2, "not a uuid: name rule (two namesakes: nobody out)");
  assert.equal(readRecipients({ teachers: [t("a1", "Cô Lan"), t("c1", "Cô Mai")] }, "Cô Lan", null).length, 1, "no id: one namesake out by name");
  assert.equal(readRecipients({ teachers: [t("a1", "Cô Lan")] }, null, "3c000000-0000-4000-8000-0000000000ff").length, 1, "an id not in the roster leaves everyone");
});

test("hide: one call per item with deferSnapshot, one rebuild at the end; stops at the first unconfirmed call", async () => {
  const { hideItems } = await import("../src/staff/teacherDeletionContentModel.ts");
  const targets = [{ itemId: "vid-1", title: "Một", seq: 2 }, { itemId: "vid-2", title: "Hai", seq: 1 }, { itemId: "vid-3", title: "Ba", seq: 1 }];
  const calls = [];
  const okInvoke = async body => { calls.push(body); return body.action === "sync_content_snapshot" ? { data: { synced: true }, code: "" }
    : { data: { receipt: { item_id: body.itemId, seq: body.seq, visible: false, unchanged: false }, snapshotDeferred: true }, code: "" }; };
  assert.deepEqual(await hideItems(okInvoke, targets), { hidden: 3, total: 3, stopTitle: "", reason: "", snapshot: true });
  assert.deepEqual(calls.map(c => [c.action, c.itemId, c.seq, c.visible, c.deferSnapshot]),
    [["set_visibility", "vid-1", 2, false, true], ["set_visibility", "vid-2", 1, false, true], ["set_visibility", "vid-3", 1, false, true], ["sync_content_snapshot", undefined, undefined, undefined, undefined]]);
  let n = 0;
  const limited = async body => body.action === "sync_content_snapshot" ? { data: null, code: "network" }
    : ++n === 2 ? { data: null, code: "content_limit_reached" } : okInvoke(body);
  assert.deepEqual(await hideItems(limited, targets), { hidden: 1, total: 3, stopTitle: "Hai", reason: "limit", snapshot: false });
  const wrong = async () => ({ data: { receipt: { item_id: "vid-9", seq: 2, visible: false } }, code: "" });
  assert.deepEqual(await hideItems(wrong, targets), { hidden: 0, total: 3, stopTitle: "Một", reason: "unavailable", snapshot: null });
});
