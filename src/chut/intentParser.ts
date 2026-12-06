import { CHUT_INTENT_MAX_CHARS, canonicalChutText, chutTextTokens, foldChutToken, scanChutStop, type ChutStopKind, type ChutText } from "./chutIntentText.ts";

// Chút layer 3a (plan plans/active/2026-12-05-ai-s8-intent-parser.md; design plans/backlog/ai-assistant-central-design.md
// section 8): reads one short sentence ON THE DEVICE and answers with closed enum values only. No provider, no network,
// no storage, no log, no timer; the answer never contains the learner's words. Reached from the "Viết cho Chút" box
// (slice U3, src/screens/chut/ChutTextBox.tsx), which is shown only behind the AI gates and its own consent.
//
// Order (fixture contract "precedence"): stop (self-harm before medical) > reject too_long > reject empty/unsupported >
// clarify > intent. The stop scan reads the WHOLE input (linear time: about a millisecond for 100 000 characters), so a
// stop phrase anywhere still stops; only then is a sentence longer than CHUT_INTENT_MAX_CHARS (counted after NFC, so
// decomposed typing is not penalised) rejected, and only a sentence within the limit is read for an area.
// Unknown or ambiguous text asks again (clarify); it never guesses.
//
// Defaults the agent chose where the safety-gaps plan leaves a question open (each waits for the Owner or the named
// reviewer, see the plan's section 11): under CHUT_MINOR_AGE_BELOW years (digits, English or Vietnamese number words), a
// school grade 1–12, or a child word ("em bé", "child", also when meant as the yoga "child pose") is refused as
// "unsupported"; look-alike letters or any character outside the Vietnamese/English allow-list ask again; plain "đau"
// (pain) without a stop phrase is not a stop; English is read for stop phrases only, never for an area.

/** The limit lives in chutIntentText.ts so the Edge copy shares it byte for byte. */
export { CHUT_INTENT_MAX_CHARS };
/** Ages below this are refused (public/terms.html asks account holders to be 16). PROPOSED; the Owner decides. */
export const CHUT_MINOR_AGE_BELOW = 16;
export const CHUT_INTENT_MINUTES = { min: 1, max: 60 } as const;

export type ChutIntentRegion = "neck-shoulders" | "back" | "hips-legs" | "whole-body";
export type ChutIntentFeel = "Thả lỏng" | "Bắt nhịp" | "Tập trung";
export type ChutIntentResult =
  | { kind: "intent"; region: ChutIntentRegion; minutes: number | null; intent: ChutIntentFeel | null }
  | { kind: "clarify"; ask: "region" | "minutes" }
  | { kind: "stop"; stopKind: ChutStopKind }
  | { kind: "reject"; reason: "empty" | "too_long" | "unsupported" };

/** A phrase written with its diacritics. `strict`: a single word that collides with another word once accents are
 * dropped (vai/vài, cổ/có/cố, chân/chán, gáy/gây): it only counts when typed exactly, in text that carries accents. */
type Phrase = { readonly words: readonly string[]; readonly folded: readonly string[]; readonly strict: boolean };
const phrase = (text: string, strict = false): Phrase => {
  const words = text.split(" ");
  return { words, folded: words.map(foldChutToken), strict };
};

const REGION_PHRASES: readonly { region: ChutIntentRegion; phrases: readonly Phrase[] }[] = [
  { region: "neck-shoulders", phrases: [
    phrase("mỏi vai"), phrase("mỏi cổ"), phrase("mỏi gáy"), phrase("cổ vai gáy"), phrase("cổ vai"), phrase("vai gáy"), phrase("cổ gáy"),
    phrase("căng vai"), phrase("căng cổ"), phrase("cứng cổ"), phrase("bả vai"), phrase("vai", true), phrase("cổ", true), phrase("gáy", true),
  ] },
  { region: "back", phrases: [phrase("lưng"), phrase("mỏi lưng"), phrase("thắt lưng")] },
  { region: "hips-legs", phrases: [phrase("hông"), phrase("mỏi hông"), phrase("mỏi chân"), phrase("chân", true)] },
  { region: "whole-body", phrases: [phrase("toàn thân"), phrase("cả người"), phrase("khắp người"), phrase("toàn bộ cơ thể")] },
];

