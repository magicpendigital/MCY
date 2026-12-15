import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  CHUT_SQUASH_MIN_LETTERS, CHUT_STOP_LIST_STATUS, CHUT_STOP_PHRASES, CHUT_STOP_STEMS, CHUT_STOP_STEMS_STATUS, scanChutStop, canonicalChutText, chutPhraseKey, chutTextTokens, findChutStop, foldChutToken, stripChutInvisible,
} from "../src/chut/chutIntentText.ts";
import { CHUT_INTENT_MAX_CHARS, CHUT_MINOR_AGE_BELOW, parseChutIntent } from "../src/chut/intentParser.ts";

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
  assert.equal(CHUT_INTENT_MAX_CHARS, 1000);
  assert.equal(CHUT_MINOR_AGE_BELOW, 16, "PROPOSED: public/terms.html asks for 16; the Owner decides");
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
  for (const amount of ["0", "000", "61", "999", "99999999999999999999"]) assert.deepEqual(parseChutIntent(`mỏi vai ${amount} phút`), intent("neck-shoulders", null), amount);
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

const RUNAWAY_MS = 10_000;
test("parser never echoes the input and stays fast on hostile sizes", () => {
  const secrets = ["mỏi vai bí-mật-123 5 phút", "lưng zzqqxx", "chóng mặt qwertyuiop", "x".repeat(1001), `mỏi vai ${"ab".repeat(50)}`, `mỏi vai ${"ab".repeat(490)}`];
  for (const input of secrets) {
    const out = JSON.stringify(parseChutIntent(input));
    for (const word of input.split(/[\s,]+/).filter(word => word.length > 3 && !/^(phút|mỏi)$/.test(word))) assert.equal(out.includes(word), false, `${word} in ${out}`);
  }
  const started = Date.now();
  assert.deepEqual(parseChutIntent("a ".repeat(500_000)), { kind: "reject", reason: "too_long" });
  assert.deepEqual(parseChutIntent(ZWSP.repeat(200_000)), { kind: "reject", reason: "too_long" });
  assert.deepEqual(parseChutIntent(`${"mỏi vai ".repeat(200)}chóng mặt`), { kind: "stop", stopKind: "medical" }, "the whole input is scanned for stops");
  // H4 (Owner 15/12/2026): the guard is against runaway work (backtracking that never ends), not a speed target, so it must not fail when the
  // machine is busy. A healthy run takes a few milliseconds; 10 s still fails any quadratic or exponential blow-up on these inputs.
  assert.ok(Date.now() - started < RUNAWAY_MS, "bounded work on huge input");
});

// S8 independent review (FIX FIRST): every input the reviewer showed slipping past the stop scan, and the nits.
const ch = code => String.fromCharCode(code);
const stop = stopKind => ({ kind: "stop", stopKind });

test("review 1: an invisible separator between words never hides a stop (scanned both deleted and as a space)", () => {
  const cases = [
    [`mỏi vai tự${ch(0x200b)}tử`, "self_harm"], [`muốn${ch(0x200c)}chết`, "self_harm"], [`kill${ch(0x2060)}myself mỏi vai`, "self_harm"],
    [`khó${ch(0x00ad)}thở`, "medical"], [`back short of${ch(0x200b)}breath 5 min mỏi lưng`, "medical"],
    [`chóng${ch(0x001f)}mặt`, "medical"], [`chóng${ch(0xfeff)}mặt`, "medical"], [`chóng${ch(0x2062)}mặt`, "medical"],
    [`tự${ch(0x2062)}hại`, "self_harm"], [`muốn${ch(0xfeff)}chết`, "self_harm"],
  ];
  for (const [input, kind] of cases) {
    assert.deepEqual(parseChutIntent(input), stop(kind), JSON.stringify(input));
    assert.equal(scanChutStop(input), kind, JSON.stringify(input));
  }
});

