import assert from "node:assert/strict";
import test from "node:test";
import { validPayload, validLabels, missingForChut } from "../supabase/functions/_shared/contentWorkspaceContract.ts";
import { blankLabels, labelChips, labelsFromPayload, labelsToPayload, missingFor, missingForPayload, missingWarning, MAX_CONTEXTS, listLabelTag } from "../src/staff/lessonLabels.ts";

// CL3 (Owner 13/12): teacher labels for Chút. Fictional lesson, no real data.
const base = { youtubeId: "AAAAAAAAAAA", summary: "Fictional", durationLabel: "0:43", orientation: "portrait", areas: ["back"] };
const full = { pace: "slow", floorContact: false, guidance: "more", intents: ["Thả lỏng"], energy: ["Thấp", "Bình thường"], contexts: ["ngoi_nhieu", "nguoi_moi"] };

test("a video lesson payload accepts the optional labels key and stays valid without it", () => {
  assert.equal(validPayload("video_lesson", base), true);
  assert.equal(validPayload("video_lesson", { ...base, labels: full }), true);
  assert.equal(validPayload("video_lesson", { ...base, labels: {} }), true);
  assert.equal(validPayload("video_lesson", { ...base, labels: { pace: "steady" } }), true);
});
test("labels refuse unknown keys, unknown words, duplicates, free text and more than three contexts", () => {
  const bad = [
    { ...full, age: "60+" }, { ...full, notes: "free text" }, { pace: "fast" }, { guidance: "none" }, { floorContact: "yes" }, { floorContact: 1 },
    { intents: ["Thư giãn"] }, { intents: ["Thả lỏng", "Thả lỏng"] }, { intents: "Thả lỏng" }, { energy: ["Cao"] }, { energy: [1] },
    { contexts: ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe", "nhe_khop"] }, { contexts: ["dau_lung"] }, { contexts: ["nguoi_moi", "nguoi_moi"] },
    [], null, "slow", 3,
  ];
  for (const labels of bad) { assert.equal(validLabels(labels), false, JSON.stringify(labels)); assert.equal(validPayload("video_lesson", { ...base, labels }), false, JSON.stringify(labels)); }
  assert.equal(validLabels({ contexts: ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe"] }), true);
});
test("other kinds do not take labels", () => {
  assert.equal(validPayload("course_group", { summary: "x", lessonIds: ["video-0123456789abcdef"], labels: full }), false);
});
test("what Chút still lacks is read from areas, pace, floor and guidance only", () => {
  assert.deepEqual(missingForChut(base), ["pace", "floorContact", "guidance"]);
  assert.deepEqual(missingForChut({ ...base, areas: [] }), ["areas", "pace", "floorContact", "guidance"]);
  assert.deepEqual(missingForChut({ ...base, labels: { pace: "slow" } }), ["floorContact", "guidance"]);
  assert.deepEqual(missingForChut({ ...base, labels: { pace: "slow", floorContact: false, guidance: "less" } }), []);
  assert.deepEqual(missingForChut({ ...base, labels: { floorContact: true, pace: "steady", guidance: "more" }, areas: ["back"] }), []);
  assert.deepEqual(missingForChut(null), ["areas", "pace", "floorContact", "guidance"]);
  assert.deepEqual(missingForPayload({ ...base, labels: full }), []);
});
test("the form saves only what was chosen, keeps a fixed order and round-trips", () => {
  assert.equal(labelsToPayload(blankLabels()), undefined);
  const form = labelsFromPayload(full);
  assert.deepEqual(form, { pace: "slow", floor: "no", guidance: "more", intents: ["Thả lỏng"], energy: ["Thấp", "Bình thường"], contexts: ["ngoi_nhieu", "nguoi_moi"] });
  assert.deepEqual(labelsToPayload(form), full);
  // "no floor" is a real answer, not a missing one.
  assert.equal(labelsToPayload({ ...blankLabels(), floor: "no" }).floorContact, false);
  assert.deepEqual(missingFor(["back"], { ...blankLabels(), floor: "no" }), ["pace", "guidance"]);
  assert.equal(validPayload("video_lesson", { ...base, labels: labelsToPayload({ ...form, contexts: ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe", "nhe_khop", "truoc_ngu"] }) }), true, "the form caps contexts at three");
  assert.equal(labelsToPayload({ ...form, contexts: ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe", "nhe_khop"] }).contexts.length, MAX_CONTEXTS);
});
test("unreadable saved labels become 'not chosen' and never throw", () => {
  for (const v of [undefined, null, "x", [], { pace: "fast" }, { contexts: ["a"] }]) assert.deepEqual(labelsFromPayload(v), blankLabels());
});
test("warning names what is missing and the consequence; chips are short and fixed", () => {
  const text = missingWarning(["pace", "floorContact"]);
  assert.match(text, /thiếu nhịp, nằm sàn/);
  assert.match(text, /Chút sẽ chưa dùng bài này/);
  assert.match(text, /vẫn lưu và gửi được/);
  assert.deepEqual(labelChips({ labels: full }), ["Nhịp: Chậm", "Không nằm sàn", "Hướng dẫn: Nói nhiều, từng bước", "Ý định: Thả lỏng", "Năng lượng: Thấp, Bình thường", "Ngồi nhiều", "Người mới"]);
  assert.deepEqual(labelChips({}), []);
});

import { blankLesson, upgradeLocalLesson, validLocalLesson } from "../src/staff/lessonDraft.ts";
const oldForm = { id: null, seq: 0, title: "Giãn cổ", youtubeId: "AAAAAAAAAAA", summary: "x", duration: "0:43", orientation: "portrait", tags: "", areas: ["back"] };
test("a draft saved before the Nhãn step (four steps, no labels) is still read and its old steps 3 and 4 become 4 and 5", () => {
  for (const [oldStep, newStep] of [[1, 1], [2, 2], [3, 4], [4, 5]]) {
    const stored = { form: oldForm, step: oldStep, at: "2026-12-01T00:00:00.000Z" };
    assert.equal(validLocalLesson(stored), true, `step ${oldStep}`);
    const up = upgradeLocalLesson(stored);
    assert.equal(up.step, newStep);
    assert.deepEqual(up.form.labels, blankLesson.labels);
    assert.equal(up.form.title, "Giãn cổ");
  }
});
test("a new five-step draft keeps its step and labels; bad shapes are refused", () => {
  const labels = labelsFromPayload(full);
  const stored = { form: { ...oldForm, labels }, step: 5, at: "2026-12-13T00:00:00.000Z" };
  assert.equal(validLocalLesson(stored), true);
  assert.deepEqual(upgradeLocalLesson(stored), stored);
  assert.equal(validLocalLesson({ ...stored, step: 6 }), false);
  assert.equal(validLocalLesson({ ...stored, step: 0 }), false);
  assert.equal(validLocalLesson({ form: oldForm, step: 5, at: "x" }), false, "a legacy draft cannot claim step 5");
  assert.equal(validLocalLesson({ ...stored, form: { ...stored.form, labels: { pace: "fast" } } }), false);
  assert.equal(validLocalLesson({ ...stored, form: { ...stored.form, labels: { ...labels, contexts: "x" } } }), false);
  assert.equal(validLocalLesson(null), false);
});

test("the list tag follows labels_missing and is silent for anything the server did not answer in the known shape", () => {
  assert.deepEqual(listLabelTag([]), { complete: true, text: "Đủ nhãn" });
  assert.equal(listLabelTag(["pace", "guidance"]).text, "Chưa đủ nhãn · thiếu nhịp, mức hướng dẫn");
  assert.equal(listLabelTag(["guidance", "areas"]).text, "Chưa đủ nhãn · thiếu vùng, mức hướng dẫn", "fixed order, whatever the server order");
  for (const bad of [undefined, null, "x", {}, ["whatever"], ["pace", "pace"], ["areas", "pace", "floorContact", "guidance", "pace"]]) assert.equal(listLabelTag(bad), null);
  // the server rule and the client rule agree on the same payloads
  for (const p of [base, { ...base, labels: full }, { ...base, areas: [], labels: { pace: "slow" } }]) {
    const fromList = listLabelTag(missingForChut(p));
    assert.equal(fromList.complete, missingForPayload(p).length === 0);
  }
});

