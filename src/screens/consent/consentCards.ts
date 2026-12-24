// Which optional cards the consent screen shows (PL-03, design board D1-6). A card that cannot do anything today is hidden, but never
// while the person already has it switched on, so they can always withdraw. The AI card follows the client gate (src/app/aiClientGate.ts)
// and returns with it; the marketing card stays hidden until public/privacy.html describes that purpose (0.8 does not).
export function consentCardVisibility(input: { aiClientEnabled: boolean; aiConsent: boolean; marketingConsent: boolean }): { ai: boolean; marketing: boolean } {
  return { ai: input.aiClientEnabled || input.aiConsent, marketing: input.marketingConsent };
}
