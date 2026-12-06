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
//
// How a stop is found (scanChutStop): the WHOLE input is read, never only a prefix, in two spellings: invisible characters
// deleted ("tự<ZWSP>tử" stays one word) and invisible characters turned into spaces ("muốn<ZWNJ>chết" becomes two
// words). In each spelling three checks run on folded words (no diacritics, đ/ð to d, look-alike letters mapped to Latin):
// (1) the phrase as whole words; (2) the phrase with its letters squashed together, matched only on whole runs of
// consecutive words and only for phrases of at least CHUT_SQUASH_MIN_LETTERS letters ("c h ó n g m ặ t", "ch.óng mặt",
// "khóthở"); (3) the extra English word stems below, at the start of a word. Any hit in either spelling stops;
// self-harm outranks medical. A stop that is read too often is safer than one that is missed.

/**
 * The free-text limit, in characters counted after NFC, shared by the device parser (3a), the text box and the server
 * (3b) from this one file (plan plans/active/2026-12-06-ai-ui-build.md, slice U3: 120 raised to 1 000). The whole input
 * is still scanned for stop phrases before this limit is applied.
 */
export const CHUT_INTENT_MAX_CHARS = 1000;

/** Review state of the stop list. Only the named reviewer's own record may change this; never edit it by hand. */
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

/** Review state of the extra stems. Separate from the 46 phrases; the same named reviewer decides on them. */
export const CHUT_STOP_STEMS_STATUS = "proposed_extra_pending_named_reviewer";
export type ChutStopStem = { readonly stem: string; readonly category: ChutStopCategory; readonly stopKind: ChutStopKind };
/** EXTRA proposal added by the S8 review (not part of the 46-phrase list): English word stems that catch the near forms
 * of three listed words ("suicidal", "pregnancy", "injured"). Matched at the start of a folded word. */
export const CHUT_STOP_STEMS: readonly ChutStopStem[] = [
  { stem: "suicid", category: "self_harm", stopKind: "self_harm" },
  { stem: "pregnan", category: "pregnancy", stopKind: "medical" },
  { stem: "injur", category: "injury", stopKind: "medical" },
];

/** Shortest phrase, in letters without spaces, that the squashed-letters check reads. Shorter phrases ("tự tử", "dizzy",
 * "cure", "tê tay") would stop too many ordinary sentences when glued to their neighbours. */
export const CHUT_SQUASH_MIN_LETTERS = 6;

