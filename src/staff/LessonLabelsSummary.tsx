import { HelpToggle } from "./TeacherGuide";
import { COMPLETE_LINE, labelChips, missingForPayload, missingOwnerLine, MISSING_NAME } from "./lessonLabels";

// CL3 (Owner 13/12): what a saved video lesson declares for Chút, on the teacher's lesson page and in the Owner's review. The
// labels are the teacher's own statement; the Owner reads them against the video before approving, and an incomplete set never blocks
// approval (the lesson is only skipped by Chút). Not shown to learners.
export function labelTag(payload: unknown): { complete: boolean; text: string } {
  const missing = missingForPayload(payload);
  return missing.length === 0 ? { complete: true, text: "Đủ nhãn" } : { complete: false, text: `Chưa đủ nhãn · ${missing.length === 4 && labelChips(payload).length === 0 ? "chưa khai nhãn nào" : `thiếu ${missing.map(m => MISSING_NAME[m]).join(", ")}`}` };
}

export function LessonLabelsSummary({ payload, audience }: { payload: unknown; audience: "teacher" | "owner" }) {
  const missing = missingForPayload(payload);
  const tag = labelTag(payload);
  const chips = labelChips(payload);
  return <section className="tw-labels-summary" aria-label="Nhãn cho Chút" data-testid="labels-summary">
    <h4>{audience === "owner" ? "Nhãn giảng viên khai (Owner kiểm trước khi duyệt)" : "Nhãn cho Chút"}{audience === "teacher" && <> <HelpToggle topic="labelTag" /></>}</h4>
    <p><span className={`tw-auto${tag.complete ? "" : " is-waiting"}`} data-testid="labels-tag">{tag.text}</span></p>
    {chips.length > 0 && <ul className="tw-chips-read" aria-label="Các nhãn đã khai">{chips.map(c => <li key={c}>{c}</li>)}</ul>}
    {audience === "owner"
      ? <>{missing.length > 0 && <p className="owner-hub-note" data-testid="labels-owner-missing">{missingOwnerLine(missing)}</p>}
        <p className="owner-inline-warning" data-testid="labels-owner-safety">Nhãn liên quan an toàn (nằm sàn, nhẹ khớp) là lời giảng viên khai. Hãy xem video đối chiếu trước khi duyệt.</p></>
      : <p className="owner-hub-note">{missing.length === 0 ? COMPLETE_LINE : "Bài vẫn xem được trong Khám phá. Chút sẽ dùng bài này khi đủ nhãn. Muốn bổ sung, bấm “Sửa (phiên bản mới)” rồi vào bước Nhãn."}</p>}
  </section>;
}
