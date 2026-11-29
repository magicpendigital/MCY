// X1 share cards: the approved line bank (strategy doc section 9a, Owner 29/11)
// and the pure rules that pick a card line and a caption for the moment.
// Type-only imports so the Node unit test can load this file directly.

export type ShareLineGroup = "first" | "back" | "week" | "morning" | "evening" | "midday" | "weekly";

export type ShareLineValues = {
  /** Minutes as the app shows them, e.g. "2" or "2,5". */
  minutes: string;
  /** Topic label in lower case ("cổ và vai"), or null when the topic is hidden or unknown. */
  topic: string | null;
  /** Practice count this week (S1 week group, S2). */
  count: number;
};

export type ShareLine = { id: string; card: string; caption: string };

type Variant = (v: ShareLineValues) => string;
type BankEntry = { card: Variant[]; caption: Variant[] };

/** Max characters of the line on the card (fits the 4:5 post format). */
export const SHARE_CARD_LINE_MAX = 60;

const fixed = (text: string): Variant => () => text;

const BANK: Record<ShareLineGroup, BankEntry> = {
  evening: {
    card: [
      fixed("Khép lại ngày bằng một chút."),
      fixed("Một khoảng lặng nhỏ giữa ngày dài."),
      (v) => (v.topic ? `${v.minutes} phút cho ${v.topic}, sau một ngày dài.` : `${v.minutes} phút cho mình, sau một ngày dài.`),
    ],
    caption: [
      (v) => (v.topic ? `Sau một ngày dài, mình chọn vài phút cho ${v.topic}.` : "Sau một ngày dài, mình chọn vài phút cho chính mình."),
      fixed("Tối nay chậm lại một chút. #motchutyoga"),
    ],
  },
  morning: {
    card: [fixed("Một chút cho mình, trước khi ngày bắt đầu."), fixed("Sáng nay, chậm lại một chút.")],
    caption: [
      (v) => (v.topic ? `Bắt đầu ngày bằng vài phút cho ${v.topic}.` : "Bắt đầu ngày bằng vài phút cho chính mình."),
      fixed("Sáng nay mình dành một chút cho mình trước đã. #motchutyoga"),
    ],
  },
  first: {
    card: [fixed("Buổi đầu tiên. Một chút thôi."), fixed("Bắt đầu từ một chút.")],
    caption: [
      (v) => `Lần đầu thử tập ${v.minutes} phút cùng Một chút yoga.`,
      fixed("Vạn chút an yên, bắt đầu từ một chút hôm nay."),
    ],
  },
  back: {
    card: [fixed("Quay lại, một chút."), fixed("Hôm nay, lại một chút.")],
    caption: [
      fixed("Mấy hôm bận, hôm nay quay lại với một chút. #motchutyoga"),
      fixed("Không cần nhiều, một chút là đủ để bắt đầu lại."),
    ],
  },
  week: {
    card: [(v) => `Lần thứ ${v.count} trong tuần.`, (v) => `Tuần này, ${v.count} lần một chút.`],
    caption: [
      (v) => `Tuần này mình quay lại ${v.count} lần. Nhẹ thôi, nhưng đều.`,
      (v) => `Một chút mỗi ngày, tuần này được ${v.count} lần. #motchutyoga`,
    ],
  },
  midday: {
    card: [fixed("Một chút cho mình hôm nay.")],
    caption: [fixed("Một chút cho mình hôm nay. #motchutyoga")],
  },
  // S2 · Nhịp tuần: one card line ("k lần một chút."), two captions.
  weekly: {
    card: [(v) => `${v.count} lần một chút.`],
    caption: [
      (v) => `Tuần này mình quay lại ${v.count} lần. Nhẹ thôi, nhưng đều.`,
      (v) => `Một chút mỗi ngày, tuần này được ${v.count} lần. #motchutyoga`,
    ],
  },
};

/** Number of card lines in a group ("Đổi câu khác" only makes sense when > 1). */
export function shareLineCount(group: ShareLineGroup): number {
  return BANK[group].card.length;
}

/** Ids of every line in a group, "<group>.<n>". */
export function shareLineIds(group: ShareLineGroup): string[] {
  return BANK[group].card.map((_, index) => `${group}.${index + 1}`);
}

