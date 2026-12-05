import { canonicalChutText, chutTextTokens, findChutStop, foldChutToken, type ChutStopKind, type ChutText } from "./chutIntentText.ts";

// Chút layer 3a (plan plans/active/2026-12-05-ai-s8-intent-parser.md; design plans/backlog/ai-assistant-central-design.md
// section 8): reads one short sentence ON THE DEVICE and answers with closed enum values only. No provider, no network,
// no storage, no log, no timer; the answer never contains the learner's words. Not reachable from any screen yet: the
// text box ships with S9, behind its own consent and the design gate.
//
// Order (fixture contract "precedence"): stop (self-harm before medical) > reject too_long > reject empty/unsupported >
// clarify > intent. An over-long input is never processed whole: only its first CHUT_STOP_SCAN_MAX_CHARS characters are
// scanned for stop phrases, then it is rejected. Unknown or ambiguous text asks again (clarify); it never guesses.
//
// Defaults the agent chose where the safety-gaps plan leaves a question open (each waits for the Owner or the named
// reviewer, see the plan's section 11): under CHUT_MINOR_AGE_BELOW years, or a school grade 1–12, is refused as
// "unsupported"; Greek/Cyrillic look-alike letters ask again; plain "đau" (pain) without a stop phrase is not a stop;
// English is read for stop phrases only, never for an area.

export const CHUT_INTENT_MAX_CHARS = 120;
/** Longest prefix of an over-long input that is still scanned for stop phrases before it is rejected. */
export const CHUT_STOP_SCAN_MAX_CHARS = 1000;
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

/** A number of 1–3 digits, or Infinity for longer runs (never a valid amount). */
const amount = (digits: string): number => digits.length > 3 ? Number.POSITIVE_INFINITY : Number(digits);

function isMinor(text: ChutText): boolean {
  const f = text.folded;
  for (let i = 0; i < f.length; i++) {
    if (DIGITS.test(f[i])) {
      const age = amount(f[i]);
      const next = f[i + 1];
      const said = next === "tuoi" || ((next === "year" || next === "years" || next === "yr" || next === "yrs") && f[i + 2] === "old");
      if (said && age < CHUT_MINOR_AGE_BELOW) return true;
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
  const overLong = input.length > CHUT_INTENT_MAX_CHARS;
  const text = chutTextTokens(overLong ? input.slice(0, CHUT_STOP_SCAN_MAX_CHARS) : input);
  const stopKind = findChutStop(text);
  if (stopKind) return { kind: "stop", stopKind };
  if (overLong) return { kind: "reject", reason: "too_long" };
  if (text.tokens.length === 0 && input.replace(/\s+/g, "").length === 0) return { kind: "reject", reason: "empty" };
  if (isMinor(text)) return { kind: "reject", reason: "unsupported" };
  if (text.hasLookalike) return { kind: "clarify", ask: "region" };

  const regions = REGION_PHRASES.filter(group => group.phrases.some(item => hasPhrase(text, item))).map(group => group.region);
  if (regions.length !== 1) return { kind: "clarify", ask: "region" };
  const flat = foldChutToken(canonicalChutText(input));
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
