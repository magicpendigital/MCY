// Slice U1 (plans/active/2026-12-06-ai-ui-build.md): pure helpers of board AI10 "Cho AI chọn" and the AI10b failover chain.
// Fake data only; no network.
import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_CATALOG_MAX_ENTRIES, blankDraft, buildEntries, catalogCounts, catalogMessage, draftFromMeta, durationInRange, durationLabelSeconds, formatSeconds,
  learnerArea, matchesFilter, metaChips, metaFromDraft, metaLine, parseCatalogRead, picksOf, regionChips, regionCodesOf, runOnce, setBody,
  shortVersion, versionWarning, wouldExceedLimit,
} from "../src/staff/aiCatalog.ts";
import { AI_TURN_LIMITS, TIER_LABEL, failoverTiers } from "../src/staff/aiFailoverTiers.ts";
import { CHUT_SEQUENCES, isLayer2Meta } from "../supabase/functions/_shared/layer2Catalog.ts";
import { AI_TURN_LIMITS as EDGE_LIMITS } from "../supabase/functions/_shared/aiFailover.ts";

const NECK = CHUT_SEQUENCES["chut-neck-shoulders"];
const OLD = "a".repeat(64);
const chutSequences = Object.entries(CHUT_SEQUENCES).map(([id, s]) => ({ id, version: s.version, durationSeconds: s.seconds }));
const meta = (over = {}) => ({ locale: "vi-VN", durationSeconds: 117, pace: "slow", guidance: "less", floorContact: false, energy: ["Thấp"], intents: ["Thả lỏng"], regionCodes: ["neck"], ...over });
const row = (over) => ({ kind: "video_lesson", item_id: "les-a", content_version: "b".repeat(64), seq: 1, ai_eligible: true, meta: meta(), updated_at: "2026-12-06T02:00:00Z", effective: true, ...over });
const read = (rows) => ({ rows, truncated: false, events: [], chutSequences });
const lesson = (over) => ({ item_id: "les-a", kind: "video_lesson", title: "Thở chậm", seq: 2, approved_seq: 2, status: "draft", ...over });

test("region picks and server codes round-trip, with sides", () => {
  const picks = new Map([["neck", "unspecified"], ["knee", "both"], ["shoulder", "left"], ["forearm_wrist", "unspecified"]]);
  const codes = regionCodesOf(picks);
  assert.deepEqual(codes, ["neck", "shoulder_left", "forearm_wrist_unspecified", "knee_left", "knee_right"]);
  assert.deepEqual([...picksOf(codes)].sort(), [...picks].sort());
  assert.deepEqual(regionChips(codes), ["Cổ", "Vai · bên trái", "Cổ tay · không rõ bên", "Đầu gối · hai bên"]);
  assert.equal(picksOf(["nonsense", "glute_up"]).size, 0);
});

test("learner area is the fixed four-area mapping; never age or medical labels", () => {
  assert.equal(learnerArea(["neck", "shoulder_left"]), "Cổ và vai");
  assert.equal(learnerArea(["lower_back"]), "Lưng");
  assert.equal(learnerArea(["glute_unspecified", "knee_right", "foot_left"]), "Hông và chân");
  assert.equal(learnerArea([]), "Toàn thân");
  assert.equal(learnerArea(["elbow_left"]), "Toàn thân");
  assert.equal(learnerArea(["neck", "lower_back"]), "Toàn thân");
  const chips = metaChips(meta()).join(" ");
  assert.doesNotMatch(chips, /tuổi|bệnh|chữa|đau/i);
});

test("labels: chips and the log line in board order", () => {
  assert.deepEqual(metaChips(meta()), ["Tiếng Việt", "Nhịp chậm", "Hướng dẫn ít", "Không nằm sàn", "Thấp", "Thả lỏng", "Cổ"]);
  assert.deepEqual(metaChips(meta({ regionCodes: [] })).slice(-1), ["Toàn thân"]);
  assert.equal(metaLine(meta()), "Nhịp chậm · Hướng dẫn ít · Không nằm sàn · Thấp · Thả lỏng · Cổ");
  assert.equal(metaLine(null), "—");
});

test("durations: only the server's m:ss / mm:ss format, range checked separately, formatting, short version", () => {
  assert.equal(durationLabelSeconds("1:57"), 117);
  assert.equal(durationLabelSeconds("59:59"), 3599);
  assert.equal(durationLabelSeconds("1:02:03"), null, "h:mm:ss is not a server format");
  assert.equal(durationLabelSeconds("123:00"), null);
  assert.equal(durationLabelSeconds("1:75"), null);
  assert.equal(durationLabelSeconds(" 1:57"), null);
  assert.equal(durationLabelSeconds(""), null);
  assert.equal(durationLabelSeconds(undefined), null);
  // Readable but outside 10 s – 60 min: returned, so the dialog can explain instead of silently disabling "Lưu và bật".
  assert.equal(durationLabelSeconds("0:05"), 5);
  assert.equal(durationInRange(5), false);
  assert.equal(durationInRange(10), true);
  assert.equal(durationInRange(3599), true);
  assert.equal(durationInRange(3601), false);
  assert.match(catalogMessage("duration_out_of_range", 5).body, /10 giây đến 60 phút; bài này dài 0:05/);
  assert.equal(formatSeconds(750), "12:30");
  assert.equal(formatSeconds(null), "—");
  assert.equal(shortVersion(NECK.version), "2050…54a2");
});

