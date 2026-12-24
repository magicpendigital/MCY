import { useState } from "react";
import "./my-classes.css";

// Copy approved by the Owner on 20/12/2026 (chat). Owner decision 19/12: the server gate stays, only this client message is new.
// PL-22 (24/12): the button opens the Owner workspace; /staff.html is not in the web build (404). No teacher accounts exist yet; a teacher needs the 403 to carry the role (plans/backlog).
// Shown instead of "no classes" when the server says this staff account must finish two-step verification first.
export const CLASS_TWO_STEP_TEXT = "Tài khoản này có quyền giảng viên hoặc Owner, nên cần xác minh hai bước trước khi xem dữ liệu lớp. Hãy mở trang quản lý để xác minh, rồi quay lại đây.";

export function ClassTwoStepNotice() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return <div className="mcy-mc-mfa" role="status" data-testid="class-mfa-notice">
    <p>{CLASS_TWO_STEP_TEXT}</p>
    <a className="mcy-action" href="/?workspace=owner">Mở trang xác minh</a>
    <button type="button" className="mcy-quiet-link" onClick={() => setDismissed(true)}>Để sau</button>
  </div>;
}
