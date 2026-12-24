import { PRIVACY_POLICY_WEB_URL, TERMS_WEB_URL } from "../account/accountData";

// The two public pages the consent screen links to (PL-03, design board D1-6). The version and date are the text at the top of
// public/terms.html and public/privacy.html, shown so a person sees which text the link opens. tests/consent-policy.spec.ts reads
// both pages and fails when these strings drift from them.
// DISPLAY ONLY: the id that is recorded with the consent is still REQUIRED_CONSENT_POLICY_VERSIONS ("terms-review-0.1",
// "privacy-review-0.1") until the Owner confirms the 0.2 and 0.8 texts and the Part 2 migration changes the ids (plan
// 2026-12-24-pl03-consent-screen). Review text, not legal approval.
export const PUBLIC_POLICY_PAGES = [
  { key: "terms", href: TERMS_WEB_URL, label: "Điều khoản sử dụng (web)", version: "0.2", updated: "23/10/2026", file: "public/terms.html" },
  { key: "privacy", href: PRIVACY_POLICY_WEB_URL, label: "Chính sách quyền riêng tư (web)", version: "0.8", updated: "21/12/2026", file: "public/privacy.html" },
] as const;

export function publicPolicyVersionLine(page: { version: string; updated: string }): string {
  return `Phiên bản ${page.version} · cập nhật ${page.updated}`;
}