test("the form produces only meta the server accepts", () => {
  const draft = blankDraft();
  assert.equal(metaFromDraft(draft, 117) && isLayer2Meta(metaFromDraft(draft, 117)), true);
  assert.equal(metaFromDraft(draft, 5), null, "below 10 s");
  assert.equal(metaFromDraft(draft, 4000), null, "above 60 min");
  const back = metaFromDraft(draftFromMeta(meta({ energy: ["Tràn đầy", "Thấp"] })), 117);
  assert.deepEqual(back.energy, ["Thấp", "Tràn đầy"], "board order, not click order");
  assert.deepEqual(Object.keys(back).sort(), ["durationSeconds", "energy", "floorContact", "guidance", "intents", "locale", "pace", "regionCodes"]);
});

test("set_ai_catalog body: seq only for a lesson, meta only when switching on", () => {
  assert.deepEqual(setBody({ kind: "video_lesson", itemId: "les-a", seq: 2 }, false, null), { action: "set_ai_catalog", kind: "video_lesson", itemId: "les-a", eligible: false, seq: 2 });
  const on = setBody({ kind: "chut_sequence", itemId: "chut-back", seq: null }, true, meta());
  assert.equal("seq" in on, false);
  assert.deepEqual(on.meta, meta());
});

test("counts: one per item, an old Chút version does not count, effective = in use", () => {
  const rows = [
    row({}), row({ seq: 2, content_version: "c".repeat(64), effective: false }),
    row({ kind: "chut_sequence", item_id: "chut-back", content_version: OLD, seq: null }),
    row({ kind: "chut_sequence", item_id: "chut-neck-shoulders", content_version: NECK.version, seq: null, effective: false }),
  ];
  assert.deepEqual(catalogCounts(rows, chutSequences), { on: 2, used: 1 });
});

test("the 50 limit blocks a new item but not one already on", () => {
  const rows = Array.from({ length: AI_CATALOG_MAX_ENTRIES }, (_, i) => row({ item_id: `les-${i}` }));
  assert.equal(wouldExceedLimit(rows, chutSequences, { kind: "video_lesson", itemId: "les-new" }), true);
  assert.equal(wouldExceedLimit(rows, chutSequences, { kind: "video_lesson", itemId: "les-3" }), false);
  assert.equal(wouldExceedLimit(rows.slice(1), chutSequences, { kind: "chut_sequence", itemId: "chut-back" }), false);
});

test("entries: Chút first, new version waits, old version dimmed, unapproved cannot be switched", () => {
  const rows = [
    row({ seq: 1, item_id: "les-a" }),
    row({ kind: "chut_sequence", item_id: "chut-back", content_version: OLD, seq: null }),
  ];
  const entries = buildEntries(read(rows), [lesson({}), lesson({ item_id: "les-b", title: "Ăn ngủ", approved_seq: null, seq: 1, status: "submitted" })], new Map([["les-a", 2]]));
  assert.deepEqual(entries.slice(0, 5).map(e => e.kind), ["chut_sequence", "chut_sequence", "chut_sequence", "chut_sequence", "chut_sequence"]);
  const back = entries.filter(e => e.itemId === "chut-back");
  assert.equal(back[0].status, "Cần bật lại: chuỗi đã đổi");
  assert.equal(back[1].status, "Thôi dùng");
  assert.equal(back[1].switchable, false);
  const a = entries.filter(e => e.itemId === "les-a");
  assert.equal(a[0].status, "Cần bật lại: có bản 2");
  assert.equal(a[0].labelNote, "Nhãn của bản 1");
  assert.equal(a[0].meta, null, "labels are never copied to a new version");
  assert.equal(a[1].status, "Thôi dùng: đã có bản 2");
  assert.equal(a[1].switchable, true);
  const b = entries.find(e => e.itemId === "les-b");
  assert.equal(b.status, "Chưa bật được");
  assert.equal(b.switchable, false);
  assert.equal(b.versionText, "bản 1 · chờ duyệt");
  assert.equal(entries.filter(e => matchesFilter(e, "reenable")).length, 2);
  assert.match(versionWarning(entries), /Chút · Lưng có phiên bản mới/);
});

