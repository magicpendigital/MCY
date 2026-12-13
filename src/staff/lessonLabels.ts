import { labelContexts, labelEnergies, labelIntents, maxLabelContexts, missingForChut, validLabels } from "../../supabase/functions/_shared/contentWorkspaceContract.ts";

// CL3 (Owner 13/12, board CL3): the labels a teacher declares for each video lesson so Chút can choose it. The words are the Owner's
// layer-2 catalogue words (src/staff/aiCatalog.ts); the teacher form keeps them as plain choices and the saved payload keeps only
// what was chosen. A lesson is complete for Chút with areas + pace + floor + guidance; the rest sharpens the choice. All copy is draft
// text (NHÁP) until the Owner signs it off. Labels are the teacher's own statement, never a promise about anyone's body.
export type LabelForm = {
  pace: "" | "slow" | "steady"; floor: "" | "yes" | "no"; guidance: "" | "more" | "less";
  intents: string[]; energy: string[]; contexts: string[];
};
export const blankLabels = (): LabelForm => ({ pace: "", floor: "", guidance: "", intents: [], energy: [], contexts: [] });

export const PACE_CHOICES = [{ id: "slow", label: "Chậm" }, { id: "steady", label: "Vừa" }] as const;
export const FLOOR_CHOICES = [{ id: "yes", label: "Có nằm sàn" }, { id: "no", label: "Không nằm sàn" }] as const;
export const GUIDANCE_CHOICES = [{ id: "more", label: "Nói nhiều, từng bước" }, { id: "less", label: "Nói ít" }] as const;
export const CONTEXT_LABEL: Readonly<Record<string, string>> = { ngoi_nhieu: "Ngồi nhiều", nguoi_moi: "Người mới", tap_tren_ghe: "Tập trên ghế", nhe_khop: "Nhẹ khớp", truoc_ngu: "Trước khi ngủ" };
export const INTENT_CHOICES: readonly string[] = labelIntents;
export const ENERGY_CHOICES: readonly string[] = labelEnergies;
export const CONTEXT_CHOICES: readonly string[] = labelContexts;
export const MAX_CONTEXTS = maxLabelContexts;

const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | "" => (allowed as readonly unknown[]).includes(v) ? v as T : "";
const some = (v: unknown, allowed: readonly string[]): string[] => Array.isArray(v) ? allowed.filter(a => v.includes(a)) : [];

/** The form for a saved payload's `labels` (anything unreadable becomes "not chosen"). */
export function labelsFromPayload(value: unknown): LabelForm {
  if (!validLabels(value)) return blankLabels();
  const v = value as Record<string, unknown>;
  return {
    pace: pick(v.pace, ["slow", "steady"] as const), guidance: pick(v.guidance, ["more", "less"] as const),
    floor: typeof v.floorContact === "boolean" ? (v.floorContact ? "yes" : "no") : "",
    intents: some(v.intents, labelIntents), energy: some(v.energy, labelEnergies), contexts: some(v.contexts, labelContexts).slice(0, MAX_CONTEXTS),
  };
}

/** What is saved: only the chosen parts, in a fixed order; undefined when nothing was chosen (so an old lesson stays as it was). */
export function labelsToPayload(form: LabelForm): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  if (form.pace) out.pace = form.pace;
  if (form.floor) out.floorContact = form.floor === "yes";
  if (form.guidance) out.guidance = form.guidance;
  const intents = some(form.intents, labelIntents), energy = some(form.energy, labelEnergies), contexts = some(form.contexts, labelContexts).slice(0, MAX_CONTEXTS);
  if (intents.length) out.intents = intents;
  if (energy.length) out.energy = energy;
  if (contexts.length) out.contexts = contexts;
  return Object.keys(out).length ? out : undefined;
}

export type MissingLabel = "areas" | "pace" | "floorContact" | "guidance";
export const MISSING_NAME: Readonly<Record<MissingLabel, string>> = { areas: "vùng", pace: "nhịp", floorContact: "nằm sàn", guidance: "mức hướng dẫn" };

/** What a form still lacks before Chút may use the lesson (areas come from step 2). */
export const missingFor = (areas: string[], labels: LabelForm): MissingLabel[] => missingForChut({ areas, labels: labelsToPayload(labels) });
/** The same for a saved version's payload, as the Owner and the teacher's lesson page see it. */
export const missingForPayload = (payload: unknown): MissingLabel[] => missingForChut(payload);

// The lesson list answers `labels_missing` per video lesson (the server derives it from the latest version; the list never carries the payload).
// A server that does not answer it yet (migration not applied) or an unknown shape gives no tag at all, never a wrong "Đủ nhãn".
const MISSING_KEYS: readonly MissingLabel[] = ["areas", "pace", "floorContact", "guidance"];
export function listLabelTag(missing: unknown): { complete: boolean; text: string } | null {
  if (!Array.isArray(missing) || missing.length > 4 || new Set(missing).size !== missing.length || !missing.every(m => MISSING_KEYS.includes(m as MissingLabel))) return null;
  const keys = MISSING_KEYS.filter(k => missing.includes(k));
  return keys.length === 0 ? { complete: true, text: "Đủ nhãn" } : { complete: false, text: `Chưa đủ nhãn · thiếu ${keys.map(k => MISSING_NAME[k]).join(", ")}` };
}

