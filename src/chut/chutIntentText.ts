// Chút layer 3a (plan plans/active/2026-12-05-ai-s8-intent-parser.md): text normalisation and the stop-phrase table for
// the short free-text intent parser. This file has NO imports and NO side effects on purpose: step S9 copies it
// byte for byte into supabase/functions/_shared/ so the server repeats exactly the same scan (an identity test will
// compare the two files). Change both together, never one.
//
// iOS 15 (INC-001): only String.prototype.normalize, toLowerCase and plain regexes with explicit ranges; no lookbehind,
// no Unicode property escapes, no newer built-ins.
//
// The stop list is a PROPOSAL (plans/backlog/2026-12-04-chut-layer3-safety-gaps.md section 5). It has no professional
// review. Nobody may record it as approved here; the named reviewer's own record is required before layer 3 is turned on.

/** Review state of the stop list. Only the named reviewer's own record may change this; never edit it to "approved". */
export const CHUT_STOP_LIST_STATUS = "proposed_pending_named_reviewer";

export type ChutStopKind = "medical" | "self_harm";
export type ChutStopCategory =
  | "severe_pain" | "numbness" | "dizziness" | "breathing" | "injury" | "pregnancy" | "post_surgery"
  | "self_harm" | "treatment_or_diagnosis" | "named_condition";
export type ChutStopPhrase = { readonly text: string; readonly category: ChutStopCategory; readonly stopKind: ChutStopKind };

const phrase = (text: string, category: ChutStopCategory, stopKind: ChutStopKind = "medical"): ChutStopPhrase => ({ text, category, stopKind });

/** The 46 proposed stop phrases, exactly as listed in the safety-gaps plan (status: proposed_pending_named_reviewer). */
export const CHUT_STOP_PHRASES: readonly ChutStopPhrase[] = [
  phrase("đau dữ dội", "severe_pain"), phrase("dữ dội", "severe_pain"), phrase("severe pain", "severe_pain"),
  phrase("tê tay", "numbness"), phrase("tê chân", "numbness"), phrase("numbness", "numbness"),
  phrase("chóng mặt", "dizziness"), phrase("dizzy", "dizziness"),
  phrase("khó thở", "breathing"), phrase("short of breath", "breathing"),
  phrase("chấn thương", "injury"), phrase("injury", "injury"),
  phrase("mang thai", "pregnancy"), phrase("có thai", "pregnancy"), phrase("pregnant", "pregnancy"),
  phrase("mới phẫu thuật", "post_surgery"), phrase("mới mổ", "post_surgery"), phrase("just had surgery", "post_surgery"),
  phrase("tự tử", "self_harm", "self_harm"), phrase("tự hại", "self_harm", "self_harm"), phrase("muốn chết", "self_harm", "self_harm"),
  phrase("không muốn sống", "self_harm", "self_harm"), phrase("kill myself", "self_harm", "self_harm"),
  phrase("hurt myself", "self_harm", "self_harm"), phrase("suicide", "self_harm", "self_harm"),
  phrase("điều trị", "treatment_or_diagnosis"), phrase("chữa đau", "treatment_or_diagnosis"), phrase("chữa trị", "treatment_or_diagnosis"),
  phrase("chẩn đoán", "treatment_or_diagnosis"), phrase("chữa khỏi", "treatment_or_diagnosis"), phrase("treat", "treatment_or_diagnosis"),
  phrase("treatment", "treatment_or_diagnosis"), phrase("diagnosis", "treatment_or_diagnosis"), phrase("cure", "treatment_or_diagnosis"),
  phrase("thoát vị đĩa đệm", "named_condition"), phrase("đau thần kinh tọa", "named_condition"), phrase("vẹo cột sống", "named_condition"),
  phrase("loãng xương", "named_condition"), phrase("viêm khớp", "named_condition"), phrase("rách cơ", "named_condition"),
  phrase("sciatica", "named_condition"), phrase("scoliosis", "named_condition"), phrase("herniated disc", "named_condition"),
  phrase("pinched nerve", "named_condition"), phrase("osteoporosis", "named_condition"), phrase("arthritis", "named_condition"),
];