/**
 * The card line and caption for one id. The card line falls back to the
 * no-topic version when the topic version would exceed SHARE_CARD_LINE_MAX.
 */
export function shareLine(id: string, values: ShareLineValues): ShareLine | null {
  const [group, n] = id.split(".");
  const entry = (BANK as Record<string, BankEntry | undefined>)[group];
  const index = Number(n) - 1;
  if (!entry || !Number.isInteger(index) || index < 0 || index >= entry.card.length) return null;
  let card = entry.card[index](values);
  if (card.length > SHARE_CARD_LINE_MAX && values.topic) card = entry.card[index]({ ...values, topic: null });
  if (card.length > SHARE_CARD_LINE_MAX) card = card.slice(0, SHARE_CARD_LINE_MAX);
  const caption = entry.caption[index % entry.caption.length](values);
  return { id, card, caption };
}

/** Pick a line at random within the group, never the previous share's line when another exists. */
export function pickShareLine(
  group: ShareLineGroup,
  values: ShareLineValues,
  previousId: string | null,
  rand: () => number = Math.random,
): ShareLine {
  const ids = shareLineIds(group);
  const choices = ids.length > 1 ? ids.filter((id) => id !== previousId) : ids;
  const index = Math.min(choices.length - 1, Math.floor(rand() * choices.length));
  return shareLine(choices[index], values) as ShareLine;
}

/** The next line in the group after the current one ("Đổi câu khác"). */
export function nextShareLine(group: ShareLineGroup, values: ShareLineValues, currentId: string): ShareLine {
  const ids = shareLineIds(group);
  const at = ids.indexOf(currentId);
  return shareLine(ids[(at + 1) % ids.length], values) as ShareLine;
}

// ---- Choosing the group for S1 ----

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function dayOrdinal(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export type S1Context = {
  /** Practice session days (YYYY-MM-DD) known on this device, today's session included. */
  sessionDays: readonly string[];
  today: string;
  /** Practice count this week, today's session included. */
  weekCount: number;
  /** Local hour 0–23 of the share. */
  hour: number;
};

/**
 * Priority (9a): first session → back after ≥ 3 days → ≥ 3rd this week →
 * time of day (before 11: morning; from 17: evening; otherwise midday).
 */
export function s1Group(context: S1Context): ShareLineGroup {
  const days = context.sessionDays.filter((day) => DAY_PATTERN.test(day));
  if (days.length <= 1) return "first";
  const todayCount = days.filter((day) => day === context.today).length;
  const before = days.filter((day) => day < context.today);
  if (todayCount <= 1 && before.length > 0) {
    const previous = before.reduce((a, b) => (a > b ? a : b));
    if (dayOrdinal(context.today) - dayOrdinal(previous) >= 3) return "back";
  }
  if (context.weekCount >= 3) return "week";
  if (context.hour < 11) return "morning";
  if (context.hour >= 17) return "evening";
  return "midday";
}

// ---- Dates on the card ----

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function parts(day: string): { d: number; m: number } {
  const [, m, d] = day.split("-").map(Number);
  return { d, m };
}

/** "CN 29/11" for S1. */
export function s1DateLabel(day: string): string {
  const weekday = (new Date(dayOrdinal(day) * DAY_MS).getUTCDay() + 6) % 7;
  const { d, m } = parts(day);
  return `${WEEKDAY_SHORT[weekday]} ${d}/${m}`;
}

/** "23–29/11" or "30/11–6/12" for the week starting on a Monday. */
export function s2WeekLabel(monday: string): string {
  const start = parts(monday);
  const sundayDate = new Date((dayOrdinal(monday) + 6) * DAY_MS);
  const end = { d: sundayDate.getUTCDate(), m: sundayDate.getUTCMonth() + 1 };
  return start.m === end.m ? `${start.d}–${end.d}/${end.m}` : `${start.d}/${start.m}–${end.d}/${end.m}`;
}

/** Topic label in lower case for use inside a sentence ("Cổ và vai" → "cổ và vai"). */
export function topicInSentence(label: string | null | undefined): string | null {
  const text = (label ?? "").trim();
  return text ? text.toLocaleLowerCase("vi") : null;
}
