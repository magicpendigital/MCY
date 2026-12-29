import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { persistConsentChoices } from "../src/backend/consentPersistence";
import { sendConsentInOrder } from "../src/backend/consentTimeLimit";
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
import { PUBLIC_POLICY_PAGES, publicPolicyVersionLine } from "../src/screens/consent/publicPolicyPages";
import { consentCardVisibility } from "../src/screens/consent/consentCards";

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

// PL-03 (design board D1-6): the consent screen names the public text it links to.
test("the version shown next to each consent link is the version at the top of that public page", () => {
  for (const page of PUBLIC_POLICY_PAGES) {
    const html = readFileSync(page.file, "utf8");
    expect(html, `${page.file} must start with ${publicPolicyVersionLine(page)}`).toContain(publicPolicyVersionLine(page));
  }
  expect(PUBLIC_POLICY_PAGES.map(page => new URL(page.href).pathname)).toEqual(["/terms.html", "/privacy.html"]);
});

test("the required consent ids name the page versions the consent screen shows (PL-03 part 2)", () => {
  const [terms, privacy] = PUBLIC_POLICY_PAGES;
  expect(REQUIRED_CONSENT_POLICY_VERSIONS.terms).toBe(`terms-review-${terms.version}`);
  expect(REQUIRED_CONSENT_POLICY_VERSIONS.privacy).toBe(`privacy-review-${privacy.version}`);
  // The server (migration 20261224081450) names the same ids: the migration text and the client constants must not drift apart.
  const sql = readFileSync("supabase/migrations/20261224081450_consent_terms_0_2_privacy_0_8.sql", "utf8");
  expect(sql).toContain(`v_new_terms constant text := '${REQUIRED_CONSENT_POLICY_VERSIONS.terms}'`);
  expect(sql).toContain(`v_new_privacy constant text := '${REQUIRED_CONSENT_POLICY_VERSIONS.privacy}'`);
});

test("optional consent cards hide while they do nothing, and stay visible for a person who already switched them on", () => {
  expect(consentCardVisibility({ aiClientEnabled: false, aiConsent: false, marketingConsent: false })).toEqual({ ai: false, marketing: false });
  expect(consentCardVisibility({ aiClientEnabled: true, aiConsent: false, marketingConsent: false })).toEqual({ ai: true, marketing: false });
  expect(consentCardVisibility({ aiClientEnabled: false, aiConsent: true, marketingConsent: true })).toEqual({ ai: true, marketing: true });
});

test("consent screen: two links above the agree button, no AI card, no 'năng lượng', no marketing card, no '0.1' (PL-03)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web&review-screen=consent");
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
  const links = page.getByTestId("consent-policy-links").getByRole("link");
  await expect(links).toHaveCount(2);
  for (const [index, pageInfo] of PUBLIC_POLICY_PAGES.entries()) {
    const link = links.nth(index);
    await expect(link).toHaveAttribute("href", pageInfo.href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toContainText(pageInfo.label);
    await expect(link).toContainText(publicPolicyVersionLine(pageInfo));
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const body = page.locator(".mcy-consent-screen");
  for (const gone of ["năng lượng", "Cho phép AI hỗ trợ", "dịch vụ AI bên ngoài", "Nhận tin về nội dung mới", "phiên bản 0.1", "Từ chối AI"]) await expect(body).not.toContainText(gone);
  await expect(body).toContainText("Lưu check-in cơ thể");
  await expect(body).toContainText("Từ chối lưu thì check-in chỉ còn trong phiên");

  // Agree button: the review preview opens it already agreed; clearing it shows the full wording, names both documents,
  // is at least 44 px high with 13 px type, and Tiếp tục locks until it is agreed again.
  const agree = page.locator(".mcy-consent-card.required > button");
  const next = page.locator(".mcy-consent-footer .mcy-action");
  await expect(agree).toContainText("Đã đồng ý");
  await agree.click();
  await expect(agree).toHaveAttribute("aria-pressed", "false");
  await expect(agree).toContainText("Tôi đã đọc và đồng ý điều khoản sử dụng và chính sách quyền riêng tư.");
  await expect(next).toBeDisabled();
  expect(await agree.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBe(13);
  expect((await agree.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await agree.click();
  await expect(agree).toHaveAttribute("aria-pressed", "true");
  await expect(agree).toContainText("Đã đồng ý");
  await expect(next).toBeEnabled();

  // Every choice row is at least 44 px high with text of at least 12 px.
  for (const row of await page.locator(".mcy-consent-card > button").all()) {
    const box = await row.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await row.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(12);
  }
});

test("an unanswered grant is sent again, under its key, before a withdrawal; a failed resend sends nothing else", async () => {
  const sent: { granted: boolean; key: string }[] = [];
  let mode: "hang" | "fail" | "ok" = "hang";
  const send = (granted: boolean, key: string) => {
    sent.push({ granted, key });
    if (mode === "hang") return new Promise<void>(() => undefined);
    return mode === "fail" ? Promise.reject(new Error("offline")) : Promise.resolve();
  };
  const choose = (granted: boolean) => sendConsentInOrder("order-user", "marketing", granted, () => true, send);
  void choose(true);
  mode = "fail";
  await expect(choose(false)).rejects.toThrow("offline");
  mode = "ok";
  await choose(false);
  const [first] = sent;
  expect(sent.slice(0, 3)).toEqual([first, first, first]);
  expect(sent[3]).toMatchObject({ granted: false });
  expect(sent[3].key).not.toBe(first.key);
  expect(sent).toHaveLength(4);
  // Nothing is left unanswered: the next choice is a single new event.
  await choose(true);
  expect(sent).toHaveLength(5);
});
