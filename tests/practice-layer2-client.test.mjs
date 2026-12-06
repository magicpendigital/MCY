// U4 (plans/active/2026-12-06-ai-u4-client-layer2.md): the learner client of practice contract v2. Pure functions, fictional data,
// no network. Every answer that is not exactly the contract must be dropped so the screen keeps the rule suggestion.
import assert from "node:assert/strict";
import test from "node:test";
import {
  LAYER2_SILENT_ERRORS, PRACTICE_CAPABILITY_BODY, PRACTICE_CONTRACT_V1, PRACTICE_CONTRACT_V2, formatSeconds, parseLayer2Selected,
  readLayer2Answer, readPracticeCapability, resolveLayer2Choice, selectPlanBody,
} from "../src/practice/layer2Client.ts";
import { readFileSync } from "node:fs";
import { CHUT_SEQUENCES } from "../supabase/functions/_shared/layer2Catalog.ts";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";

const REQ = "11111111-2222-4333-8444-555555555555";
const REV = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const HASH = "a".repeat(64);
const context = { revision: REV, locale: "vi-VN", minutes: 10, energy: null, intent: "Thả lỏng", bodyStatus: null, regions: [], pace: "slow", guidance: "less", floor: "allowed" };
const selected = (choice, extra = {}) => ({ status: "selected", requestId: REQ, contextRevision: REV, choice, ranker: "ai", ...extra });

test("the client asks for contract v2 by name", () => {
  assert.equal(PRACTICE_CONTRACT_V2, "reviewed-practice-2");
  assert.deepEqual(PRACTICE_CAPABILITY_BODY, { action: "capability", contract: "reviewed-practice-2" });
});

test("capability is ready only for an available answer naming a known contract; the contract is remembered", () => {
  assert.deepEqual(readPracticeCapability({ available: true, contractVersion: "reviewed-practice-2", reason: "ready" }, false), { capability: "ready", contract: PRACTICE_CONTRACT_V2 });
  assert.deepEqual(readPracticeCapability({ available: true, contractVersion: "reviewed-practice-1" }, false), { capability: "ready", contract: PRACTICE_CONTRACT_V1 });
  // AI switch OFF (default): unchanged "disabled", no contract.
  assert.deepEqual(readPracticeCapability({ available: false, reason: "disabled", contractVersion: "reviewed-practice-2" }, false), { capability: "disabled", contract: null });
  assert.deepEqual(readPracticeCapability({ available: false, reason: "not_ready", contractVersion: "reviewed-practice-2" }, false), { capability: "not_ready", contract: null });
  assert.deepEqual(readPracticeCapability({ available: true, contractVersion: "reviewed-practice-3" }, false), { capability: "disabled", contract: null });
  assert.deepEqual(readPracticeCapability({ available: true }, false), { capability: "disabled", contract: null });
  assert.deepEqual(readPracticeCapability({ available: true, contractVersion: "reviewed-practice-2" }, true), { capability: "disabled", contract: null }, "a failed call is never ready");
  assert.deepEqual(readPracticeCapability(null, false), { capability: "disabled", contract: null });
  assert.deepEqual(readPracticeCapability([], false), { capability: "disabled", contract: null });
});

test("select body: v2 names the contract and carries no session fields; v1 is unchanged", () => {
  assert.deepEqual(selectPlanBody(PRACTICE_CONTRACT_V2, REQ, context), { action: "select_plan", contract: "reviewed-practice-2", requestId: REQ, context });
  assert.deepEqual(selectPlanBody(PRACTICE_CONTRACT_V1, REQ, context), { action: "select_plan", requestId: REQ, context });
  assert.deepEqual(Object.keys(selectPlanBody(null, REQ, context)).sort(), ["action", "context", "requestId"]);
  for (const body of [selectPlanBody(PRACTICE_CONTRACT_V2, REQ, context)]) for (const key of ["sessionId", "contentVersion", "stopRequested", "history"]) assert.equal(key in body, false);
});

