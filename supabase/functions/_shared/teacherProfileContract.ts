// Wave B, slice B1 (Owner 29/11): the teacher's public profile. One contract for the Edge handler, the staff pages and the tests;
// the database validator private.mcy_teacher_profile_valid (migration *_teacher_profiles.sql) enforces the same rules again.

export type TeacherProfile = {
  displayName: string;
  tagline: string;
  story: string;
  style: string;
  suitedFor: string;
  cautions: string;
  yearsTeaching: number | null;
  languages: string[];
  expertise: string[];
  introVideoId: string | null;
  socialLinks: string[];
};

// Owner 29/11 (decision 2): the first list of expertise chips. A chip list, not free text, keeps treatment claims out.
export const expertiseOptions = [
  { id: "hatha", label: "Hatha" },
  { id: "gentle", label: "Yoga nhẹ" },
  { id: "yin", label: "Yin" },
  { id: "desk", label: "Cho người ngồi văn phòng" },
  { id: "breath", label: "Thở" },
  { id: "short_meditation", label: "Thiền ngắn" },
] as const;
export const languageOptions = [
  { id: "vi", label: "Tiếng Việt" },
  { id: "en", label: "Tiếng Anh" },
] as const;

export const textLimits = { displayName: 80, tagline: 120, story: 1200, style: 500, suitedFor: 500, cautions: 500 } as const;
export type TextField = keyof typeof textLimits;
export const textFields = Object.keys(textLimits) as TextField[];
export const profileKeys = [...textFields, "yearsTeaching", "languages", "expertise", "introVideoId", "socialLinks"] as const;
export const maxSocialLinks = 3;
export const maxSocialLinkLength = 200;

// Words that often make a medical or outcome promise. The Owner is reminded, nothing is blocked automatically.
export const reminderWords = ["chữa", "trị", "khỏi bệnh", "cam kết", "bảo đảm", "đảm bảo", "chẩn đoán", "thần kỳ"] as const;

export function emptyProfile(): TeacherProfile {
  return { displayName: "", tagline: "", story: "", style: "", suitedFor: "", cautions: "", yearsTeaching: null, languages: ["vi"], expertise: [], introVideoId: null, socialLinks: [] };
}

const control = /[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const expertiseIds = new Set<string>(expertiseOptions.map(o => o.id));
const languageIds = new Set<string>(languageOptions.map(o => o.id));
const socialLink = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/;
const videoId = /^[A-Za-z0-9_-]{11}$/;

export function textProblem(field: TextField, value: unknown, submit: boolean): string | null {
  if (typeof value !== "string") return "invalid";
  if (value.length > textLimits[field]) return "too_long";
  if (value !== value.trim()) return "invalid";
  if (/[<>]/.test(value) || control.test(value)) return "markup";
  if ((field === "displayName" || field === "tagline") && value.includes("\n")) return "invalid";
  if (submit && (field === "displayName" || field === "tagline") && value.length < 1) return "required";
  return null;
}

export function validSocialLink(value: unknown): value is string {
  return typeof value === "string" && value.length <= maxSocialLinkLength && socialLink.test(value);
}

const uniqueStrings = (value: unknown, allowed: Set<string>, max: number): value is string[] =>
  Array.isArray(value) && value.length <= max && value.every(v => typeof v === "string" && allowed.has(v)) && new Set(value).size === value.length;

export function validProfile(value: unknown, submit = false): value is TeacherProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  const keys = Object.keys(p);
  if (keys.length !== profileKeys.length || keys.some(k => !(profileKeys as readonly string[]).includes(k))) return false;
  if (textFields.some(f => textProblem(f, p[f], submit) !== null)) return false;
  if (!(p.yearsTeaching === null || (Number.isInteger(p.yearsTeaching) && (p.yearsTeaching as number) >= 0 && (p.yearsTeaching as number) <= 60))) return false;
  if (!uniqueStrings(p.languages, languageIds, 2) || (submit && (p.languages as string[]).length < 1)) return false;
  if (!uniqueStrings(p.expertise, expertiseIds, expertiseOptions.length)) return false;
  if (!(p.introVideoId === null || (typeof p.introVideoId === "string" && videoId.test(p.introVideoId)))) return false;
  if (!Array.isArray(p.socialLinks) || p.socialLinks.length > maxSocialLinks || !p.socialLinks.every(validSocialLink)) return false;
  return JSON.stringify(p).length <= 10000;
}

// Trims text, keeps the newline of the longer fields only, and puts every key in the contract order (so the hash is stable).
export function normalizeProfile(p: TeacherProfile): TeacherProfile {
  const line = (s: string) => s.replace(/\s+/g, " ").trim();
  const block = (s: string) => s.replace(/\r\n?/g, "\n").split("\n").map(l => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return {
    displayName: line(p.displayName), tagline: line(p.tagline), story: block(p.story), style: block(p.style), suitedFor: block(p.suitedFor), cautions: block(p.cautions),
    yearsTeaching: p.yearsTeaching, languages: languageOptions.map(o => o.id as string).filter(id => p.languages.includes(id)),
    expertise: expertiseOptions.map(o => o.id as string).filter(id => p.expertise.includes(id)), introVideoId: p.introVideoId,
    socialLinks: p.socialLinks.map(l => l.trim()).filter(Boolean),
  };
}

const fold = (s: string) => s.normalize("NFC").toLocaleLowerCase("vi");
// Returns the reminder words found in the public text (whole words only, so "trình" does not match "trị").
export function flaggedWords(p: Pick<TeacherProfile, TextField>): string[] {
  const text = fold(textFields.map(f => p[f]).join("\n"));
  return reminderWords.filter(word => new RegExp(`(^|[^\\p{L}])${fold(word)}($|[^\\p{L}])`, "u").test(text));
}

export const expertiseLabel = (id: string) => expertiseOptions.find(o => o.id === id)?.label ?? id;
export const languageLabel = (id: string) => languageOptions.find(o => o.id === id)?.label ?? id;