const names = (missing: MissingLabel[]) => missing.map(m => MISSING_NAME[m]).join(", ");
export const missingWarning = (missing: MissingLabel[]) => `Bài này chưa đủ nhãn: còn thiếu ${names(missing)}. Bạn vẫn lưu và gửi được, nhưng Chút sẽ chưa dùng bài này cho tới khi đủ.`;
export const missingSendWarning = (missing: MissingLabel[]) => `Bài chưa đủ nhãn: thiếu ${names(missing)}. Gửi Owner vẫn được, nhưng Chút sẽ chưa dùng bài này.`;
export const missingOwnerLine = (missing: MissingLabel[]) => `Chưa đủ nhãn: thiếu ${names(missing)}. Bạn vẫn duyệt được; bài chỉ vào danh sách Chút khi đủ nhãn và được bật (giai đoạn sau).`;
export const COMPLETE_LINE = "Đủ nhãn: Chút có thể dùng bài này (sau khi Owner duyệt và bật).";

/** Short chips for a saved payload, in a fixed order, for the lesson page and the Owner's review. */
export function labelChips(payload: unknown): string[] {
  const p = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const form = labelsFromPayload(p.labels);
  const chips: string[] = [];
  if (form.pace) chips.push(`Nhịp: ${PACE_CHOICES.find(c => c.id === form.pace)?.label}`);
  if (form.floor) chips.push(FLOOR_CHOICES.find(c => c.id === form.floor)!.label);
  if (form.guidance) chips.push(`Hướng dẫn: ${GUIDANCE_CHOICES.find(c => c.id === form.guidance)?.label}`);
  if (form.intents.length) chips.push(`Ý định: ${form.intents.join(", ")}`);
  if (form.energy.length) chips.push(`Năng lượng: ${form.energy.join(", ")}`);
  for (const c of form.contexts) chips.push(CONTEXT_LABEL[c] ?? c);
  return chips;
}

/** The "?" texts: why each label matters. Draft wording for the Owner's sign-off. */
export const LABEL_HELP = {
  labels: { title: "Nhãn cho Chút", body: "Khi học viên chọn một vùng, Chút chọn bài dựa vào các nhãn bạn khai ở đây. Bài thiếu nhãn vẫn xem được trong Khám phá, nhưng Chút sẽ chưa gợi ý. Khai đúng với bài, không khai theo mong muốn. Nhãn không phải lời hứa về cơ thể người tập và không dùng để chẩn đoán; Owner đọc lại nhãn khi duyệt." },
  labelTag: { title: "Thẻ nhãn của bài", body: "Thẻ cho biết bài đã khai đủ bốn thông tin Chút cần chưa: vùng, nhịp, nằm sàn và mức hướng dẫn. “Đủ nhãn” nghĩa là bài sẵn sàng để Chút cân nhắc khi gợi ý. “Chưa đủ nhãn · thiếu …” nghĩa là bài vẫn xem được trong Khám phá, nhưng Chút sẽ chưa dùng cho tới khi bạn bổ sung. Hiện Chút chưa chọn bài theo nhãn; thẻ giúp bạn chuẩn bị sẵn. Nhãn là lời bạn khai, không thay cho việc Owner duyệt bài.", good: "Bấm vào bài, chọn “Sửa (phiên bản mới)”, vào bước Nhãn và điền phần còn thiếu." },
  pace: { title: "Nhịp của bài", body: "Để Chút xếp bài chậm trước cho người mới hoặc hôm đang mệt. Bài vừa hợp khi người tập đã có sức.", good: "Giãn cổ từng động tác chậm rãi: Chậm." },
  floor: { title: "Có nằm sàn không?", body: "Người ở văn phòng hoặc không tiện nằm cần bài không nằm sàn. Khai sai thì Chút sẽ gợi ý nhầm bài cho họ.", good: "Bài giãn cổ khi ngồi ghế: Không nằm sàn. Bài thở nằm ngửa: Có nằm sàn." },
  guidance: { title: "Mức hướng dẫn", body: "Nói nhiều, từng bước hợp người mới. Nói ít hợp người đã quen bài." },
  intents: { title: "Ý định chính", body: "Không bắt buộc. Cho Chút biết bài để thả lỏng, bắt nhịp vào việc hay tập trung. Chọn một hoặc nhiều." },
  energy: { title: "Mức năng lượng hợp với bài", body: "Không bắt buộc. Chọn những mức năng lượng của người tập mà bài này hợp, từ Rất thấp tới Tràn đầy." },
  contexts: { title: "Hoàn cảnh hợp", body: "Không bắt buộc. Chọn tối đa 3 hoàn cảnh và chỉ chọn khi bài thật sự hợp. Càng đủ thì Chút càng gợi ý đúng người đúng lúc." },
} as const;
export type LabelHelpTopic = keyof typeof LABEL_HELP;

/** Shape check for the label part of a draft kept on this device (the saved payload is checked by the server contract instead). */
export const validLabelForm = (v: unknown): v is LabelForm => {
  const l = v as LabelForm;
  const strings = (x: unknown) => Array.isArray(x) && x.every(s => typeof s === "string");
  return !!l && typeof l === "object" && ["", "slow", "steady"].includes(l.pace) && ["", "yes", "no"].includes(l.floor) && ["", "more", "less"].includes(l.guidance)
    && strings(l.intents) && strings(l.energy) && strings(l.contexts);
};
