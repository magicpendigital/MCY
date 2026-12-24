import { useEffect, useState } from "react";
import { CheckIcon } from "@radix-ui/react-icons";
import { msg } from "../../i18n";
import { useDemo } from "../../app/state";
import { CHECKIN_NOTICE_MS, type CheckinNotice } from "../../app/checkinRecord";

// D1-1: the short confirmation above Khám phá after "Xem bài học" saved the check-in. It hides by itself and blocks nothing;
// the time left counts from the save, so it does not come back when Khám phá is opened again later.
export function CheckinSavedNotice({ notice }: { notice: CheckinNotice }) {
  const { state } = useDemo();
  const [left] = useState(() => notice.at + CHECKIN_NOTICE_MS - Date.now());
  const [hidden, setHidden] = useState(left <= 0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setHidden(true), left);
    return () => window.clearTimeout(timer);
  }, [left]);
  if (hidden) return null;
  const text = notice.kind === "account" ? "checkin.noticeAccount" : state.guestJournalPersistent ? "checkin.noticeDevice" : "checkin.noticeSessionOnly";
  return <p className="mcy-checkin-saved-notice" role="status" data-testid="checkin-saved-notice"><CheckIcon aria-hidden="true" />{msg(state.locale, text)}</p>;
}