test("a lesson on but hidden from learners says so; without tracking it does not guess", () => {
  const rows = [row({ seq: 2, effective: false })];
  assert.equal(buildEntries(read(rows), [lesson({})], new Map([["les-a", 1]])).find(e => e.itemId === "les-a").status, "Bật, chưa dùng: bài đang ẩn");
  assert.equal(buildEntries(read(rows), [lesson({})], null).find(e => e.itemId === "les-a").status, "Bật, chưa dùng");
  const lessonWarn = versionWarning(buildEntries(read([row({ seq: 1 })]), [lesson({})], null));
  assert.equal(lessonWarn, "Thở chậm có bản 2 vừa được duyệt. Bản 1 đang bật sẽ thôi được AI chọn ngay khi bản 2 hiện cho học viên. Nhãn của bản 1 không tự chép sang: kiểm lại độ dài và nhãn rồi bật bản 2.");
});

test("messages map every server refusal; a definite refusal says nothing changed", () => {
  for (const code of ["content_not_approved", "duration_mismatch", "duration_unknown", "content_limit_reached", "content_conflict", "owner_access_required", "limit_50"]) {
    assert.equal(catalogMessage(code).tone, "error", code);
  }
  assert.equal(catalogMessage("unchanged").tone, "info");
  assert.match(catalogMessage("duration_mismatch", 117).body, /1:57/);
  const refused = catalogMessage("invalid_ai_catalog_entry");
  assert.equal(refused.title, "Chưa lưu được");
  assert.match(refused.body, /Không có gì đổi cho học viên/);
});

test("an uncertain result (503, no reply, no code) never claims nothing changed", () => {
  for (const code of ["content_result_uncertain", "network", ""]) {
    const message = catalogMessage(code);
    assert.equal(message.title, "Chưa chắc đã lưu", code);
    assert.match(message.body, /^Chưa chắc đã lưu\. Xem công tắc bên dưới/, code);
    assert.doesNotMatch(message.body, /Không có gì đổi/, code);
  }
  assert.doesNotMatch(catalogMessage("duration_read_error").body, /Không có gì đổi/);
});

test("a rapid double toggle sends one request; the second tap is refused, not queued", async () => {
  const guard = { busy: false };
  let calls = 0, release;
  const task = () => { calls += 1; return new Promise(resolve => { release = resolve; }); };
  const first = runOnce(guard, task);
  const second = runOnce(guard, task);
  assert.equal(await second, "busy");
  assert.equal(calls, 1);
  release(true);
  assert.equal(await first, true);
  assert.equal(guard.busy, false);
  // A failure also frees the guard, so the next tap works.
  await assert.rejects(runOnce(guard, () => { calls += 1; return Promise.reject(new Error("x")); }));
  assert.equal(guard.busy, false);
  assert.equal(await runOnce(guard, async () => { calls += 1; return "ok"; }), "ok");
  assert.equal(calls, 3);
});

test("parseCatalogRead keeps only well-formed rows and drops bad meta", () => {
  assert.equal(parseCatalogRead(null), null);
  assert.equal(parseCatalogRead({ rows: [] }), null);
  const parsed = parseCatalogRead({ rows: [row({}), { kind: "other" }, row({ meta: { locale: "fr" } })], truncated: true, events: [], chutSequences });
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[1].meta, null);
  assert.equal(parsed.truncated, true);
});

test("failover chain: providers in order, models in order, at most the fixed 3 attempts", () => {
  assert.equal(AI_TURN_LIMITS, EDGE_LIMITS, "the screen reads the Edge constant itself");
  assert.deepEqual([AI_TURN_LIMITS.maxAttempts, AI_TURN_LIMITS.attemptTimeoutMs, AI_TURN_LIMITS.turnDeadlineMs], [3, 40_000, 120_000]);
  assert.deepEqual(TIER_LABEL, ["Chính", "Dự phòng 1", "Dự phòng 2"]);
  const models = [
    { provider: "anthropic", model_id: "a1" }, { provider: "openrouter", model_id: "o1" }, { provider: "anthropic", model_id: "a2" },
    { provider: "gemini", model_id: "g1" }, { provider: "openrouter", model_id: "o2" },
  ];
  const all = () => true;
  assert.deepEqual(failoverTiers(["openrouter", "anthropic", "gemini"], models, all, all).map(m => m.model_id), ["o1", "o2", "a1"]);
  assert.deepEqual(failoverTiers(["openrouter", "anthropic", "gemini"], models, p => p !== "openrouter", (_p, m) => m !== "a2").map(m => m.model_id), ["a1", "g1"]);
  assert.deepEqual(failoverTiers(["gemini"], models, all, all).map(m => m.model_id), ["g1"]);
  assert.deepEqual(failoverTiers(["openrouter"], models, () => false, all), []);
});