test("a v2 selected answer is accepted only with exactly the contract keys, this request and this revision", () => {
  const choice = { kind: "video_lesson", id: "video-gentle-01", version: HASH };
  assert.deepEqual(parseLayer2Selected(selected(choice), REQ, REV), { choice, ranker: "ai" });
  assert.deepEqual(parseLayer2Selected(selected(choice, { ranker: "rule" }), REQ, REV), { choice, ranker: "rule" });
  assert.equal(parseLayer2Selected(selected(choice), REQ, "other"), null, "another revision");
  assert.equal(parseLayer2Selected(selected(choice), "22222222-2222-4333-8444-555555555555", REV), null, "another request");
  assert.equal(parseLayer2Selected(selected(choice, { ranker: "model" }), REQ, REV), null);
  assert.equal(parseLayer2Selected(selected(choice, { reason: "AI text" }), REQ, REV), null, "no extra keys, no free text");
  assert.equal(parseLayer2Selected({ ...selected(choice), plan: {} }, REQ, REV), null);
  assert.equal(parseLayer2Selected(selected({ ...choice, title: "x" }), REQ, REV), null);
  assert.equal(parseLayer2Selected(selected({ ...choice, kind: "reading" }), REQ, REV), null);
  assert.equal(parseLayer2Selected(selected({ ...choice, id: "../x" }), REQ, REV), null);
  assert.equal(parseLayer2Selected(selected({ ...choice, id: "A".repeat(10) }), REQ, REV), null);
  assert.equal(parseLayer2Selected(selected({ ...choice, version: "abc" }), REQ, REV), null);
  assert.equal(parseLayer2Selected({ status: "no_match", contextRevision: REV }, REQ, REV), null);
  assert.equal(parseLayer2Selected({ status: "selected", requestId: REQ, contextRevision: REV, plan: {}, reason: "x" }, REQ, REV), null, "a v1 answer is not v2");
  assert.equal(parseLayer2Selected("{}", REQ, REV), null);
});

test("a Chút choice opens only the sequence this app plays, at the approved version and length", () => {
  const id = "chut-neck-shoulders";
  const target = resolveLayer2Choice({ kind: "chut_sequence", id, version: CHUT_SEQUENCES[id].version }, FREE_COURSES);
  assert.deepEqual(target, { kind: "chut", regionId: "neck-shoulders", title: "Chút · Cổ và vai", seconds: CHUT_SEQUENCES[id].seconds, duration: formatSeconds(CHUT_SEQUENCES[id].seconds) });
  for (const region of Object.keys(CHUT_SEQUENCES)) assert.ok(resolveLayer2Choice({ kind: "chut_sequence", id: region, version: CHUT_SEQUENCES[region].version }, FREE_COURSES), region);
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id, version: HASH }, FREE_COURSES), null, "an older or other version");
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id: "chut-arms", version: HASH }, FREE_COURSES), null);
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id: "constructor", version: HASH }, FREE_COURSES), null, "no inherited key");
  // A catalogue that cannot build the full sequence (fallback clips) is not the approved sequence.
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id, version: CHUT_SEQUENCES[id].version }, []), null);
  const shorter = FREE_COURSES.map(c => ({ ...c, lessons: c.lessons.map(l => c.id === "gentle" && l.id === "06" ? { ...l, duration: "0:01" } : l) }));
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id, version: CHUT_SEQUENCES[id].version }, shorter), null, "a changed clip length is not the approved sequence");
});

test("a lesson choice maps to a visible lesson of the loaded catalogue, by short or content id", () => {
  const course = FREE_COURSES.find(c => c.id === "gentle");
  const lesson = course.lessons.find(l => l.id === "01");
  const byContentId = resolveLayer2Choice({ kind: "video_lesson", id: "video-gentle-01", version: HASH }, FREE_COURSES);
  assert.equal(byContentId.kind, "lesson");
  assert.deepEqual({ courseId: byContentId.courseId, lessonId: byContentId.lessonId, title: byContentId.title, duration: byContentId.duration }, { courseId: "gentle", lessonId: "01", title: lesson.title, duration: lesson.duration });
  const snapshot = [{ id: "desk", title: "t", description: "d", lessons: [{ ...lesson, id: "video-desk-03" }] }];
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-desk-03", version: HASH }, snapshot).lessonId, "video-desk-03");
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-gentle-999", version: HASH }, FREE_COURSES), null, "not in the catalogue");
  const hidden = [{ id: "gentle", title: "t", description: "d", lessons: [{ ...lesson, visibility: "private" }] }];
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-gentle-01", version: HASH }, hidden), null, "a hidden lesson is never opened");
});

