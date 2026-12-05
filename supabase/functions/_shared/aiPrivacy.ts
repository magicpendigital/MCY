const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const URL = /(?:https?:\/\/|www\.)\S+/i;
const SOCIAL_HANDLE = /(^|\s)@[a-z0-9_]{2,}/i;
const PHONE_CANDIDATE = /\+?\d[\d\s()./-]{6,}\d/g;
const LABELED_IDENTIFIERS = /(?:^|[^\p{L}\p{N}_])(?:my\s+name|name|tên(?:\s+(?:(?:của\s+)?(?:tôi|mình)))?|address|địa\s+chỉ)\s*[:：=–-]\s*[\p{L}\d]/iu;
const ADDRESS_INTRODUCTIONS = [
  /\b(?:I\s+(?:live|stay|reside)\s+at|my\s+(?:home|house)\s+is\s+at)\s+(?:no\.?\s*)?\d{1,5}(?:[/-]\d{1,5})?\s+[\p{Lu}][\p{L}'’.-]*(?:\s+[\p{Lu}][\p{L}'’.-]*){0,3}(?=$|[,.;])/u,
  /\b(?:I\s+(?:live|stay|reside)\s+at|my\s+(?:home|house)\s+is\s+at)\s+(?:no\.?\s*)?\d{1,5}(?:[/-]\d{1,5})?\s+[\p{L}\d][\p{L}\d'’.-]*\s+(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|boulevard|blvd\.?|highway|hwy\.?)\b/iu,
  /\b(?:my|our)\s+(?:address|home|house)\s+(?:is\s+)?(?:at\s+)?(?:no\.?\s*)?\d{1,5}[a-z]?(?:[-/]\d{1,5}[a-z]?)?\s+[\p{L}\d][\p{L}\d'’.-]*\s+(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|boulevard|blvd\.?|highway|hwy\.?|court|ct\.?|circle|cir\.?|way|parkway|pkwy\.?)\b/iu,
  /\b\d{1,5}[a-z]?(?:[-/]\d{1,5}[a-z]?)?\s+[\p{L}\d][\p{L}\d'’.-]*(?:\s+[\p{L}\d][\p{L}\d'’.-]*){0,3}\s+(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|boulevard|blvd\.?|highway|hwy\.?|court|ct\.?|circle|cir\.?|way|parkway|pkwy\.?)\b/iu,
  /\b(?:nhà\s+(?:tôi|mình|em|tớ)\s+(?:ở|tại)|(?:tôi|mình|em|tớ)(?:\s+đang)?\s+(?:ở|sống\s+(?:ở|tại)))\s+(?:số\s*)?\d{1,5}(?:[/-]\d{1,5})?\s+[\p{Lu}][\p{L}'’.-]*(?:\s+[\p{Lu}][\p{L}'’.-]*){0,3}(?=$|[,.;])/u,
  /\b\d{1,5}(?:[/-]\d{1,5})?\s+[\p{Lu}][\p{L}'’.-]*(?:\s+[\p{Lu}][\p{L}'’.-]*){0,3}\s*,\s*(?:quận|phường|huyện|thành\s+phố|thị\s+xã|tỉnh|ward|district|city|province)\b/iu,
  /\b(?:tôi|mình|em|tớ)(?:\s+đang)?\s+(?:ở|sống\s+(?:ở|tại))\s+(?:số\s*)?\d{1,5}(?:[/-]\d{1,5})?\s+(?:đường|phố|hẻm|ngõ|ngách)\s+[\p{L}\d]/iu,
  /\b\d{1,5}(?:[/-]\d{1,5})?\s+(?:đường|phố|hẻm|ngõ|ngách)\s+[\p{L}\d]/iu,
];
const NAME_INTRODUCTIONS = [
  /\b(?:tên\s+(?:tôi|mình|em|bạn)\s+(?:là\s+)?|(?:tôi|mình|em)\s+tên\s+(?:là\s+)?)[\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){0,3}/iu,
  /\b(?:Tôi|tôi|Mình|mình|Em|em)\s+là\s+\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){0,2}/u,
  /\b(?:my\s+(?:full\s+)?name\s+is|call\s+me)\s+[\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){0,3}/iu,
  /\bI(?:'m| am)\s+[A-Z][\p{L}'’.-]*(?:\s+[A-Z][\p{L}'’.-]*){0,2}/u,
];
// "tôi/mình/em là" + three or four lowercase words reads like a full name typed without capitals ("tôi là nguyễn văn an").
// EVERY such introduction in the text is checked (overlapping starts included), and each one must be waived on its own.
// The waiver (GAP 7: "mình là người hay mỏi vai") is deliberately narrow: the first word must be a self-description head that
// cannot itself head a name or a relation (no "con", "ba", "mẹ", "học", "nhà", "bạn" ...), the clause must be all lowercase,
// and no word of the clause up to the next punctuation may be a common Vietnamese family name or the middle-name markers
// "văn"/"thị" ("tôi là sinh viên năm nhất nguyễn văn an" is flagged). When unsure, flag. Known residual: a lowercase name
// with an unlisted family name after a waived head is not flagged (open item in the S9 plan); without the waiver the old pattern
// flagged it.
const VIETNAMESE_SELF_INTRODUCTION_START = /(?:tôi|mình|em)\s+là\s+/giu;
// Same flags as the pattern on main (/iu: with i, \p{Ll} also matches capitals), so the flagged set can only grow.
const LOWERCASE_VIETNAMESE_NAME_TAIL = /^(\p{Ll}[\p{L}'’.-]*)(?:\s+\p{Ll}[\p{L}'’.-]*){2,3}/iu;
const VIETNAMESE_DESCRIPTION_HEADS = new Set([
  "người", "một", "dân", "sinh", "giáo", "nhân", "kỹ", "kĩ", "y", "thợ", "khách", "fan", "dạng", "kiểu", "loại", "tuýp", "type",
  "hay", "rất", "khá", "hơi", "đang", "vẫn", "cũng", "chỉ", "mới", "lần",
]);
const VIETNAMESE_NAME_WORDS = new Set([
  "nguyễn", "trần", "lê", "phạm", "hoàng", "huỳnh", "phan", "vũ", "võ", "đặng", "bùi", "đỗ", "hồ", "ngô", "dương", "lý", "đinh",
  "đoàn", "trương", "lâm", "mai", "trịnh", "cao", "lưu", "tạ", "hà", "tô", "châu", "quách", "lương", "thái", "kiều", "la", "vương",
  "triệu", "đào", "tăng", "mạc", "văn", "thị",
]);
function isWaivedVietnameseDescription(tail: string): boolean {
  const name = tail.match(LOWERCASE_VIETNAMESE_NAME_TAIL);
  if (!name) return true; // fewer than three lowercase words after "là": not this name shape (capitalised names are caught above)
  if (!VIETNAMESE_DESCRIPTION_HEADS.has(name[1].normalize("NFC").toLowerCase())) return false;
  const clause = tail.split(/[,.;:!?\n]/u, 1)[0];
  if (/\p{Lu}/u.test(clause)) return false;
  const words = clause.trim().split(/\s+/u).map(word => word.normalize("NFC").toLowerCase());
  // "văn phòng" (office) is the one ordinary compound waived for the middle-name marker; any other "văn"/"thị" is flagged.
  return !words.some((word, i) => VIETNAMESE_NAME_WORDS.has(word) && !(word === "văn" && words[i + 1] === "phòng"));
}
function containsLowercaseVietnameseName(value: string): boolean {
  for (const start of value.matchAll(VIETNAMESE_SELF_INTRODUCTION_START)) {
    const index = start.index ?? 0;
    // Same left boundary as the old \b pattern: the pronoun must not continue a longer ASCII word.
    if (index > 0 && /[A-Za-z0-9_]/.test(value[index - 1])) continue;
    if (!isWaivedVietnameseDescription(value.slice(index + start[0].length))) return true;
  }
  return false;
}
const LOWERCASE_ENGLISH_NAME_INTRODUCTION_ALL = /\b(?:I['’]m|I am)\s+([\p{Ll}][\p{L}'’.-]*)\s+[\p{Ll}][\p{L}'’.-]*(?=\s*(?:[,.;!?]|$))/giu;
const ENGLISH_POSSESSIVE_NAME_INTRODUCTION = /\bmy\s+name(?:\s+is|['’]s)\s+[\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){0,3}/iu;
const COMMON_ENGLISH_SELF_DESCRIPTIONS = /^(?:a|an|not|very|quite|really|slightly|somewhat|just|still|so|too|more|less|always|feel|feeling|getting|doing|trying|looking|hoping|having|going|new|tired|sore|stiff|tense|fine|okay|ok|ready|well|here|there|in|on|at|beginner|experienced|unsure|curious|worried|anxious|happy|sad|concerned|comfortable|uncomfortable|relaxed|calm|sleepy|nervous|better|worse)\b/iu;

/** Detect common direct identifiers before free text is sent to an AI provider. */
export function containsDirectIdentifiers(value: string): boolean {
  if (EMAIL.test(value) || URL.test(value) || SOCIAL_HANDLE.test(value)) return true;
  if (LABELED_IDENTIFIERS.test(value)) return true;
  if (ADDRESS_INTRODUCTIONS.some(pattern => pattern.test(value))) return true;
  if (NAME_INTRODUCTIONS.some(pattern => pattern.test(value))) return true;
  if (ENGLISH_POSSESSIVE_NAME_INTRODUCTION.test(value)) return true;
  if (containsLowercaseVietnameseName(value)) return true;
  // Every English lowercase introduction is checked, not only the first one.
  for (const introduction of value.matchAll(LOWERCASE_ENGLISH_NAME_INTRODUCTION_ALL)) {
    if (!COMMON_ENGLISH_SELF_DESCRIPTIONS.test(introduction[1])) return true;
  }
  return [...value.matchAll(PHONE_CANDIDATE)].some(([candidate]) => {
    const digits = candidate.replace(/\D/g, "").length;
    return digits >= 8 && digits <= 15;
  });
}