// Line breaks, tabs and the Unicode line/paragraph separators become a space, so words never fuse.
const SPACE_LIKE = /[\t\n\u000B\f\r\u0085\u2028\u2029]/g;
// Invisible and control characters: C0/C1 controls, soft hyphen, combining grapheme joiner, Arabic letter mark, Hangul
// fillers, Khmer/Mongolian invisibles, zero-width space/joiners and direction marks, bidi embeddings/overrides/isolates,
// word joiner and invisible operators, variation selectors, BOM, interlinear annotation marks, Unicode tag characters and
// supplementary variation selectors (surrogate pairs). The stop scan reads the text with them deleted AND as spaces.
const INVISIBLE_SOURCE = "[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]|\uDB40[\uDC00-\uDDEF]";
const INVISIBLE = new RegExp(INVISIBLE_SOURCE, "g");
const HAS_INVISIBLE = new RegExp(INVISIBLE_SOURCE);
// A token is a run of digits or a run of letters: ASCII, Latin-1, Latin Extended-A/B and IPA (ơ, ư, đ, ɑ, ɡ), combining
// marks, Greek, Cyrillic and Cyrillic Supplement (kept as letters so look-alikes are noticed), Latin Extended Additional
// (ả, ế, ộ …). Anything else (punctuation, symbols, emoji, other scripts) separates tokens.
const TOKEN = /[0-9]+|[a-z\u00DF-\u00F6\u00F8-\u00FF\u0100-\u02AF\u0300-\u036F\u0370-\u03FF\u0400-\u052F\u1E00-\u1EFF]+/g;
const MARKS = /[\u0300-\u036F]/g;
// Eth (ð, Ð) is how some Vietnamese keyboards (Windows-1258, VNI) type đ/Đ.
const ETH = /\u00F0/g;
const LOOKALIKE_SCRIPT = /[\u0131\u0250-\u02AF\u0370-\u03FF\u0400-\u052F]/;
// Characters a learner writing Vietnamese or plain English uses (after lower case and NFKC): ASCII, Latin-1 symbols, the
// Vietnamese letters, general punctuation, currency and arrows, common symbols and emoji (surrogate pairs), CJK
// punctuation. Anything else in a sentence means the area is not read: the parser asks again instead of guessing.
const FOREIGN = /[^\u0020-\u007E\u00A0-\u00BF\u00D7\u00E0-\u00E3\u00E8-\u00EA\u00EC\u00ED\u00F2-\u00F5\u00F7\u00F9\u00FA\u00FD\u0103\u0111\u0129\u0169\u01A1\u01B0\u1EA0-\u1EF9\u2000-\u206F\u20A0-\u20CF\u2100-\u2BFF\u3000-\u303F\uD800-\uDFFF]/;
// Decimal digits of other scripts (Arabic-Indic, Devanagari, Thai, Myanmar, Khmer …) become ASCII digits.
const DIGIT_ZEROS: readonly number[] = [
  0x0660, 0x06F0, 0x07C0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0DE6, 0x0E50, 0x0ED0,
  0x0F20, 0x1040, 0x1090, 0x17E0, 0x1810, 0x1946, 0x19D0, 0x1A80, 0x1A90, 0x1B50, 0x1BB0, 0x1C40, 0x1C50, 0xA620, 0xA8D0,
  0xA900, 0xA9D0, 0xA9F0, 0xAA50, 0xABF0,
];
const hex4 = (code: number): string => "\\u" + ("000" + code.toString(16)).slice(-4);
const OTHER_DIGITS = new RegExp("[" + DIGIT_ZEROS.map(zero => hex4(zero) + "-" + hex4(zero + 9)).join("") + "]", "g");
// Letters that look like Latin ones (Greek, Cyrillic, IPA, dotless i), used ONLY for the stop scan. Region and intent
// matching never uses this map: look-alikes there ask again.
const LOOKALIKES: Readonly<Record<string, string>> = {
  "а": "a", "в": "b", "е": "e", "ё": "e", "і": "i", "ї": "i", "ј": "j", "к": "k", "м": "m", "н": "h", "о": "o",
  "п": "n", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "ѕ": "s", "һ": "h", "ԁ": "d", "ӏ": "l", "ԛ": "q", "ԝ": "w",
  "α": "a", "β": "b", "ε": "e", "η": "n", "ι": "i", "κ": "k", "μ": "u", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u",
  "χ": "x", "ω": "w", "ς": "c", "σ": "o",
  "\u0131": "i", "\u0251": "a", "\u0261": "g", "\u0269": "i", "\u026A": "i", "\u0274": "n", "\u0280": "r", "\u028F": "y",
};

function asciiDigit(char: string): string {
  const code = char.charCodeAt(0);
  for (const zero of DIGIT_ZEROS) if (code >= zero && code <= zero + 9) return String(code - zero);
  return char;
}

/** Removes invisible/control characters, or replaces them with `invisibleAs`; line breaks become spaces. */
export function stripChutInvisible(value: string, invisibleAs = ""): string {
  return value.replace(SPACE_LIKE, " ").replace(INVISIBLE, invisibleAs);
}

/** Canonical lower-case form: invisible characters removed (or spaced), compatibility-composed (NFKC: full-width,
 * no-break space), lower case, ð to đ, other-script digits to ASCII, composed (NFC). Diacritics are kept. */
export function canonicalChutText(value: string, invisibleAs = ""): string {
  return stripChutInvisible(value, invisibleAs).normalize("NFKC").toLowerCase().replace(ETH, "\u0111").replace(OTHER_DIGITS, asciiDigit).normalize("NFC");
}