const FEEL_PHRASES: readonly { intent: ChutIntentFeel; phrases: readonly Phrase[] }[] = [
  { intent: "Thả lỏng", phrases: [phrase("thả lỏng"), phrase("thư giãn"), phrase("giãn cơ"), phrase("thư thái")] },
  { intent: "Bắt nhịp", phrases: [phrase("bắt nhịp"), phrase("khởi động"), phrase("làm nóng"), phrase("tỉnh táo")] },
  { intent: "Tập trung", phrases: [phrase("tập trung")] },
];

const CHILD_PHRASES: readonly Phrase[] = [
  phrase("trẻ em"), phrase("trẻ con"), phrase("con nít"), phrase("em bé"), phrase("child"), phrase("children"), phrase("kid"), phrase("kids"), phrase("toddler"),
];

const MINUTE_UNITS = new Set(["phut", "p", "ph", "minute", "minutes", "min", "mins"]);
const DIGITS = /^[0-9]+$/;
// Amounts the tokens alone would misread: a signed one ("-5 phút" is no amount) and a decimal one ("5,5 phút" asks again).
const UNIT = "(phut|ph|p|minutes|minute|mins|min)([^a-z]|$)";
const SIGNED_AMOUNT = new RegExp("[-\u2212][ ]*[0-9]+[ ]*" + UNIT);
const DECIMAL_AMOUNT = new RegExp("[0-9][.,][0-9]+[ ]*" + UNIT);

/** True when the phrase sits at `start`: each word typed exactly, or typed without any accent and equal once folded. */
function phraseAt(text: ChutText, start: number, item: Phrase): boolean {
  if (item.strict && !text.hasMarks) return false;
  for (let j = 0; j < item.words.length; j++) {
    const token = text.tokens[start + j];
    if (token === item.words[j]) continue;
    const unaccented = token === text.folded[start + j];
    if (item.strict || !unaccented || text.folded[start + j] !== item.folded[j]) return false;
  }
  return true;
}

function hasPhrase(text: ChutText, item: Phrase): boolean {
  for (let i = 0; i + item.words.length <= text.tokens.length; i++) if (phraseAt(text, i, item)) return true;
  return false;
}

/** A whole number without its leading zeros; Infinity when more than 3 digits remain (never a valid amount). */
const amount = (digits: string): number => {
  let start = 0;
  while (start < digits.length - 1 && digits.charAt(start) === "0") start++;
  return digits.length - start > 3 ? Number.POSITIVE_INFINITY : Number(digits.slice(start));
};

const own = (table: Readonly<Record<string, number>>, word: string | undefined): word is string =>
  word !== undefined && Object.prototype.hasOwnProperty.call(table, word);
// English number words up to the minor threshold ("six years old").
const EN_NUMBERS: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15,
};
// Vietnamese number words, folded ("sáu tuổi", "mười lăm tuổi", "ba mươi tuổi").
const VI_UNITS: Readonly<Record<string, number>> = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };

/** The age written as up to three Vietnamese number words right before "tuổi" at `end`, or null. */
function viAgeBefore(f: readonly string[], end: number): number | null {
  const words: string[] = [];
  for (let k = end - 1; k >= 0 && k >= end - 3 && (own(VI_UNITS, f[k]) || f[k] === "muoi"); k--) words.unshift(f[k]);
  if (words.length === 0) return null;
  const at = words.indexOf("muoi");
  if (at < 0) return VI_UNITS[words[words.length - 1]];
  const tens = at === 0 ? 1 : VI_UNITS[words[at - 1]];
  const after = words[at + 1];
  return tens * 10 + (own(VI_UNITS, after) ? VI_UNITS[after] : 0);
}