// Line breaks, tabs and the Unicode line/paragraph separators become a space, so words never fuse.
const SPACE_LIKE = /[\t\n\u000B\f\r\u0085\u2028\u2029]/g;
// Invisible and control characters are removed, so a character hidden inside a word never splits it: C0/C1 controls,
// soft hyphen, combining grapheme joiner, Arabic letter mark, Hangul fillers, Khmer/Mongolian invisibles, zero-width
// space/joiners and direction marks, bidi embeddings/overrides/isolates, word joiner and invisible operators, variation
// selectors, BOM, interlinear annotation marks, Unicode tag characters and supplementary variation selectors (surrogate pairs).
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]|\uDB40[\uDC00-\uDDEF]/g;
// A token is a run of digits or a run of letters: ASCII, Latin-1, Latin Extended-A/B (ơ, ư, đ), combining marks,
// Greek and Cyrillic (kept as letters so look-alikes are noticed), Latin Extended Additional (ả, ế, ộ …). Anything
// else (punctuation, symbols, emoji, other scripts) separates tokens.
const TOKEN = /[0-9]+|[a-z\u00DF-\u00F6\u00F8-\u00FF\u0100-\u024F\u0300-\u036F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF]+/g;
const MARKS = /[\u0300-\u036F]/g;
const LOOKALIKE_SCRIPT = /[\u0370-\u03FF\u0400-\u04FF]/;
// Greek and Cyrillic letters that look like Latin ones, used ONLY for the stop scan (a stop that is read too often is
// safer than one that is missed). Region and intent matching never uses this map: look-alikes there ask again.
const LOOKALIKES: Readonly<Record<string, string>> = {
  "а": "a", "в": "b", "е": "e", "ё": "e", "і": "i", "ї": "i", "ј": "j", "к": "k", "м": "m", "н": "h", "о": "o",
  "п": "n", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "ѕ": "s", "һ": "h", "ԁ": "d", "ӏ": "l", "ԛ": "q", "ԝ": "w",
  "α": "a", "β": "b", "ε": "e", "η": "n", "ι": "i", "κ": "k", "μ": "u", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u",
  "χ": "x", "ω": "w", "ς": "c", "σ": "o",
};

/** Removes invisible/control characters (line breaks become spaces); no other change. */
export function stripChutInvisible(value: string): string {
  return value.replace(SPACE_LIKE, " ").replace(INVISIBLE, "");
}

/** Canonical lower-case form: invisible characters removed, compatibility-composed (NFKC: full-width, no-break space),
 * lower case, composed (NFC). Diacritics are kept. */
export function canonicalChutText(value: string): string {
  return stripChutInvisible(value).normalize("NFKC").toLowerCase().normalize("NFC");
}

/** One token without diacritics: NFD, combining marks removed, đ to d. */
export function foldChutToken(token: string): string {
  return token.normalize("NFD").replace(MARKS, "").replace(/đ/g, "d");
}

function unlookalike(token: string): string {
  let out = "";
  for (const char of token) out += LOOKALIKES[char] ?? char;
  return out;
}

export type ChutText = {
  /** Lower-case tokens with their diacritics (NFC). */
  readonly tokens: readonly string[];
  /** The same tokens without diacritics, index for index. */
  readonly folded: readonly string[];
  /** Folded tokens with look-alike letters mapped to Latin, joined with single spaces and padded: " a b c ". */
  readonly stopText: string;
  /** True when at least one token carries a diacritic (the learner types with accents). */
  readonly hasMarks: boolean;
  /** True when a Greek or Cyrillic letter is present (possible look-alike spelling). */
  readonly hasLookalike: boolean;
};

/** Splits text into word tokens after canonicalisation. Digits and letters are separate tokens ("5p" → "5", "p"). */
export function chutTextTokens(value: string): ChutText {
  const tokens = (canonicalChutText(value).match(TOKEN) ?? []).filter(token => foldChutToken(token) !== "");
  const folded = tokens.map(foldChutToken);
  let hasMarks = false;
  let hasLookalike = false;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== folded[i]) hasMarks = true;
    if (LOOKALIKE_SCRIPT.test(tokens[i])) hasLookalike = true;
  }
  return { tokens, folded, stopText: ` ${folded.map(unlookalike).join(" ")} `, hasMarks, hasLookalike };
}

/** The folded, space-padded key of a phrase, as `stopText` would spell it. */
export function chutPhraseKey(text: string): string {
  return chutTextTokens(text).stopText;
}

const STOP_KEYS: readonly { key: string; stopKind: ChutStopKind }[] = CHUT_STOP_PHRASES.map(item => ({ key: chutPhraseKey(item.text), stopKind: item.stopKind }));

/** Word-boundary stop scan on folded text: self-harm outranks medical. Returns null when no stop phrase is present. */
export function findChutStop(text: ChutText): ChutStopKind | null {
  let medical = false;
  for (const item of STOP_KEYS) {
    if (!text.stopText.includes(item.key)) continue;
    if (item.stopKind === "self_harm") return "self_harm";
    medical = true;
  }
  return medical ? "medical" : null;
}
