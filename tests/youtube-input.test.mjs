import assert from "node:assert/strict";
import test from "node:test";
import { durationLabelFrom, youtubeIdFrom, youtubeLinkFrom } from "../src/staff/youtubeInput.ts";

test("every pasted YouTube form gives the 11-character id", () => {
  for (const [input, id] of [
    ["AAAAAAAAAAA", "AAAAAAAAAAA"],
    ["https://www.youtube.com/watch?v=BBBBBBBBBBB&t=12s", "BBBBBBBBBBB"],
    ["youtu.be/CCCCCCCCCCC?si=x", "CCCCCCCCCCC"],
    ["https://youtube.com/shorts/DDDDDDDDDDD?feature=share", "DDDDDDDDDDD"],
    ["https://m.youtube.com/watch?feature=share&v=EEEEEEEEEEE", "EEEEEEEEEEE"],
    ["  https://www.youtube-nocookie.com/embed/FFFFFFFFFFF  ", "FFFFFFFFFFF"],
  ]) assert.equal(youtubeIdFrom(input), id, input);
});

test("other hosts, schemes and short ids are refused", () => {
  for (const bad of ["", "short", "https://evil.example/watch?v=CCCCCCCCCCC", "javascript:alert(1)", "https://youtube.com/watch?v=short", "https://youtube.com.evil.example/shorts/DDDDDDDDDDD", "ftp://youtube.com/watch?v=AAAAAAAAAAA"]) {
    assert.equal(youtubeIdFrom(bad), null, bad);
    assert.equal(youtubeLinkFrom(bad), null, bad);
  }
});

test("a Shorts link is recognised so MCY can set the portrait frame; a bare id says nothing", () => {
  assert.deepEqual(youtubeLinkFrom("https://youtube.com/shorts/DDDDDDDDDDD"), { id: "DDDDDDDDDDD", shorts: true });
  assert.deepEqual(youtubeLinkFrom("www.youtube.com/shorts/DDDDDDDDDDD"), { id: "DDDDDDDDDDD", shorts: true });
  assert.deepEqual(youtubeLinkFrom("https://m.youtube.com/shorts/DDDDDDDDDDD?si=1"), { id: "DDDDDDDDDDD", shorts: true });
  assert.deepEqual(youtubeLinkFrom("https://youtu.be/CCCCCCCCCCC"), { id: "CCCCCCCCCCC", shorts: false });
  assert.deepEqual(youtubeLinkFrom("https://www.youtube.com/watch?v=BBBBBBBBBBB"), { id: "BBBBBBBBBBB", shorts: false });
  assert.deepEqual(youtubeLinkFrom("AAAAAAAAAAA"), { id: "AAAAAAAAAAA", shorts: null });
});

test("the player's seconds become a label the content contract accepts", () => {
  assert.equal(durationLabelFrom(43.2), "0:43");
  assert.equal(durationLabelFrom(725), "12:05");
  assert.equal(durationLabelFrom(59.6), "1:00");
  assert.equal(durationLabelFrom(5999), "99:59");
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 6000]) assert.equal(durationLabelFrom(bad), null, String(bad));
  for (const s of [1, 43, 725, 5999]) assert.match(durationLabelFrom(s), /^\d{1,2}:\d{2}$/);
});
