import assert from "node:assert/strict";
import test from "node:test";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";
import { buildChutSequence, CHUT_REGIONS, CHUT_SHORT_CLIPS, chutRegion } from "../src/chut/sequences.ts";
import { CHUT_RULE_DAYS, chutSuggestion, rotateRegion } from "../src/chut/chutRules.ts";
import { parsePracticeLog, serializePracticeLog, suggestNextRegion } from "../src/chut/practiceLog.ts";
import { parseGuestJournal, serializeGuestJournal } from "../src/app/guestJournal.ts";
import { BODY_REGIONS } from "../src/bodyRegions.ts";

// CL1 (plan 2026-12-04-chut-l1-upgrade, mock approved by the Owner 3/12): rule-based next suggestion from the learner's own
// answer, the 2-clip short version, and the two device-only fields it needs. Fictional sessions and ids only.
const ORDER = CHUT_REGIONS.map(region => region.id);
const TODAY = "2026-12-03";
const ID = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const session = (n, regionId, day, watched, total, extra = {}) => ({ id: ID(n), regionId, day, watched, total, ...extra });
const suggest = (sessions, answers = {}, options = {}) => chutSuggestion({
  sessions, answers: new Map(Object.entries(answers)), today: TODAY, enabled: true, regionOrder: ORDER, ...options,
});

test("R6: no session, cleared data, reading not allowed or the latest session older than 7 days → no suggestion", () => {
  assert.deepEqual(suggest([]), { rule: "R6", regionId: null, short: false, last: null, answer: null });
  assert.equal(suggest([session(1, "back", TODAY, 4, 4)], {}, { enabled: false }).rule, "R6", "account without the feedback consent");
  assert.equal(CHUT_RULE_DAYS, 7);
  assert.equal(suggest([session(1, "back", "2026-11-26", 4, 4)], { [ID(1)]: "better" }).rule, "R3", "exactly 7 days ago still counts");
  assert.equal(suggest([session(1, "back", "2026-11-25", 4, 4)], { [ID(1)]: "worse" }).rule, "R6", "8 days ago is too old, even after a worse answer");
  assert.equal(suggest([session(1, "back", "2026-12-04", 4, 4)]).rule, "R6", "a day after today is ignored");
  assert.equal(suggest([session(1, null, TODAY, 2, 2)]).rule, "R6", "a session outside the four areas is not read");
  assert.equal(suggest([session(1, "back", "not-a-day", 2, 2)]).rule, "R6");
  assert.equal(suggest([session(1, "back", TODAY, 4, 4)], {}, { today: "bad" }).rule, "R6");
});

test("R1: the latest session answered “Khó chịu hơn” → no area highlighted, whatever the length", () => {
  for (const [watched, total] of [[4, 4], [1, 4]]) {
    const result = suggest([session(1, "back", "2026-11-30", 4, 4), session(2, "neck-shoulders", TODAY, watched, total)], { [ID(1)]: "better", [ID(2)]: "worse" });
    assert.equal(result.rule, "R1");
    assert.equal(result.regionId, null);
    assert.equal(result.answer, "worse");
  }
  assert.equal(suggest([session(1, "back", "2026-11-30", 4, 4, {}), session(2, "neck-shoulders", TODAY, 4, 4)], { [ID(1)]: "worse" }).rule, "R4", "only the latest answer counts");
});

test("R2: a full sequence stopped early → the short version of the same area; a short one stopped early again → rotation", () => {
  const early = suggest([session(1, "neck-shoulders", TODAY, 1, 4)]);
  assert.deepEqual({ rule: early.rule, regionId: early.regionId, short: early.short }, { rule: "R2", regionId: "neck-shoulders", short: true });
  assert.equal(suggest([session(1, "back", TODAY, 2, 4)], { [ID(1)]: "better" }).rule, "R2", "an answer does not change a stop");
  const again = suggest([session(1, "neck-shoulders", "2026-12-02", 1, 4), session(2, "neck-shoulders", TODAY, 1, 2, { short: true })]);
  assert.equal(again.rule, "R4", "no shorter version exists, so Chút just rotates");
  assert.equal(again.regionId, "back");
  assert.equal(again.short, false);
  const finishedShort = suggest([session(1, "neck-shoulders", TODAY, 2, 2, { short: true })], { [ID(1)]: "unchanged" });
  assert.equal(finishedShort.rule, "R3", "a short version watched to the end goes back to full sequences");
  assert.equal(finishedShort.regionId, "back");
});

test("R3 / R4: rotation; the answer is kept only for a full session answered better or unchanged", () => {
  const r3 = suggest([session(1, "back", TODAY, 4, 4)], { [ID(1)]: "better" });
  assert.deepEqual({ rule: r3.rule, regionId: r3.regionId, short: r3.short, answer: r3.answer }, { rule: "R3", regionId: "neck-shoulders", short: false, answer: "better" });
  for (const answer of ["uncertain", "skipped", undefined]) {
    const r4 = suggest([session(1, "back", TODAY, 4, 4)], answer ? { [ID(1)]: answer } : {});
    assert.equal(r4.rule, "R4", String(answer));
    assert.equal(r4.answer, null);
  }
  assert.equal(suggest([{ regionId: "back", day: TODAY, watched: 4, total: 4 }]).rule, "R4", "a session from another device without an id has no answer");
  const rotated = suggest([session(1, "neck-shoulders", "2026-11-29", 4, 4), session(2, "back", "2026-11-30", 3, 3), session(3, "hips-legs", "2026-12-01", 3, 3), session(4, "whole-body", TODAY, 4, 4)]);
  assert.equal(rotated.regionId, "neck-shoulders", "the area practised longest ago");
});