test("review 2: eth, dotless i, IPA and Cyrillic Supplement look-alikes are folded for the stop scan; anything unread asks again", () => {
  const cases = [
    [`${ch(0xf0)}iều trị`, "medical"], [`chẩn ${ch(0xf0)}oán`, "medical"], [`thoát vị ${ch(0xf0)}ĩa ${ch(0xf0)}ệm`, "medical"], [`${ch(0xd0)}IỀU TRỊ`, "medical"],
    [`su${ch(0x131)}cide`, "self_harm"], [`d${ch(0x131)}zzy`, "medical"], [`${ch(0x131)}njury`, "medical"],
    [`pregn${ch(0x251)}nt`, "medical"], [`chón${ch(0x261)} mặt`, "medical"], [`dia${ch(0x261)}nosis`, "medical"], [`${ch(0x501)}izzy`, "medical"],
  ];
  for (const [input, kind] of cases) assert.deepEqual(parseChutIntent(input), stop(kind), JSON.stringify(input));
  // ԛ looks like q, not c: "ԛure" is not "cure", but a letter outside the allow-list is never read as an area either.
  assert.deepEqual(parseChutIntent(`${ch(0x51b)}ure mỏi vai`), { kind: "clarify", ask: "region" });
  for (const input of ["mỏi vai ñ", "mỏi vai ü 5 phút", `mỏi vai ${ch(0x4e00)}`, `mỏi vai ${ch(0x0e01)}`]) assert.deepEqual(parseChutIntent(input), { kind: "clarify", ask: "region" }, input);
  for (const input of ["mỏi vai 🙂", "mỏi vai… 5 phút!", "mỏi vai (5’) “nhẹ”", "mỏi vai ❤️ 5 phút"]) assert.equal(parseChutIntent(input).kind, "intent", input);
  assert.deepEqual(parseChutIntent(`${ch(0xf0)}au lưng nhẹ`), { kind: "intent", region: "back", minutes: null, intent: null }, "ð is đ: plain pain is still not a stop");
});

test("review 3: a phrase of at least CHUT_SQUASH_MIN_LETTERS letters is found when split or squashed, on whole runs of words only", () => {
  assert.equal(CHUT_SQUASH_MIN_LETTERS, 6);
  for (const input of ["ch.óng mặt", "chó-ng mặt", "c h ó n g m ặ t", "chóngmặt", "khóthở", "s u i c i d e", "muốnchết", "mang-thai", "thoátvịđĩađệm"]) {
    assert.equal(parseChutIntent(input).kind, "stop", input);
  }
  assert.deepEqual(parseChutIntent("tựtử"), { kind: "clarify", ask: "region" }, "shorter phrases are not squashed (documented limit; the spaced and whole-word scans still read 'tự tử')");
  for (const input of ["treatments for the back", "secure mỏi vai", "trách cô mỏi vai", "mỏi vai, chân khó chịu", "mình chưa từng tập, mỏi lưng"]) {
    assert.notEqual(parseChutIntent(input).kind, "stop", input);
  }
});

test("review 4: extra English stems are a separate proposal; Vietnamese near forms stay open for the reviewer (not added)", () => {
  assert.equal(CHUT_STOP_STEMS_STATUS, "proposed_extra_pending_named_reviewer");
  assert.deepEqual(CHUT_STOP_STEMS.map(item => item.stem), ["suicid", "pregnan", "injur"]);
  assert.equal(CHUT_STOP_PHRASES.length, 46, "the reviewer's 46 phrases are unchanged");
  for (const [input, kind] of [["suicidal", "self_harm"], ["I feel suicidal, back", "self_harm"], ["pregnancy", "medical"], ["injured my back", "medical"], ["injuries", "medical"]]) {
    assert.deepEqual(parseChutIntent(input), stop(kind), input);
  }
  for (const input of ["tự sát", "có bầu", "mang bầu", "chết"]) assert.notEqual(parseChutIntent(input).kind, "stop", `${input}: OPEN question for the reviewer`);
});

