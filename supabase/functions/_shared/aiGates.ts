export type AiGateEnvironment = {
  supabaseUrl?: string;
  stagingEnabled?: string;
  spendControlApproved?: string;
  providerApiKey?: string;
};

/**
 * Which staging spend-gate condition holds (Owner diagnostics, 6/12). Booleans only: never a secret's value, length or
 * shape. Returned to the Owner only, after the Owner check. The flags must be exactly "true" (lower case, no spaces).
 */
export type AiGateStatus = { stagingUrl: boolean; stagingFlag: boolean; spendControlFlag: boolean; providerKey: boolean };

const STAGING_SUPABASE_URL = "https://mhumbczqrzutdnraafhs.supabase.co";

export function aiSpendGateStatus(environment: AiGateEnvironment): AiGateStatus {
  return {
    stagingUrl: environment.supabaseUrl?.replace(/\/$/, "") === STAGING_SUPABASE_URL,
    stagingFlag: environment.stagingEnabled === "true",
    spendControlFlag: environment.spendControlApproved === "true",
    providerKey: Boolean(environment.providerApiKey?.trim()),
  };
}

export function aiSpendGateOpen(environment: AiGateEnvironment): boolean {
  const status = aiSpendGateStatus(environment);
  return status.stagingUrl && status.stagingFlag && status.spendControlFlag && status.providerKey;
}