test("R5: all four areas already practised today → no area highlighted, checked before R2 (Owner 5/12)", () => {
  const all = ORDER.map((regionId, index) => session(index + 1, regionId, TODAY, 2, 2));
  assert.equal(suggest(all, { [ID(4)]: "better" }).rule, "R5");
  assert.equal(suggest(all.slice(0, 3)).rule, "R4");
  const stopped = [...all.slice(0, 3), session(4, "whole-body", TODAY, 1, 4)];
  const rest = suggest(stopped);
  assert.deepEqual({ rule: rest.rule, regionId: rest.regionId, short: rest.short }, { rule: "R5", regionId: null, short: false }, "with all four areas done today, rest wins over the short version");
  assert.equal(suggest([...all.slice(0, 2), session(4, "whole-body", TODAY, 1, 4)]).rule, "R2", "three areas today: a stop still offers the short version");
  assert.equal(suggest(stopped, { [ID(4)]: "worse" }).rule, "R1", "a worse answer still comes first");
});

test("the latest session is the one with the latest day; a later entry wins on the same day; sessions with 0 clips are not read", () => {
  assert.equal(suggest([session(2, "back", TODAY, 4, 4), session(1, "hips-legs", "2026-12-01", 1, 3)]).last.regionId, "back");
  assert.equal(suggest([session(1, "back", TODAY, 4, 4), session(2, "hips-legs", TODAY, 1, 3)]).rule, "R2");
  assert.equal(suggest([session(1, "back", TODAY, 0, 4)]).rule, "R6");
});

test("rotateRegion agrees with suggestNextRegion on the end screen", () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let round = 0; round < 200; round += 1) {
    const length = Math.floor(random() * 6);
    const entries = Array.from({ length }, () => ({ regionId: random() < 0.1 ? null : ORDER[Math.floor(random() * ORDER.length)] }));
    const current = random() < 0.2 ? null : ORDER[Math.floor(random() * ORDER.length)];
    assert.equal(rotateRegion(entries, current, ORDER), suggestNextRegion(entries, current, ORDER), JSON.stringify({ entries, current }));
  }
});

test("the short version is the first two approved clips of each area", () => {
  assert.equal(CHUT_SHORT_CLIPS, 2);
  const expected = { "neck-shoulders": ["06", "07"], back: ["04", "27"], "hips-legs": ["12", "08"], "whole-body": ["10", "13"] };
  for (const region of CHUT_REGIONS) {
    const short = buildChutSequence(FREE_COURSES, region, { short: true });
    assert.equal(short.short, true, region.id);
    assert.equal(short.fallback, false);
    assert.deepEqual(short.clips.map(clip => clip.lessonId), expected[region.id]);
    assert.equal(short.totalSeconds, short.clips.reduce((sum, clip) => sum + clip.seconds, 0));
    assert.equal(buildChutSequence(FREE_COURSES, region).short, false);
  }
  const lesson = (id, visibility = "unlisted") => ({ id, title: id, youtubeId: `yt${id}`, duration: "0:40", visibility, orientation: "portrait" });
  const partial = [{ id: "gentle", title: "g", lessons: [lesson("06"), lesson("07", "private"), lesson("01"), lesson("10")] }];
  const fallback = buildChutSequence(partial, chutRegion("neck-shoulders"), { short: true });
  assert.equal(fallback.fallback, true, "a short version that lost a clip falls back like a full one");
  assert.equal(fallback.short, false);
});

test("practice log keeps `short: true` on this device only and drops any other value", () => {
  const entry = { id: ID(1), day: TODAY, regionId: "back", watched: 1, total: 2, seconds: 40, short: true };
  const kept = parsePracticeLog(serializePracticeLog([entry]), TODAY);
  assert.deepEqual(kept, [entry]);
  const plain = parsePracticeLog(serializePracticeLog([{ ...entry, short: undefined }]), TODAY);
  assert.equal("short" in plain[0], false, "an ordinary session stores no short field");
  const tampered = JSON.stringify(JSON.parse(serializePracticeLog([entry]))).replace('"short":true', '"short":"yes"');
  assert.deepEqual(parsePracticeLog(tampered, TODAY), [], "an invalid entry is dropped, as for any other bad field");
});

test("guest journal keeps a valid practiceId linking the answer to its session, and drops anything else", () => {
  const base = { id: "a", day: 0, date: TODAY, time: "08:30", kind: "Sau tập", status: null, observations: [], outcome: "Như cũ" };
  const kept = parseGuestJournal(serializeGuestJournal([{ ...base, practiceId: ID(5) }]), BODY_REGIONS);
  assert.equal(kept[0].practiceId, ID(5));
  const raw = JSON.stringify(JSON.parse(serializeGuestJournal([base]))).replace('"kind":"Sau tập"', '"kind":"Sau tập","practiceId":"not-an-id"');
  assert.equal("practiceId" in parseGuestJournal(raw, BODY_REGIONS)[0], false);
  assert.equal(serializeGuestJournal([{ ...base, practiceId: "<b>" }]).includes("practiceId"), false);
  assert.equal(serializeGuestJournal([base]).includes("practiceId"), false, "older entries serialize unchanged");
});
