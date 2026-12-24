import { useState } from "react";
import { CheckIcon } from "@radix-ui/react-icons";
import { showsGuestJournal } from "../../app/predicates";
import { reflectionNotice, type ReflectionNotice } from "../../app/reflectionNotice";
import { useDemo } from "../../app/state";
import { hasStoredAuthSession } from "../../backend/supabase";
import { practiceSyncStatus, readOutbox } from "../../chut/practiceSync";
import { practiceStorage, practiceSyncEligible, usePracticeSyncVersion } from "../../chut/usePracticeSync";
import { msg, type MessageKey } from "../../i18n";

const TEXT: Record<ReflectionNotice, MessageKey> = { account: "checkin.noticeAccount", queued: "sync.pendingLead", device: "checkin.noticeDevice", session: "checkin.noticeSessionOnly" };

/** D1-3b: where the reflection recorded on the way here is, or nothing. It keeps to that one record, also after another
 * lesson opened from this screen gets its own answer. */
export function PainSavedNotice() {
  const { state } = useDemo();
  usePracticeSyncVersion();
  const [recorded] = useState(state.lastReflection);
  if (!recorded) return null;
  const eligible = practiceSyncEligible(state);
  const id = recorded.practiceId;
  const kind = reflectionNotice({
    guest: !id && showsGuestJournal(state, hasStoredAuthSession()),
    devicePersistent: state.guestJournalPersistent,
    eligible: eligible && Boolean(id),
    status: practiceSyncStatus(id, eligible),
    queued: eligible && readOutbox(state.userId, practiceStorage()).some(row => row.id === id),
  });
  return kind && <p className="mcy-checkin-saved-notice" role="status" data-testid="pain-saved-notice"><CheckIcon aria-hidden="true" />{msg(state.locale, TEXT[kind])}</p>;
}