test("review fix 2: a pick longer than the minutes the learner chose is not shown (the card claims it fits)", () => {
  const lesson = { id: "01", title: "Long", duration: "6:00", youtubeId: "x", visibility: "public" };
  const courses = [{ id: "gentle", title: "t", description: "d", lessons: [lesson] }];
  const choice = { kind: "video_lesson", id: "video-gentle-01", version: HASH };
  assert.equal(resolveLayer2Choice(choice, courses, 5 * 60), null, "6:00 does not fit 5 minutes");
  assert.equal(resolveLayer2Choice(choice, courses, 6 * 60).lessonId, "01", "exactly the limit fits");
  assert.equal(resolveLayer2Choice(choice, [{ ...courses[0], lessons: [{ ...lesson, duration: "?" }] }], 600), null, "an unreadable length is not claimed to fit");
  const id = "chut-whole-body";   // 152 s
  assert.equal(resolveLayer2Choice({ kind: "chut_sequence", id, version: CHUT_SEQUENCES[id].version }, FREE_COURSES, 120), null);
  assert.ok(resolveLayer2Choice({ kind: "chut_sequence", id, version: CHUT_SEQUENCES[id].version }, FREE_COURSES, 300));
});

test("review fix 4: the full content id names the course; a bare id is used only when exactly one lesson has it", () => {
  const lesson = (id, title) => ({ id, title, duration: "1:00", youtubeId: "x", visibility: "public" });
  const courses = [
    { id: "desk", title: "t", description: "d", lessons: [lesson("02", "Desk 02")] },
    { id: "gentle", title: "t", description: "d", lessons: [lesson("02", "Gentle 02"), lesson("video-other-05", "Snapshot 05")] },
  ];
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-gentle-02", version: HASH }, courses).title, "Gentle 02");
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-desk-02", version: HASH }, courses).title, "Desk 02");
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "02", version: HASH }, courses), null, "an ambiguous bare id opens nothing");
  assert.equal(resolveLayer2Choice({ kind: "video_lesson", id: "video-other-05", version: HASH }, courses).title, "Snapshot 05", "a unique bare id still resolves");
});

test("review fix 1: a v2 answer for another revision, an unknown status or a bad shape is silent; known answers pass", () => {
  const choice = { kind: "chut_sequence", id: "chut-back", version: CHUT_SEQUENCES["chut-back"].version };
  assert.deepEqual(readLayer2Answer(selected(choice), REQ, REV), { kind: "pick", selected: { choice, ranker: "ai" } });
  assert.deepEqual(readLayer2Answer(selected(choice), REQ, "other-revision"), { kind: "silent" });
  assert.deepEqual(readLayer2Answer({ status: "no_match", contextRevision: "other-revision" }, REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer({ status: "clarification", contextRevision: "other-revision", question: "pace" }, REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer({ status: "something_new", contextRevision: REV }, REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer({ status: "clarification", contextRevision: REV, question: "mood" }, REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer(selected(choice, { reason: "x" }), REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer(null, REQ, REV), { kind: "silent" });
  assert.deepEqual(readLayer2Answer({ status: "no_match", contextRevision: REV, extra: 1 }, REQ, REV), { kind: "result", result: { status: "no_match", contextRevision: REV } });
  assert.deepEqual(readLayer2Answer({ status: "safety_stop", contextRevision: REV }, REQ, REV), { kind: "result", result: { status: "safety_stop", contextRevision: REV } });
  assert.deepEqual(readLayer2Answer({ status: "clarification", contextRevision: REV, question: "guidance" }, REQ, REV), { kind: "result", result: { status: "clarification", contextRevision: REV, question: "guidance" } });
});

test("review fix 1 and 3 are wired in: the screen reads v2 answers before the visible revision error; a re-check keeps the contract", () => {
  const screen = readFileSync(new URL("../src/practice/PracticeFlowScreen.tsx", import.meta.url), "utf8");
  const v2 = screen.indexOf("readLayer2Answer(data");
  const visible = screen.indexOf("Kết quả không thuộc lựa chọn hiện tại.");
  assert.ok(v2 > 0 && visible > v2, "the v2 branch returns before the generic revision check");
  assert.match(screen, /resolveLayer2Choice\(pick\.choice, courses, p\.context\.minutes \* 60\)/);
  const observer = readFileSync(new URL("../src/app/PracticeCapabilityObserver.tsx", import.meta.url), "utf8");
  const checking = observer.split("\n").filter(line => line.includes('aiCapability: "checking"'));
  assert.equal(checking.length, 1);
  assert.doesNotMatch(checking[0], /aiPracticeContract/, "the 'checking' state keeps the last confirmed contract");
});

test("unavailable answers are silent", () => {
  assert.deepEqual([...LAYER2_SILENT_ERRORS].sort(), ["ai_layer2_unavailable", "ai_temporarily_unavailable"]);
  assert.equal(formatSeconds(117), "1:57");
  assert.equal(formatSeconds(60), "1:00");
});
