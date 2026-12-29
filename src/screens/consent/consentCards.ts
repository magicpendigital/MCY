import { REQUIRED_CONSENT_POLICY_VERSIONS, type ConsentPolicyVersions, type ConsentState } from "../../backend/learnerData";

// Which optional cards the consent screen shows (PL-03, design board D1-6). A card that cannot do anything today is hidden, but never
// while the person already has it switched on, so they can always withdraw. The AI card follows the client gate (src/app/aiClientGate.ts)
// and returns with it; the marketing card stays hidden until public/privacy.html describes that purpose (0.8 does not).
export function consentCardVisibility(input: { aiClientEnabled: boolean; aiConsent: boolean; marketingConsent: boolean }): { ai: boolean; marketing: boolean } {
  return { ai: input.aiClientEnabled || input.aiConsent, marketing: input.marketingConsent };
}

// D1-10, copy A (Owner-approved 29/12): someone who agreed to an older version is told which text changed before being asked again.
// Never for a first visit, a withdrawn consent, or a grant that is not older than the version this build asks for.
export function updatedPolicyNotice(consents: Pick<ConsentState, "terms" | "privacy">, versions: ConsentPolicyVersions): string | null {
  const older = (purpose: "terms" | "privacy") => {
    const agreed = versions[purpose];
    return consents[purpose] && !!agreed && agreed.localeCompare(REQUIRED_CONSENT_POLICY_VERSIONS[purpose], "en", { numeric: true }) < 0;
  };
  const terms = older("terms"), privacy = older("privacy");
  if (!terms && !privacy) return null;
  const changed = terms && privacy ? "Điều khoản sử dụng và chính sách quyền riêng tư" : privacy ? "Chính sách quyền riêng tư" : "Điều khoản sử dụng";
  return `${changed} đã có bản mới. Bạn đọc lại rồi đồng ý để dùng tiếp tài khoản.`;
}
