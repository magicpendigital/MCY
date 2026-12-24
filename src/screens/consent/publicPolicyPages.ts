import { PRIVACY_POLICY_WEB_URL, TERMS_WEB_URL } from "../account/accountData";

// The two public pages the consent screen links to (PL-03, design board D1-6). The version and date are the text at the top of
// public/terms.html and public/privacy.html, shown so a person sees which text the link opens. tests/consent-policy.spec.ts reads
// both pages and fails when these strings drift from them.
// The consent id recorded with the agreement is REQUIRED_CONSENT_POLICY_VERSIONS in src/backend/learnerData.ts ("terms-review-0.2",
// "privacy-review-0.8", PL-03 part 2, migration 20261224081450); tests/consent-policy.spec.ts fails if an id and the version shown here
// stop naming the same page version. Review text, not legal approval.
export const PUBLIC_POLICY_PAGES = [
  { key: "terms", href: TERMS_WEB_URL, label: "Điều khoản sử dụng (web)", version: "0.2", updated: "23/10/2026", file: "public/terms.html" },
  { key: "privacy", href: PRIVACY_POLICY_WEB_URL, label: "Chính sách quyền riêng tư (web)", version: "0.8", updated: "24/12/2026", file: "public/privacy.html" },
] as const;

export function publicPolicyVersionLine(page: { version: string; updated: string }): string {
  return `Phiên bản ${page.version} · cập nhật ${page.updated}`;
}
