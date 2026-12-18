import { projectUrlInAllowlist } from "./projectGate.ts";

export type AiGateEnvironment = {
  supabaseUrl?: string;
  /** Raw MCY_AI_ALLOWED_PROJECT_URLS from the server environment (projectGate.ts); undefined = the old staging URL. */
  allowedProjectUrls: string | undefined;
  stagingEnabled?: string;
  spendControlApproved?: string;
  providerApiKey?: string;
};

/**
 * Which staging spend-gate condition holds (Owner diagnostics, 6/12). Booleans only: never a secret's value, length or
 * shape. Returned to the Owner only, after the Owner check. The flags must be exactly "true" (lower case, no spaces).
 */
export type AiGateStatus = { stagingUrl: boolean; stagingFlag: boolean; spendControlFlag: boolean; providerKey: boolean };

export function aiSpendGateStatus(environment: AiGateEnvironment): AiGateStatus {
  return {
    stagingUrl: projectUrlInAllowlist(environment.allowedProjectUrls, environment.supabaseUrl),
    stagingFlag: environment.stagingEnabled === "true",
    spendControlFlag: environment.spendControlApproved === "true",
    providerKey: Boolean(environment.providerApiKey?.trim()),
  };
}

export function aiSpendGateOpen(environment: AiGateEnvironment): boolean {
  const status = aiSpendGateStatus(environment);
  return status.stagingUrl && status.stagingFlag && status.spendControlFlag && status.providerKey;
}
