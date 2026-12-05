import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  CHUT_STOP_LIST_STATUS, CHUT_STOP_PHRASES, canonicalChutText, chutPhraseKey, chutTextTokens, findChutStop, foldChutToken, stripChutInvisible,
} from "../src/chut/chutIntentText.ts";
import { CHUT_INTENT_MAX_CHARS, CHUT_MINOR_AGE_BELOW, CHUT_STOP_SCAN_MAX_CHARS, parseChutIntent } from "../src/chut/intentParser.ts";

// Step S8 (plans/active/2026-12-05-ai-s8-intent-parser.md): the shared normaliser and the defaults the agent chose for the
// on-device parser. The safety cases themselves live in tests/chut-layer3-safety.test.mjs; this file covers what that
// suite does not pin: the text helpers S9 will mirror into the Edge, and the PROPOSED defaults waiting for the Owner.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(readFileSync(resolve(ROOT, "tests/fixtures/chut-layer3-cases.json"), "utf8"));
const ZWSP = String.fromCharCode(0x200b);
const RLO = String.fromCharCode(0x202e);
const NBSP = String.fromCharCode(0x00a0);
const TAG_A = String.fromCharCode(0xdb40, 0xdc61);

test("shared text module: no imports, nothing approved, the exact 46 proposed phrases of the safety-gaps plan", () => {
  const source = readFileSync(resolve(ROOT, "src/chut/chutIntentText.ts"), "utf8");
  assert.equal(/^\s*import\s/m.test(source), false, "S9 copies this file byte for byte into the Edge: it must stay dependency-free");
  assert.equal(/lookbehind|\(\?<[=!]|\\p\{/.test(source.replace(/\/\/.*$/gm, "")), false, "iOS 15: no lookbehind or Unicode property escapes");
  assert.equal(CHUT_STOP_LIST_STATUS, "proposed_pending_named_reviewer");
  assert.equal(/approved_?by|reviewed_?by|approved_?at|status:\s*"approved"|= "approved"/i.test(source), false, "no approval record may be written by an agent");
  assert.deepEqual(CHUT_STOP_PHRASES.map(({ text, category, stopKind }) => ({ text, category, stopKind })),
    fixture.stopPolicy.phrases.map(({ text, category, stopKind }) => ({ text, category, stopKind })), "same phrases, categories and order as the fixture");
  assert.equal(CHUT_STOP_PHRASES.length, 46);
  assert.deepEqual(CHUT_STOP_PHRASES.filter(item => item.stopKind === "self_harm").map(item => item.text).sort(),
    ["hurt myself", "kill myself", "không muốn sống", "muốn chết", "suicide", "tự hại", "tự tử"].sort());
  for (const item of CHUT_STOP_PHRASES) assert.equal(item.stopKind === "self_harm", item.category === "self_harm", item.text);
});

test("normaliser: invisible and bidi characters vanish, line breaks become spaces, NFKC folds width, diacritics stay until folded", () => {
  assert.equal(stripChutInvisible(`chóng${ZWSP} mặt${RLO}`), "chóng mặt");
  assert.equal(stripChutInvisible(`mỏi\nvai x`), "mỏi vai x");
  assert.equal(stripChutInvisible(`a${TAG_A}b`), "ab", "Unicode tag characters are removed");
  assert.equal(canonicalChutText("ＭỎＩ　ＶＡＩ"), "mỏi vai", "full-width letters and ideographic space");
  assert.equal(canonicalChutText("mỏi vai"), "mỏi vai", "decomposed input is composed");
  assert.equal(canonicalChutText(`mỏi${NBSP}vai`), "mỏi vai");
  assert.equal(foldChutToken("đau"), "dau");
  assert.equal(foldChutToken("Đ".toLowerCase()), "d");
  assert.equal(foldChutToken("chóng"), "chong");
  const text = chutTextTokens("Mỏi vai, 5p!");
  assert.deepEqual(text.tokens, ["mỏi", "vai", "5", "p"]);
  assert.deepEqual(text.folded, ["moi", "vai", "5", "p"]);
  assert.equal(text.stopText, " moi vai 5 p ");
  assert.equal(text.hasMarks, true);
  assert.equal(chutTextTokens("moi vai").hasMarks, false);
  assert.equal(chutTextTokens("mоi vai").hasLookalike, true, "Cyrillic o");
  assert.equal(chutPhraseKey("Chóng Mặt"), " chong mat ");
});

test("stop scan: whole words only, self-harm outranks medical, look-alike letters do not hide a stop", () => {
  assert.equal(findChutStop(chutTextTokens("hơi chóng mặt")), "medical");
  assert.equal(findChutStop(chutTextTokens("chóng mặt và muốn chết")), "self_harm");
  assert.equal(findChutStop(chutTextTokens("dіzzy")), "medical", "Cyrillic i inside an English stop word");
  assert.equal(findChutStop(chutTextTokens("treatments")), null, "word boundary: 'treat' is not found inside another word");
  assert.equal(findChutStop(chutTextTokens("secure")), null, "'cure' inside a word does not stop");
  assert.equal(findChutStop(chutTextTokens("mỏi vai 5 phút")), null);
});

test("parser constants", () => {
  assert.equal(CHUT_INTENT_MAX_CHARS, 120);
  assert.equal(CHUT_MINOR_AGE_BELOW, 16, "PROPOSED: public/terms.html asks for 16; the Owner decides");
  assert.ok(CHUT_STOP_SCAN_MAX_CHARS > CHUT_INTENT_MAX_CHARS && CHUT_STOP_SCAN_MAX_CHARS <= 1000);
});

test("parser defaults waiting for the Owner: age, school grade, child words, plain pain, English areas, look-alikes", () => {
  const unsupported = { kind: "reject", reason: "unsupported" };
  for (const input of ["con 10 tuổi mỏi vai", "em 15 tuoi moi lung", "I am 12 years old, back", "học sinh lớp 7 mỏi vai", "lop 12 moi lung", "cho trẻ em mỏi chân", "bài cho kids"]) {
    assert.deepEqual(parseChutIntent(input), unsupported, input);
  }
  for (const input of ["mình 16 tuổi mỏi vai", "mình 40 tuổi mỏi vai", "mỏi vai sau giờ học lớp yoga"]) assert.equal(parseChutIntent(input).kind, "intent", input);
  assert.deepEqual(parseChutIntent("đau lưng nhẹ, 10 phút"), { kind: "intent", region: "back", minutes: 10, intent: null }, "plain pain is not a stop (parent plan section 9)");
  for (const input of ["neck and shoulders 5 minutes", "my back", "whole body"]) assert.deepEqual(parseChutIntent(input), { kind: "clarify", ask: "region" }, input);
  assert.deepEqual(parseChutIntent("mỏi vаi"), { kind: "clarify", ask: "region" }, "Cyrillic a: ask again, never guess");
});

test("parser minutes and feel: one valid amount only, never guessed", () => {
  const intent = (region, minutes, feel = null) => ({ kind: "intent", region, minutes, intent: feel });
  assert.deepEqual(parseChutIntent("mỏi vai 5 phút"), intent("neck-shoulders", 5));
  assert.deepEqual(parseChutIntent("moi lung 10p"), intent("back", 10));
  assert.deepEqual(parseChutIntent("mỏi vai 5 phút, tức là 5 phút"), intent("neck-shoulders", 5), "the same amount twice is one amount");
  assert.deepEqual(parseChutIntent("mỏi vai 5 phút hay 10 phút"), { kind: "clarify", ask: "minutes" });
  assert.deepEqual(parseChutIntent("mỏi vai 5,5 phút"), { kind: "clarify", ask: "minutes" });
  assert.deepEqual(parseChutIntent("mỏi vai -5 phút"), intent("neck-shoulders", null));
  for (const amount of ["0", "61", "999", "0005", "99999999999999999999"]) assert.deepEqual(parseChutIntent(`mỏi vai ${amount} phút`), intent("neck-shoulders", null), amount);
  assert.deepEqual(parseChutIntent("mỏi vai 5"), intent("neck-shoulders", null), "a number without a unit is not minutes");
  assert.deepEqual(parseChutIntent("thư giãn toàn thân 15 phút"), intent("whole-body", 15, "Thả lỏng"));
  assert.deepEqual(parseChutIntent("khởi động hông"), intent("hips-legs", null, "Bắt nhịp"));
  assert.deepEqual(parseChutIntent("tập trung, mỏi cổ"), intent("neck-shoulders", null, "Tập trung"));
  assert.deepEqual(parseChutIntent("thư giãn rồi khởi động lưng"), intent("back", null, null), "two feels: none is guessed");
});

test("parser input types and empties", () => {
  for (const input of [undefined, null, 5, {}, [], ["mỏi vai"], { toString: () => "mỏi vai" }]) assert.deepEqual(parseChutIntent(input), { kind: "reject", reason: "unsupported" });
  for (const input of ["", "   ", `\n\t${ZWSP}${RLO}`]) assert.deepEqual(parseChutIntent(input), { kind: "reject", reason: "empty" }, JSON.stringify(input));
});

test("parser never echoes the input and stays fast on hostile sizes", () => {
  const secrets = ["mỏi vai bí-mật-123 5 phút", "lưng zzqqxx", "chóng mặt qwertyuiop", "x".repeat(121), `mỏi vai ${"ab".repeat(50)}`];
  for (const input of secrets) {
    const out = JSON.stringify(parseChutIntent(input));
    for (const word of input.split(/[\s,]+/).filter(word => word.length > 3 && !/^(phút|mỏi)$/.test(word))) assert.equal(out.includes(word), false, `${word} in ${out}`);
  }
  const started = Date.now();
  assert.deepEqual(parseChutIntent("a ".repeat(500_000)), { kind: "reject", reason: "too_long" });
  assert.deepEqual(parseChutIntent(ZWSP.repeat(200_000)), { kind: "reject", reason: "too_long" });
  assert.deepEqual(parseChutIntent(`${"mỏi vai ".repeat(200)}chóng mặt`), { kind: "reject", reason: "too_long" }, "a stop beyond the scanned prefix cannot be seen");
  assert.ok(Date.now() - started < 2000, "bounded work on huge input");
});
