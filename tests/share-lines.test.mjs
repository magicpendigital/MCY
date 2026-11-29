import test from "node:test";
import assert from "node:assert/strict";
import {
  SHARE_CARD_LINE_MAX, nextShareLine, pickShareLine, s1DateLabel, s1Group, s2WeekLabel,
  shareLine, shareLineIds, topicInSentence,
} from "../src/share/shareLines.ts";

const withTopic = { minutes: "2", topic: "cổ và vai", count: 4 };
const noTopic = { ...withTopic, topic: null };
const groups = ["first", "back", "week", "morning", "evening", "midday", "weekly"];

test("approved lines render with real values", () => {
  assert.deepEqual(shareLine("evening.3", withTopic), {
    id: "evening.3", card: "2 phút cho cổ và vai, sau một ngày dài.", caption: "Sau một ngày dài, mình chọn vài phút cho cổ và vai.",
  });
  assert.equal(shareLine("evening.3", noTopic).card, "2 phút cho mình, sau một ngày dài.");
  assert.equal(shareLine("evening.1", noTopic).caption, "Sau một ngày dài, mình chọn vài phút cho chính mình.");
  assert.equal(shareLine("morning.1", noTopic).caption, "Bắt đầu ngày bằng vài phút cho chính mình.");
  assert.equal(shareLine("first.1", { ...withTopic, minutes: "2,5" }).caption, "Lần đầu thử tập 2,5 phút cùng Một chút yoga.");
  assert.equal(shareLine("week.1", withTopic).card, "Lần thứ 4 trong tuần.");
  assert.equal(shareLine("week.2", withTopic).caption, "Một chút mỗi ngày, tuần này được 4 lần. #motchutyoga");
  assert.equal(shareLine("weekly.1", { ...withTopic, count: 1 }).card, "1 lần một chút.");
  assert.equal(shareLine("nope.1", withTopic), null);
  assert.equal(shareLine("evening.9", withTopic), null);
});

test("no line uses an exclamation mark, and every card line fits", () => {
  const longTopic = { minutes: "12,5", topic: "hông, đùi và phần lưng dưới kéo dài", count: 12 };
  for (const group of groups) {
    for (const id of shareLineIds(group)) {
      for (const values of [withTopic, noTopic, longTopic]) {
        const line = shareLine(id, values);
        assert.ok(line.card.length <= SHARE_CARD_LINE_MAX, `${id}: ${line.card}`);
        assert.ok(!/!/.test(line.card + line.caption), id);
        if (!values.topic) assert.ok(!line.card.includes("cổ và vai") && !line.caption.includes("cổ và vai"), id);
      }
    }
  }
  assert.equal(shareLine("evening.3", longTopic).card, "12,5 phút cho mình, sau một ngày dài.");
});

test("pick never repeats the previous line when another exists", () => {
  for (const group of groups) {
    const ids = shareLineIds(group);
    for (const previous of ids) {
      for (const r of [0, 0.3, 0.6, 0.999]) {
        const line = pickShareLine(group, withTopic, previous, () => r);
        if (ids.length > 1) assert.notEqual(line.id, previous);
        else assert.equal(line.id, previous);
      }
    }
  }
  assert.equal(nextShareLine("evening", withTopic, "evening.3").id, "evening.1");
  assert.equal(nextShareLine("evening", withTopic, "evening.1").id, "evening.2");
});

test("S1 group priority: first, back, week, time of day", () => {
  const today = "2026-11-29";
  assert.equal(s1Group({ sessionDays: [today], today, weekCount: 1, hour: 20 }), "first");
  assert.equal(s1Group({ sessionDays: ["2026-11-25", today], today, weekCount: 5, hour: 20 }), "back");
  assert.equal(s1Group({ sessionDays: ["2026-11-27", today], today, weekCount: 2, hour: 20 }), "evening");
  assert.equal(s1Group({ sessionDays: ["2026-11-25", today, today], today, weekCount: 3, hour: 9 }), "week");
  assert.equal(s1Group({ sessionDays: ["2026-11-27", "2026-11-28", today], today, weekCount: 3, hour: 9 }), "week");
  assert.equal(s1Group({ sessionDays: ["2026-11-28", today], today, weekCount: 2, hour: 10 }), "morning");
  assert.equal(s1Group({ sessionDays: ["2026-11-28", today], today, weekCount: 2, hour: 11 }), "midday");
  assert.equal(s1Group({ sessionDays: ["2026-11-28", today], today, weekCount: 2, hour: 17 }), "evening");
});

test("dates on the card", () => {
  assert.equal(s1DateLabel("2026-11-29"), "CN 29/11");
  assert.equal(s1DateLabel("2026-11-23"), "T2 23/11");
  assert.equal(s2WeekLabel("2026-11-23"), "23–29/11");
  assert.equal(s2WeekLabel("2026-11-30"), "30/11–6/12");
  assert.equal(topicInSentence("Cổ và vai"), "cổ và vai");
  assert.equal(topicInSentence(""), null);
  assert.equal(topicInSentence(null), null);
});
