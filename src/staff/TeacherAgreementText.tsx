import type { ReactNode } from "react";
import { TEACHER_MEDIA_AGREEMENT_TEXT as TEXT, TEACHER_MEDIA_AGREEMENT_VERSION } from "../../supabase/functions/_shared/teacherMediaAgreementContract";

// The agreement text exactly as the shared contract holds it (the database stores and hashes the same words). Nothing here rewords it:
// the only additions are bold on a few words, as on board TM1, and two links where the last term names the policy pages.

/** Bold phrases per common term (board TM1). `last` bolds the last occurrence; the plain text stays word for word. */
const BOLD: { text: string; last?: boolean }[][] = [
  [{ text: "Thời hạn" }],
  [{ text: "Rút lại" }, { text: "mới" }],
  [{ text: "Không trả phí" }],
  [{ text: "Quyền tác giả" }],
  [{ text: "không", last: true }],
  [{ text: "Liên kết" }],
];

const LINKS: { text: string; href: string }[] = [
  { text: "Chính sách quyền riêng tư", href: "/privacy.html" },
  { text: "Điều khoản", href: "/terms.html" },
];

type Mark = { start: number; end: number; node: (key: number) => ReactNode };

function decorate(line: string, bold: { text: string; last?: boolean }[], links: boolean): ReactNode[] {
  const marks: Mark[] = [];
  for (const b of bold) {
    const at = b.last ? line.lastIndexOf(b.text) : line.indexOf(b.text);
    if (at >= 0) marks.push({ start: at, end: at + b.text.length, node: key => <b key={key}>{b.text}</b> });
  }
  if (links) {
    for (const l of LINKS) {
      const at = line.indexOf(l.text);
      if (at >= 0) marks.push({ start: at, end: at + l.text.length, node: key => <a key={key} href={l.href} target="_blank" rel="noopener noreferrer">{l.text}</a> });
    }
  }
  marks.sort((a, b) => a.start - b.start);
  const out: ReactNode[] = [];
  let cursor = 0;
  marks.forEach((m, i) => {
    if (m.start < cursor) return;
    if (m.start > cursor) out.push(line.slice(cursor, m.start));
    out.push(m.node(i));
    cursor = m.end;
  });
  if (cursor < line.length) out.push(line.slice(cursor));
  return out;
}

/** The "Phần chung" list: the six terms, shown under both choices. */
export function AgreementCommonTerms({ id }: { id?: string }) {
  return <div className="tma-terms" id={id}>
    <ul>{TEXT.common.map((line, i) => <li key={i}>{decorate(line, BOLD[i] ?? [], i === TEXT.common.length - 1)}</li>)}</ul>
  </div>;
}

/** The sentence about what withdrawing does and does not reach: the "Rút lại" term from "Sau khi rút:" on. */
export function agreementLimitText(): ReactNode {
  const line = TEXT.common.filter(c => c.indexOf("Sau khi rút:") >= 0)[0] ?? "";
  const at = line.indexOf("Sau khi rút:");
  return decorate(at >= 0 ? line.slice(at) : line, [{ text: "mới" }], false);
}

export function AgreementVersionLine() {
  return <p className="tma-version">Phiên bản văn bản: {TEACHER_MEDIA_AGREEMENT_VERSION}</p>;
}

/** The whole text as plain reading (no choices), for "Đọc lại toàn văn thỏa thuận" under "Cá nhân". */
export function AgreementFullText() {
  return <div className="tma-full">
    <h3 className="tma-h2">{TEXT.title}</h3>
    <p className="tma-p">{TEXT.intro}</p>
    <h3 className="tma-h2">{TEXT.partA.heading}</h3>
    {TEXT.partA.paragraphs.map((p, i) => <p className="tma-p" key={i}>{p}</p>)}
    <h3 className="tma-h2">{TEXT.partB.heading}</h3>
    {TEXT.partB.paragraphs.map((p, i) => <p className="tma-p" key={i}>{p}</p>)}
    <AgreementCommonTerms />
    <AgreementVersionLine />
  </div>;
}
