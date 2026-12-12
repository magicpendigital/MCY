import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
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

test("onboarding footer applies the version-aware switches, not the raw saved notifications flag (LC1a L1)", () => {
  const source = readFileSync(new URL("../src/screens/consent/ConsentFooter.tsx", import.meta.url), "utf8");
  expect(source).toContain("...consentSwitchesFromSaved(saved.consents, saved.policyVersions)");
  expect(source).not.toMatch(/notificationEnabled:\s*saved\.consents\.notifications/);
});
