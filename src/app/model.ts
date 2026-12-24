import type { AppLocale } from "../i18n";
import type { BodyRegion, BodySide } from "../bodyRegions";
import type { FreeCourseId } from "../courses/freeCourses";
import type { CheckinPayload, ConsentPolicyVersions, ConsentState } from "../backend/learnerData";
import type { FreeTierTestState } from "../../supabase/functions/_shared/aiFreeTierConsent";
import type { ChutTextCapability } from "../chut/chutTextAssist";
import type { CheckinNotice, SavedCheckin } from "./checkinRecord";

export type Energy = "Rất thấp" | "Thấp" | "Bình thường" | "Khá ổn" | "Tràn đầy";
export type BodyStyle = "neutral" | "feminine" | "masculine";
export type BodyLevel = "Không khó chịu" | "Nhẹ" | "Vừa" | "Nhiều";
export type BodyStatus = "reported" | "none_now" | "uncertain" | "skipped" | "tired" | "uncomfortable" | null;
export type Observation = { region: BodyRegion; side: BodySide; level: BodyLevel | null; status: "reported" | "uncertain"; note: string };
export type Intent = "Thả lỏng" | "Bắt nhịp" | "Tập trung";
export type DialogueChoice = "Nhiều hướng dẫn" | "Nhịp chậm" | "Ít lời" | "Không nằm sàn" | null;
export type DialogueMessage = { role: "user" | "assistant"; content: string };
export type Outcome = "Dễ chịu hơn" | "Như cũ" | "Khó chịu hơn" | "Chưa rõ" | null;
export type Pace = "Vừa" | "Hơi nhanh" | "Hơi chậm" | null;

export type Snapshot = {
  id: string; day: number; date: string; time: string; kind: "Trước tập" | "Sau tập" | "Ghi riêng";
  status: BodyStatus; observations: Observation[]; remoteId?: string;
  lessonTitle?: string;
  outcome?: Outcome; pace?: Pace; note?: string; endedEarly?: boolean; feedbackSkipped?: boolean;
  /** X3: id of the matching practice row (device log and account), so a session is never counted twice. */
  practiceId?: string;
};

export type DemoState = {
  locale: AppLocale;
  minutes: number;
  energy: Energy | null;
  regions: BodyRegion[];
  bodyStyle: BodyStyle;
  bodyStatus: BodyStatus;
  preObservations: Observation[];
  postObservations: Observation[];
  postBodyStatus: BodyStatus;
  intent: Intent;
  dialogueChoice: DialogueChoice;
  dialogueText: string;
  unrecognizedText: string;
  aiConversation: DialogueMessage[];
  aiPending: boolean;
  aiError: string;
  aiCapability: "checking" | "ready" | "disabled" | "not_ready";
  /** U4: the practice contract the server confirmed with a ready capability (v2 = layer 2 "Trợ lý chọn"); null otherwise. */
  aiPracticeContract: "reviewed-practice-1" | "reviewed-practice-2" | null;
  /** AI6: Gemini free-tier test mode and this learner's separate consent, as the server reported it (pilot only). */
  aiFreeTier?: FreeTierTestState | null;
  /** AI6: one-shot result line after the learner answers the invite or withdraws. */
  aiFreeTierNotice?: "granted" | "declined" | "error" | "withdrawn" | null;
  /** U3 (AI7/AI8): the chut-intent-1 capability and this learner's ai_free_text consent, as the server reported it. */
  chutText?: ChutTextCapability | null;
  /** U3: one-shot line on the privacy row after switching the free-text consent. */
  chutTextNotice?: "granted" | "withdrawn" | "error" | null;
  selectedCourseId: FreeCourseId | null;
  selectedLessonId: string | null;
  /** Wave B3: the public reference of the teacher page that is open (never an account id). */
  selectedTeacherRef: string | null;
  checkinBaselineReady: boolean;
  reflectionHasCheckinBaseline: boolean;
  reflectionBeforeStatus: BodyStatus;
  reflectionBeforeObservations: Observation[];
  reflectionLessonTitle: string;
  outcome: Outcome;
  pace: Pace;
  note: string;
  endedEarly: boolean;
  rememberPace: boolean;
  usePreviousFeedback: boolean;
  history: Snapshot[];
  /** Guest check-ins kept only on this device (src/app/guestJournal.ts); shown only while not signed in. */
  guestJournal: Snapshot[];
  /** False when device storage is blocked: guest entries then last for this session only. */
  guestJournalPersistent: boolean;
  signedIn: boolean;
  userId: string | null;
  backendStatus: "loading" | "ready" | "error";
  backendError: string;
  remoteCheckins: Snapshot[];
  currentRemoteCheckinId: string | null;
  pendingCheckinIdempotencyKey: string | null;
  pendingCheckinPayload?: CheckinPayload | null;
  /** D1-1: the record already written from the check-in draft on screen, so the same choices are never saved twice. */
  savedCheckin?: SavedCheckin | null;
  /** D1-1: one-shot confirmation on Khám phá after "Xem bài học" saved the check-in. */
  checkinNotice?: CheckinNotice | null;
  accountEmail: string;
  authReturnTo: string;
  authMode: "create" | "login";
  authCode: string;
  /** K1: true while a just-created account is on the optional "Đặt mật khẩu?" step; the session router waits for it. */
  authPasswordStep: boolean;
  displayName: string;
  onboardingComplete: boolean;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  consentBaseline: ConsentState;
  consentPolicyVersions: ConsentPolicyVersions;
  aiConsent: boolean;
  saveFeedbackConsent: boolean;
  teacherShareConsent: boolean;
  marketingConsent: boolean;
  shareActive: boolean;
  notificationEnabled: boolean;
  emailUpdates: boolean;
  lastReflection: Snapshot | null;
};

export const BODY_LEVELS: BodyLevel[] = ["Không khó chịu", "Nhẹ", "Vừa", "Nhiều"];