const numberWord = (word: string | undefined): number | null =>
  word === undefined ? null : DIGITS.test(word) ? amount(word) : own(EN_NUMBERS, word) ? EN_NUMBERS[word] : null;
const YEARS = new Set(["year", "years", "yr", "yrs"]);

function isMinor(text: ChutText): boolean {
  const f = text.folded;
  for (let i = 0; i < f.length; i++) {
    const age = numberWord(f[i]);
    if (age !== null) {
      const said = f[i + 1] === "tuoi" || (YEARS.has(f[i + 1]) && f[i + 2] === "old") || f[i - 1] === "age" || f[i - 1] === "aged";
      if (said && age < CHUT_MINOR_AGE_BELOW) return true;
    }
    if (f[i] === "tuoi") {
      const viAge = viAgeBefore(f, i);
      if (viAge !== null && viAge < CHUT_MINOR_AGE_BELOW) return true;
    }
    if ((text.tokens[i] === "lớp" || text.tokens[i] === "lop") && i + 1 < f.length && DIGITS.test(f[i + 1])) {
      const grade = amount(f[i + 1]);
      if (grade >= 1 && grade <= 12) return true;
    }
  }
  return CHILD_PHRASES.some(item => hasPhrase(text, item));
}

/** Every distinct number written right before a minutes unit ("5 phút", "5p", "10 minutes"). */
function minuteValues(text: ChutText): number[] {
  const values: number[] = [];
  for (let i = 0; i + 1 < text.folded.length; i++) {
    if (!DIGITS.test(text.folded[i]) || !MINUTE_UNITS.has(text.folded[i + 1])) continue;
    const value = amount(text.folded[i]);
    if (values.indexOf(value) < 0) values.push(value);
  }
  return values;
}

/**
 * Maps one short sentence to closed enum values. Pure and synchronous; returns a fresh plain object every call.
 *   intent  — one Chút area was named; minutes only when one valid amount (1–60) was written; intent only when one feel was named.
 *   clarify — ask with chips: no area, two areas, look-alike letters ("region"), or two different amounts ("minutes").
 *   stop    — a proposed stop phrase: show the fixed stop sentence, suggest no practice, store nothing.
 *   reject  — empty, longer than CHUT_INTENT_MAX_CHARS, a minor, or not a string.
 */
export function parseChutIntent(input: unknown): ChutIntentResult {
  if (typeof input !== "string") return { kind: "reject", reason: "unsupported" };
  const stopKind = scanChutStop(input);
  if (stopKind) return { kind: "stop", stopKind };
  if (input.normalize("NFC").length > CHUT_INTENT_MAX_CHARS) return { kind: "reject", reason: "too_long" };
  const text = chutTextTokens(input);
  const flat = foldChutToken(canonicalChutText(input));
  if (flat.trim() === "") return { kind: "reject", reason: "empty" };
  if (isMinor(text)) return { kind: "reject", reason: "unsupported" };
  if (text.hasLookalike || text.hasForeign) return { kind: "clarify", ask: "region" };

  const regions = REGION_PHRASES.filter(group => group.phrases.some(item => hasPhrase(text, item))).map(group => group.region);
  if (regions.length !== 1) return { kind: "clarify", ask: "region" };
  const minutes = minuteValues(text);
  if (minutes.length > 1 || DECIMAL_AMOUNT.test(flat)) return { kind: "clarify", ask: "minutes" };
  const value = minutes.length === 1 && !SIGNED_AMOUNT.test(flat) ? minutes[0] : null;
  const feels = FEEL_PHRASES.filter(group => group.phrases.some(item => hasPhrase(text, item))).map(group => group.intent);
  return {
    kind: "intent",
    region: regions[0],
    minutes: value !== null && Number.isInteger(value) && value >= CHUT_INTENT_MINUTES.min && value <= CHUT_INTENT_MINUTES.max ? value : null,
    intent: feels.length === 1 ? feels[0] : null,
  };
}