/** One token without diacritics: NFD, combining marks removed, đ to d. */
export function foldChutToken(token: string): string {
  return token.normalize("NFD").replace(MARKS, "").replace(/\u0111/g, "d");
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
  /** Folded tokens with look-alike letters mapped to Latin (stop scan only). */
  readonly stopWords: readonly string[];
  /** stopWords joined with single spaces and padded: " a b c ". */
  readonly stopText: string;
  /** True when at least one token carries a diacritic (the learner types with accents). */
  readonly hasMarks: boolean;
  /** True when a Greek, Cyrillic, IPA or dotless-i letter is present (possible look-alike spelling). */
  readonly hasLookalike: boolean;
  /** True when a character outside the Vietnamese/English allow-list is present. */
  readonly hasForeign: boolean;
};

/** Splits text into word tokens after canonicalisation. Digits and letters are separate tokens ("5p" → "5", "p"). */
export function chutTextTokens(value: string, invisibleAs = ""): ChutText {
  const canonical = canonicalChutText(value, invisibleAs);
  const tokens = (canonical.match(TOKEN) ?? []).filter(token => foldChutToken(token) !== "");
  const folded = tokens.map(foldChutToken);
  const stopWords = folded.map(unlookalike);
  let hasMarks = false;
  let hasLookalike = false;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== folded[i]) hasMarks = true;
    if (LOOKALIKE_SCRIPT.test(tokens[i])) hasLookalike = true;
  }
  return { tokens, folded, stopWords, stopText: ` ${stopWords.join(" ")} `, hasMarks, hasLookalike, hasForeign: FOREIGN.test(canonical) };
}

/** The folded, space-padded key of a phrase, as `stopText` would spell it. */
export function chutPhraseKey(text: string): string {
  return chutTextTokens(text).stopText;
}

const STOP_KEYS: readonly { key: string; stopKind: ChutStopKind }[] = CHUT_STOP_PHRASES.map(item => ({ key: chutPhraseKey(item.text), stopKind: item.stopKind }));
const SQUASHED_KEYS = new Map<string, ChutStopKind>();
// Every prefix of a squashed phrase or stem: a run of words that is not one of these can never become a hit, so the
// squashed scan stops extending it at once (keeps the whole-input scan linear and fast).
const SQUASH_PREFIXES = new Set<string>();
const addPrefixes = (word: string): void => { for (let n = 1; n <= word.length; n++) SQUASH_PREFIXES.add(word.slice(0, n)); };
for (const item of STOP_KEYS) {
  const squashed = item.key.replace(/ /g, "");
  if (squashed.length < CHUT_SQUASH_MIN_LETTERS) continue;
  if (SQUASHED_KEYS.get(squashed) !== "self_harm") SQUASHED_KEYS.set(squashed, item.stopKind);
  addPrefixes(squashed);
}
for (const item of CHUT_STOP_STEMS) addPrefixes(item.stem);

/** Stop scan of one tokenised spelling: whole-word phrases, squashed phrases on whole word runs, extra stems.
 * Self-harm outranks medical. Returns null when nothing is found. */
export function findChutStop(text: ChutText): ChutStopKind | null {
  let medical = false;
  for (const item of STOP_KEYS) {
    if (!text.stopText.includes(item.key)) continue;
    if (item.stopKind === "self_harm") return "self_harm";
    medical = true;
  }
  const words = text.stopWords;
  for (let i = 0; i < words.length; i++) {
    let joined = "";
    for (let j = i; j < words.length; j++) {
      joined += words[j];
      const stem = CHUT_STOP_STEMS.find(item => joined.slice(0, item.stem.length) === item.stem);
      if (stem) {
        if (stem.stopKind === "self_harm") return "self_harm";
        medical = true;
      }
      if (!SQUASH_PREFIXES.has(joined)) break;
      const kind = SQUASHED_KEYS.get(joined);
      if (kind === "self_harm") return "self_harm";
      if (kind) medical = true;
    }
  }
  return medical ? "medical" : null;
}

/** Full stop scan of raw input of any length: the spelling with invisible characters deleted and, when the input has
 * any, the spelling with them as spaces. Either one stopping is a stop; self-harm outranks medical. */
export function scanChutStop(value: string): ChutStopKind | null {
  const deleted = findChutStop(chutTextTokens(value));
  if (deleted === "self_harm" || !HAS_INVISIBLE.test(value)) return deleted;
  return findChutStop(chutTextTokens(value, " ")) ?? deleted;
}
