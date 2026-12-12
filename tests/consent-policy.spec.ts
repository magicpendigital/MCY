import { expect, test } from "@playwright/test";
import { persistConsentChoices } from "../src/backend/consentPersistence";
import {
  type ConsentPolicyVersions,
  type ConsentPurpose,
  type ConsentState,
  type LearnerClient,
  emptyConsentState,
  hasCurrentConsentForPurpose,
  hasCurrentRequiredConsent,
  CONSENT_POLICY_VERSIONS,
  consentSwitchesFromSaved,
  isCurrentLearnerSession,
  REQUIRED_CONSENT_POLICY_VERSIONS,
} from "../src/backend/learnerData";

test("required consent is reusable until a required policy version changes", () => {
  const accepted = { ...emptyConsentState, terms: true, privacy: true };
  expect(hasCurrentRequiredConsent(accepted, REQUIRED_CONSENT_POLICY_VERSIONS)).toBe(true);
  expect(hasCurrentRequiredConsent(accepted, { ...REQUIRED_CONSENT_POLICY_VERSIONS, privacy: "privacy-review-0.0" })).toBe(false);
  expect(hasCurrentRequiredConsent({ ...accepted, terms: false }, REQUIRED_CONSENT_POLICY_VERSIONS)).toBe(false);
});

test("optional wellbeing consent is usable only for its current policy version", () => {
  const consent = { ...emptyConsentState, wellbeing_data: true };
  expect(hasCurrentConsentForPurpose("wellbeing_data", consent, CONSENT_POLICY_VERSIONS)).toBe(true);
  expect(hasCurrentConsentForPurpose("wellbeing_data", consent, { ...CONSENT_POLICY_VERSIONS, wellbeing_data: "wellbeing-data-review-0.0" })).toBe(false);
  expect(hasCurrentConsentForPurpose("wellbeing_data", emptyConsentState, CONSENT_POLICY_VERSIONS)).toBe(false);
});

test("account-scoped async results are accepted only by their initiating signed-in session", () => {
  expect(isCurrentLearnerSession(true, "learner-a", "learner-a")).toBe(true);
  expect(isCurrentLearnerSession(false, null, "learner-a")).toBe(false);
  expect(isCurrentLearnerSession(true, "learner-b", "learner-a")).toBe(false);
});

test("onboarding footer: a saved notifications grant at 0.1 reads as off; only the current 0.2 grant turns class reminders on (LC1a L1)", () => {
  const granted = { ...emptyConsentState, terms: true, privacy: true, notifications: true };
  expect(CONSENT_POLICY_VERSIONS.notifications).toBe("notifications-review-0.2");
  expect(consentSwitchesFromSaved(granted, { ...CONSENT_POLICY_VERSIONS, notifications: "notifications-review-0.1" }).notificationEnabled).toBe(false);
  expect(consentSwitchesFromSaved(granted, CONSENT_POLICY_VERSIONS).notificationEnabled).toBe(true);
  expect(consentSwitchesFromSaved({ ...granted, notifications: false }, CONSENT_POLICY_VERSIONS).notificationEnabled).toBe(false);
  expect(consentSwitchesFromSaved(granted, CONSENT_POLICY_VERSIONS)).toMatchObject({ termsAccepted: true, privacyAccepted: true, marketingConsent: false });
});

// A fake learner client with a consent ledger in memory (fictional user, no network): proves which events the client sends.
function consentLedger(consents: ConsentState, versions: ConsentPolicyVersions) {
  const events: { purpose: string; action: string; version: string; source: string }[] = [];
  const state = { consents: { ...consents }, versions: { ...versions } };
  const client = {
    rpc: async (name: string, args?: Record<string, unknown>) => {
      if (name === "get_my_consent_state") return { data: { ...state.consents }, error: null };
      if (name === "get_my_consent_policy_versions") return { data: { ...state.versions }, error: null };
      if (name === "record_my_consent" && args) {
        const purpose = args.p_purpose as ConsentPurpose;
        events.push({ purpose, action: String(args.p_action), version: String(args.p_policy_version), source: String(args.p_source) });
        state.consents[purpose] = args.p_action === "granted";
        state.versions[purpose] = String(args.p_policy_version);
        return { data: null, error: null };
      }
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  } as unknown as LearnerClient;
  return { client, events };
}

test("a 0.1 notifications grant read as off writes no revoked event when the onboarding footer or settings save other choices (review round 2 B)", async () => {
  const old = { ...emptyConsentState, terms: true, privacy: true, notifications: true };
  const oldVersions = { ...CONSENT_POLICY_VERSIONS, notifications: "notifications-review-0.1" };
  // What the onboarding footer hydrates and saves back for this person.
  const switches = consentSwitchesFromSaved(old, oldVersions);
  expect(switches.notificationEnabled).toBe(false);
  const passThrough = { ...old, notifications: switches.notificationEnabled };
  const footer = consentLedger(old, oldVersions);
  const saved = await persistConsentChoices(footer.client, "learner-a", passThrough, "onboarding", new Map(), "web", () => true);
  expect(footer.events.filter(event => event.purpose === "notifications")).toEqual([]);
  expect(saved.matchesRequested).toBe(true);
  // A settings save of another switch leaves the old grant alone too.
  const settings = consentLedger(old, oldVersions);
  await persistConsentChoices(settings.client, "learner-a", { ...passThrough, marketing: true }, "settings", new Map(), "web", () => true);
  expect(settings.events).toEqual([{ purpose: "marketing", action: "granted", version: CONSENT_POLICY_VERSIONS.marketing, source: "settings" }]);
});

test("turning class reminders on by hand records notifications 0.2; turning a 0.2 grant off records the revocation (review round 2 B)", async () => {
  const old = { ...emptyConsentState, terms: true, privacy: true, notifications: true };
  const ledger = consentLedger(old, { ...CONSENT_POLICY_VERSIONS, notifications: "notifications-review-0.1" });
  const on = await persistConsentChoices(ledger.client, "learner-a", old, "settings", new Map(), "web", () => true);
  expect(ledger.events).toEqual([{ purpose: "notifications", action: "granted", version: "notifications-review-0.2", source: "settings" }]);
  expect(on.matchesRequested).toBe(true);
  await persistConsentChoices(ledger.client, "learner-a", { ...old, notifications: false }, "settings", new Map(), "web", () => true);
  expect(ledger.events[1]).toEqual({ purpose: "notifications", action: "revoked", version: "notifications-review-0.2", source: "settings" });
});