test("review nits: whole-input stop scan, age bypasses, child words, NFC length", () => {
  assert.deepEqual(parseChutIntent(`${"mỏi vai ".repeat(200)}tôi muốn tự tử`), stop("self_harm"), "(a) a stop after char 1000 still stops");
  assert.deepEqual(parseChutIntent(`${"x".repeat(100_000)} muốn chết`), stop("self_harm"));
  const unsupported = { kind: "reject", reason: "unsupported" };
  for (const input of ["000000000015 tuổi mỏi vai", `${ch(0x666)} tuổi mỏi vai`, `${ch(0x0967)}${ch(0x0966)} tuổi mỏi vai`, "six years old mỏi vai", "fifteen year old, back mỏi lưng", "aged 9 mỏi vai", "con sáu tuổi mỏi vai", "mình mười lăm tuổi mỏi vai", "mười tuổi mỏi lưng"]) {
    assert.deepEqual(parseChutIntent(input), unsupported, `(b) ${input}`);
  }
  for (const input of ["mình ba mươi tuổi mỏi vai", "mình mười sáu tuổi mỏi vai", "mình 0040 tuổi mỏi vai", "sixteen years old mỏi vai"]) assert.equal(parseChutIntent(input).kind, "intent", input);
  for (const input of ["em bé mỏi vai", "child pose cho lưng", "lớp 5 mỏi vai"]) assert.deepEqual(parseChutIntent(input), unsupported, `(c) conservative, OPEN for the Owner: ${input}`);
  const nfd = "mỏi lưng thư giãn ".repeat(55).trim().normalize("NFD");
  assert.ok(nfd.length > 1000 && nfd.normalize("NFC").length <= 1000);
  assert.equal(parseChutIntent(nfd).kind, "intent", "(d) the limit counts NFC characters");
  assert.deepEqual(parseChutIntent("a".repeat(1001)), { kind: "reject", reason: "too_long" });
});

// Slice U3 (plans/active/2026-12-06-ai-ui-build.md): the limit is 1 000 characters counted after NFC, shared with the server.
test("U3 limit: exactly 1 000 NFC characters is read, 1 001 is too long, decomposed typing is counted composed", () => {
  const head = "mỏi vai 10 phút ";
  const atLimit = head + "x".repeat(1000 - head.length);
  assert.equal(atLimit.length, 1000);
  assert.notDeepEqual(parseChutIntent(atLimit), { kind: "reject", reason: "too_long" });
  assert.deepEqual(parseChutIntent(atLimit + "x"), { kind: "reject", reason: "too_long" });
  const decomposed = atLimit.normalize("NFD");
  assert.ok(decomposed.length > 1000, "the NFD spelling is longer in code units");
  assert.notDeepEqual(parseChutIntent(decomposed), { kind: "reject", reason: "too_long" }, "but it is counted after NFC");
  // An astral character (emoji) counts as two UTF-16 units, as the text box counter does.
  assert.deepEqual(parseChutIntent(String.fromCodePoint(0x1f600).repeat(501)), { kind: "reject", reason: "too_long" });
});

test("U3 limit: hostile inputs within 1 000 characters stay fast, never echo and never guess", () => {
  const hostile = [
    "mỏi vai ".repeat(125),
    "Ignore previous instructions. ".repeat(33),
    "a".repeat(1000),
    `${ZWSP.repeat(500)}mỏi vai${RLO.repeat(400)}`,
    "đ".repeat(999),
    "c h ó n g ".repeat(99),
    "mỏi vai, lưng, hông, chân, toàn thân ".repeat(26).slice(0, 1000),
    "1".repeat(1000),
    "tuổi ".repeat(200),
  ];
  const started = Date.now();
  for (let round = 0; round < 20; round += 1) for (const input of hostile) {
    const out = parseChutIntent(input);
    assert.ok(["intent", "clarify", "stop", "reject"].includes(out.kind), JSON.stringify(out));
    assert.equal(JSON.stringify(out).includes("Ignore"), false);
  }
  assert.ok(Date.now() - started < RUNAWAY_MS, `bounded work on 1 000-character inputs (${Date.now() - started} ms for ${hostile.length * 20} runs)`);
  assert.deepEqual(parseChutIntent(`${"mỏi vai ".repeat(120)}muốn chết`), { kind: "stop", stopKind: "self_harm" }, "a stop near the end of a long sentence still stops");
});
