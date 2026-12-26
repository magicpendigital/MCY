// Teacher media agreement (plan plans/active/2026-12-20-teacher-media-agreement.md, steps 2-3; text approved by the Owner in chat on
// 21/12/2026). Shared by the migration 20261222024433_teacher_media_agreement.sql (applied to staging 22/12/2026, remote version 20261222024433), the Edge actions in
// teacherMediaAgreement.ts and the staff page (step 4). No imports, so Deno, Vite and the Node tests all load it; nothing here may use
// an API that iOS 15.0 Safari lacks (INC-001).
//
// Version 0.2 (Owner "Duyệt theo đề xuất" 25/12/2026, plan plans/active/2026-12-25-bai-doc-web.md) adds one part B paragraph about
// reading lessons on the public web; migration 20261226083959_reading_web_publication.sql stores it (applied to staging, read back 26/12/2026).
//
// The text is section 2 of docs/release/drafts/teacher-media-agreement-0.2.vi.md, word for word (tests/teacher-media-agreement
// .test.mjs checks every line against the draft). Left out on purpose, because they are notes to the Owner and not words for the
// teacher: the bold markers (**), the layout note "Phần chung (hiện dưới hai ô chọn):", and the two review notes in brackets
// "(Cần người có chuyên môn pháp lý duyệt câu này.)" and "(Owner xác nhận điều này đúng.)". Changing any word is a new version id.
//
// The database stores the canonical text (teacherMediaAgreementCanonicalText) and computes its SHA-256 itself; every agreement row
// carries that server-computed hash. TEACHER_MEDIA_AGREEMENT_TEXT_HASH is the same value, so the Edge can refuse to serve a text the
// database does not hold (a deploy mismatch), and the client never sends a hash.

export const TEACHER_MEDIA_AGREEMENT_VERSION = "teacher-media-0.2";

export const TEACHER_MEDIA_AGREEMENT_TEXT = {
  title: "Cho phép Một chút yoga dùng hình ảnh của bạn",
  intro: "Trước khi bắt đầu, xin bạn đọc và chọn. Bạn có thể đổi ý bất cứ lúc nào trong phần \"Cá nhân\".",
  partA: {
    heading: "Phần A. Cần để bài học của bạn hiện trong ứng dụng",
    paragraphs: [
      "Tôi đồng ý để Một chút yoga (do Magicpen Digital vận hành) hiển thị trong ứng dụng Một chút yoga, cho học viên (kể cả khách chưa đăng nhập), những nội dung tôi tạo ra và được Owner duyệt: tên hiển thị, lời giới thiệu, ảnh chân dung (nếu tôi đã tải lên và được duyệt), hình ảnh và giọng nói của tôi trong video và ảnh bài học, và tên tôi ghi là người dạy.",
      "Việc hiển thị này chỉ trong ứng dụng và trang giảng viên của Một chút yoga, và chỉ với nội dung đã được duyệt và xuất bản.",
    ],
  },
  partB: {
    heading: "Phần B. Không bắt buộc: giới thiệu và truyền thông",
    paragraphs: [
      "Tôi đồng ý để Một chút yoga dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của tôi (không dùng giọng nói riêng ngoài video đã xuất bản) để giới thiệu ứng dụng và khoá học: trên trang cửa hàng ứng dụng (như Google Play), trang web và kênh mạng xã hội của Một chút yoga.",
      "Tôi cũng đồng ý để bài đọc tôi soạn, sau khi Owner duyệt và bật, được đăng trên trang web công khai của Một chút yoga, có ghi tên tôi. Máy tìm kiếm và trợ lý AI có thể đọc và trích lại. Khi tôi rút phần B, trang được gỡ; bản đã bị sao chép ở nơi khác có thể không gỡ hết.",
      "Tôi hiểu: nếu không chọn mục này, bài học của tôi vẫn hiện trong ứng dụng như phần A.",
    ],
  },
  common: [
    "Thời hạn: đến khi tôi rút lại.",
    "Rút lại: bạn rút phần B (hoặc cả A) trong \"Cá nhân\", hoặc gửi email cho đầu mối hỗ trợ. Sau khi rút: chúng tôi ngừng dùng cho nội dung mới và gỡ khỏi trang web, ứng dụng, cửa hàng trong thời gian hợp lý. Bản đã đăng/tải/chụp màn hình trước đó bởi người khác, hoặc đã nằm trong bài đăng cũ trên mạng xã hội, có thể không gỡ hết được.",
    "Không trả phí cho việc dùng này, trừ khi hai bên có thỏa thuận riêng bằng văn bản.",
    "Quyền tác giả nội dung bài học: theo quy định về quyền nội dung hiện có khi Owner duyệt phiên bản; thỏa thuận này không chuyển quyền tác giả.",
    "Không dùng hình ảnh, giọng nói của bạn để huấn luyện hay tạo nội dung bằng AI, và không tạo hình giả giống bạn.",
    "Liên kết: Chính sách quyền riêng tư (mục giảng viên) và Điều khoản.",
  ],
  /** Button labels; not part of the agreed text, so not hashed. */
  buttons: { agree: "Đồng ý và tiếp tục", later: "Để sau" },
} as const;

