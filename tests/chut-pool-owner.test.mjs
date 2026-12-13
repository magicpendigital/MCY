import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_LINE, FILTER_LABEL, globalBody, lessonState, matchesFilter, missingText, nudges, parsePoolRead, poolMessage, regionBadge, regionCounts, regionLine, runOnce, setBody, snapshotSynced,
} from "../src/staff/chutPool.ts";

const row = (item_id, seq, enabled, areas, effective = enabled) => ({ item_id, seq, enabled, effective, areas });
const read = (rows, global = false) => ({ global, rows, truncated: false });
const lesson = (item_id, approved_seq, labels_missing = []) => ({ item_id, kind: "video_lesson", title: item_id, seq: approved_seq ?? 1, approved_seq, labels_missing });

test("parsePoolRead accepts the server shape and refuses anything else", () => {
  assert.deepEqual(parsePoolRead({ global: true, truncated: false, rows: [{ item_id: "a", seq: 2, enabled: true, effective: false, areas: ["back", 3] }] }),
    { global: true, truncated: false, rows: [{ item_id: "a", seq: 2, enabled: true, effective: false, areas: ["back"] }] });
  for (const bad of [null, [], {}, { global: "yes", truncated: false, rows: [] }, { global: true, truncated: false, rows: [{ item_id: 1, enabled: true, effective: true }] }, { global: true, truncated: false, rows: {} }])
    assert.equal(parsePoolRead(bad), null);
});

test("lesson state: not approved, missing, on, new version, ready", () => {
  const r = read([row("on", 2, true, ["back"]), row("old", 1, true, ["back"])]);
  assert.equal(lessonState(lesson("x", null), r), "not_approved");
  assert.equal(lessonState(lesson("x", 1, ["pace", "floorContact"]), r), "missing");
  assert.equal(lessonState(lesson("on", 2), r), "on");
  assert.equal(lessonState(lesson("old", 2), r), "new_version");
  assert.equal(lessonState(lesson("fresh", 1), r), "ready");
  // a lesson that is on keeps showing "on" even if the list later reports missing labels for its newer draft
  assert.equal(lessonState(lesson("on", 2, ["pace"]), r), "on");
  // unknown labels (older server) never block the switch by themselves
  assert.equal(lessonState({ ...lesson("fresh", 1), labels_missing: undefined }, r), "ready");
});

test("filters match the board's four choices", () => {
  assert.deepEqual(Object.keys(FILTER_LABEL), ["all", "ready", "on", "missing"]);
  assert.equal(matchesFilter("ready", "ready"), true);
  assert.equal(matchesFilter("new_version", "ready"), true);
  assert.equal(matchesFilter("on", "ready"), false);
  assert.equal(matchesFilter("on", "on"), true);
  assert.equal(matchesFilter("missing", "missing"), true);
  assert.equal(matchesFilter("not_approved", "all"), true);
});

test("region counters count a lesson once per area it declares and only when effective", () => {
  const r = read([
    row("a", 1, true, ["back", "neck-shoulders"]), row("b", 1, true, ["back"]), row("c", 1, true, ["back"]),
    row("d", 1, true, ["hips-legs"], false), row("e", 1, false, ["whole-body"]),
  ]);
  const counts = Object.fromEntries(regionCounts(r).map(c => [c.id, c]));
  assert.equal(counts["back"].count, 3); assert.equal(counts["back"].enough, true);
  assert.equal(counts["neck-shoulders"].count, 1); assert.equal(counts["neck-shoulders"].enough, false);
  assert.equal(counts["hips-legs"].count, 0);
  assert.equal(counts["whole-body"].count, 0);
  assert.equal(regionBadge(counts["back"]), "Đủ để dùng");
  assert.equal(regionBadge(counts["hips-legs"]), "Chưa đủ: dùng danh sách cố định");
  assert.equal(regionLine(counts["hips-legs"]), "0 bài đang bật · cần ít nhất 3");
  assert.match(EMPTY_LINE, /15 bài cố định/);
});

test("nudges count ready and new-version lessons and list the thin areas", () => {
  const r = read([row("old", 1, true, ["back"])]);
  const n = nudges([lesson("old", 2), lesson("a", 1), lesson("b", 1), lesson("m", 1, ["pace"])], r);
  assert.equal(n.ready, 2); assert.equal(n.newVersion, 1);
  assert.equal(n.thin.length, 4);
});

test("request bodies carry exactly the keys the Edge action allows", () => {
  assert.deepEqual(setBody("lesson-1", 3, true), { action: "set_chut_pool", itemId: "lesson-1", seq: 3, enabled: true });
  assert.deepEqual(globalBody(false), { action: "set_chut_pool_global", enabled: false });
});

test("messages: known refusals have their own words, unknown codes never claim success", () => {
  assert.match(poolMessage("labels_incomplete").body, /thiếu nhãn/);
  assert.equal(poolMessage("network").tone, "error");
  assert.match(poolMessage("anything_else").title, /Chưa rõ/);
  assert.equal(missingText({ labels_missing: ["pace", "floorContact"] }), "nhịp, nằm sàn");
});

test("snapshotSynced is true only for an explicit true (false and undefined mean not yet public)", () => {
  assert.equal(snapshotSynced(true), true);
  assert.equal(snapshotSynced(false), false);
  assert.equal(snapshotSynced(undefined), false);
});

test("runOnce refuses a second action while the first is running and frees the guard after a failure", async () => {
  const guard = { busy: false };
  let release;
  const first = runOnce(guard, () => new Promise(resolve => { release = resolve; }));
  assert.equal(await runOnce(guard, async () => "x"), "busy");
  release("done");
  assert.equal(await first, "done");
  await assert.rejects(runOnce(guard, async () => { throw new Error("boom"); }));
  assert.equal(await runOnce(guard, async () => "again"), "again");
});