/** The exact text the database stores and hashes: title, intro, part A, part B, then the common terms as "- " lines, joined by "\n". */
export function teacherMediaAgreementCanonicalText(text: typeof TEACHER_MEDIA_AGREEMENT_TEXT = TEACHER_MEDIA_AGREEMENT_TEXT): string {
  const lines: string[] = [text.title, text.intro, text.partA.heading];
  for (const p of text.partA.paragraphs) lines.push(p);
  lines.push(text.partB.heading);
  for (const p of text.partB.paragraphs) lines.push(p);
  for (const c of text.common) lines.push("- " + c);
  return lines.join("\n");
}

/** SHA-256 (hex) of the UTF-8 canonical text, as the database computes it. */
export const TEACHER_MEDIA_AGREEMENT_TEXT_HASH = "61d6967e522589ba35cd436ce48fe980d079deba904b59e8350018270153f2c2";

export const TEACHER_AGREEMENT_STATUSES = ["agreed_a_b", "agreed_a", "none", "withdrawn_a", "needs_reagree"] as const;
export type TeacherAgreementStatus = typeof TEACHER_AGREEMENT_STATUSES[number];
export const TEACHER_AGREEMENT_SOURCES = ["first_screen", "personal"] as const;
export type TeacherAgreementSource = typeof TEACHER_AGREEMENT_SOURCES[number];

/** Error names the Edge answers for the agreement actions (and accept_invite), by HTTP status. */
export const TEACHER_AGREEMENT_ERRORS = {
  invalid: ["invalid_agreement"],
  forbidden: ["workspace_access_required", "owner_access_required"],
  conflict: ["agreement_version_stale", "agreement_text_changed", "agreement_withdraw_required", "media_agreement_required"],
  unavailable: ["agreement_text_unavailable", "teacher_service_unavailable"],
} as const;

export type TeacherAgreementState = {
  status: TeacherAgreementStatus;
  part_a: boolean;
  part_b: boolean;
  agreed_version: string | null;
  current_version: string;
  current_text_hash: string;
  required: boolean;
  last_event_at: string | null;
};

const VERSION = /^teacher-media-[0-9]{1,3}\.[0-9]{1,3}$/;
const HASH = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const STATE_KEYS = ["status", "part_a", "part_b", "agreed_version", "current_version", "current_text_hash", "required", "last_event_at"] as const;

function keysExactly(v: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(v);
  return own.length === keys.length && keys.every(k => own.indexOf(k) >= 0);
}

/** One agreement state exactly as the database emits it; anything else (extra key, wrong type, inconsistent flags) is refused. */
export function isTeacherAgreementState(v: unknown): v is TeacherAgreementState {
  if (!plain(v) || !keysExactly(v, STATE_KEYS)) return false;
  if (TEACHER_AGREEMENT_STATUSES.indexOf(v.status as TeacherAgreementStatus) < 0) return false;
  if (typeof v.part_a !== "boolean" || typeof v.part_b !== "boolean" || typeof v.required !== "boolean") return false;
  if (!(v.agreed_version === null || (typeof v.agreed_version === "string" && VERSION.test(v.agreed_version)))) return false;
  if (typeof v.current_version !== "string" || !VERSION.test(v.current_version)) return false;
  if (typeof v.current_text_hash !== "string" || !HASH.test(v.current_text_hash)) return false;
  if (!(v.last_event_at === null || (typeof v.last_event_at === "string" && TIME.test(v.last_event_at)))) return false;
  if (v.part_b && !v.part_a) return false;
  switch (v.status) {
    case "none": return !v.part_a && v.agreed_version === null && v.last_event_at === null;
    case "withdrawn_a": return !v.part_a && v.last_event_at !== null;
    case "agreed_a": return v.part_a && !v.part_b && v.agreed_version === v.current_version;
    case "agreed_a_b": return v.part_a && v.part_b && v.agreed_version === v.current_version;
    default: return v.part_a && v.last_event_at !== null; // needs_reagree
  }
}

export type TeacherAgreementListRow = Omit<TeacherAgreementState, "current_version" | "current_text_hash" | "required"> & {
  user_id: string;
  active: boolean;
};

const ROW_KEYS = ["user_id", "active", "status", "part_a", "part_b", "agreed_version", "last_event_at"] as const;

/** The Owner's status list: ids, flags, version and time only (the screen maps ids to the roster's labels; no name, no email). */
export function isTeacherAgreementList(v: unknown): v is { current_version: string; current_text_hash: string; required: boolean; teachers: TeacherAgreementListRow[] } {
  if (!plain(v) || !keysExactly(v, ["current_version", "current_text_hash", "required", "teachers"])) return false;
  if (!Array.isArray(v.teachers) || v.teachers.length > 1000) return false;
  const current = v.current_version;
  const hash = v.current_text_hash;
  const required = v.required;
  return v.teachers.every(row => {
    if (!plain(row) || !keysExactly(row, ROW_KEYS) || typeof row.user_id !== "string" || !UUID.test(row.user_id)
      || typeof row.active !== "boolean") return false;
    return isTeacherAgreementState({ status: row.status, part_a: row.part_a, part_b: row.part_b, agreed_version: row.agreed_version,
      current_version: current, current_text_hash: hash, required, last_event_at: row.last_event_at });
  });
}
