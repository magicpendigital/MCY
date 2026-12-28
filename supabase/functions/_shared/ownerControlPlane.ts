import { aiSpendGateOpen, aiSpendGateStatus } from "./aiGates.ts";
import { AI_PROJECT_URLS_ENV, projectGateOpen } from "./projectGate.ts";
import { handleAiBudgetOwner, saveAiWithProvider } from "./aiBudgetOwner.ts";
import { providerKey as providerKeyFor, providerWorkspaceId } from "./aiProviderSelection.ts";
import { AI_PROVIDER_IDS } from "./aiProviders/registry.ts";
import type { AiFetch } from "./aiProviders/types.ts";
import { handleContentReview } from "./contentReview.ts";
import { handleContentWorkspace } from "./contentWorkspace.ts";
import { guardMediaAgreement, MEDIA_AGREEMENT_REQUIRED_BODY } from "./teacherMediaAgreement.ts";
import { handleTeacherProfile } from "./teacherProfile.ts";
import { handleTeacherCertificates } from "./teacherCertificates.ts";
import { handleTeacherCertificatesPublic } from "./teacherCertificatesPublic.ts";
import { handleTeacherPortraits } from "./teacherPortraits.ts";
import { handleReadingImages } from "./readingImages.ts";
import { handleLiveStaff } from "./liveClasses.ts";
import { handleLiveProposalsStaff } from "./liveProposals.ts";
import { handleNotificationsStaff } from "./notifications.ts";
import { handleTeacherDeletionStaff } from "./teacherDeletion.ts";
import { handleWithdrawalQueueOwner } from "./teacherWithdrawalQueue.ts";
import { handleFeedbackOwner } from "./feedbackOwner.ts";
import { handleEarlyAccessOwner } from "./earlyAccessOwner.ts";
import { handleOwnerContactCopyLog } from "./ownerContactCopyLog.ts";
import { handleMeasureOwner } from "./measureOwner.ts";
import { handleStaffMfaBeforeGate, handleStaffMfaOwner, requireStaffAal2, type StaffMfaAdmin, type StaffMfaFactor } from "./staffMfaGuard.ts";

export type OwnerControlPlaneClients = {
  user: {
    auth: {
      getUser(token: string): Promise<{
        data: { user: { id?: string | null; email_confirmed_at?: string | null; factors?: StaffMfaFactor[] | null } | null };
        error: unknown | null;
      }>;
    };
  };
  server: {
    rpc(name: string, args: Record<string, unknown>): PromiseLike<{
      data: unknown;
      error: { code?: string; message?: string } | null;
    }>;
    // B10 staff MFA: the service-role Auth admin MFA API, used only by the Owner's audited `staff_mfa_reset`.
    auth?: { admin?: { mfa?: StaffMfaAdmin } };
    // Storage access for the reading units: signed Preview URLs, and copy/upload/download/remove for the public
    // snapshot of units a reviewer switched on. Optional so older adapters keep working.
    storage?: {
      from(bucket: string): {
        createSignedUrls(paths: string[], expiresIn: number): PromiseLike<{
          data: Array<{ path: string | null; signedUrl: string; error: string | null }> | null;
          error: unknown | null;
        }>;
        copy?(from: string, to: string, options?: { destinationBucket?: string }): PromiseLike<{ data: unknown; error: { message?: string; statusCode?: string | number } | null }>;
        upload?(path: string, body: string, options: { contentType: string; cacheControl: string; upsert: boolean }): PromiseLike<{ data: unknown; error: { message?: string; statusCode?: string | number } | null }>;
        download?(path: string): PromiseLike<{ data: { text(): Promise<string>; arrayBuffer?(): Promise<ArrayBuffer> } | null; error: { message?: string; statusCode?: string | number } | null }>;
        remove?(paths: string[]): PromiseLike<{ data: unknown; error: { message?: string; statusCode?: string | number } | null }>;
        // Private teacher files (wave B): a one-time signed upload URL and the metadata Storage recorded for an uploaded file.
        createSignedUploadUrl?(path: string): PromiseLike<{ data: { signedUrl: string; token: string; path: string } | null; error: { message?: string; statusCode?: string | number } | null }>;
        list?(folder: string, options: { limit: number; search: string }): PromiseLike<{ data: Array<{ name: string; metadata?: { size?: number; mimetype?: string } | null }> | null; error: { message?: string } | null }>;
      };
    };
  };
};

export type OwnerControlPlaneDependencies = {
  env(name: string): string | undefined;
  clients(authorization: string): OwnerControlPlaneClients;
  readModels(apiKey: string): Promise<Array<{ id: string }>>;
  /** Anthropic and Gemini model lists for a save that names its provider (S4). OpenRouter keeps readModels. */
  fetchProvider?: AiFetch;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

export function createOwnerControlPlaneHandler(dependencies: OwnerControlPlaneDependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    const authorization = request.headers.get("Authorization") ?? "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(401, { error: "authentication_required" });
    if (!projectGateOpen(dependencies.env, "workspace")) {
      return json(404, { error: "workspace_not_available" });
    }

    try {
      const { user, server: serviceClient } = dependencies.clients(authorization);
      const { data: identity, error: authError } = await user.auth.getUser(token);
      if (authError || !identity.user?.id || !identity.user.email_confirmed_at) {
        return json(401, { error: "authentication_required" });
      }
      let parsedPayload: unknown;
      try {
        parsedPayload = await dependencies.readJson(request, 32768);
      } catch (error) {
        if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
        if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
        return json(400, { error: "invalid_request" });
      }
      if (!parsedPayload || typeof parsedPayload !== "object" || Array.isArray(parsedPayload)) {
        return json(400, { error: "invalid_request" });
      }
      const payload = parsedPayload as Record<string, unknown>;

      // B10 staff MFA: the single aal2 choke point, before any action is dispatched (staffMfaGuard.ts). Only `staff_mfa_status`
      // answers before it, so an aal1 screen can learn what to ask; with both role switches off the gate makes no call at all.
      const mfaContext = { token, identity: { id: identity.user.id, factors: identity.user.factors ?? null }, env: dependencies.env, server: serviceClient };
      const mfaStatus = await handleStaffMfaBeforeGate(payload.action, mfaContext);
      if (mfaStatus) return json(mfaStatus.status, mfaStatus.body);
      const mfaGate = await requireStaffAal2(mfaContext);
      if (mfaGate) return json(mfaGate.status, mfaGate.body);
      const mfaOwner = await handleStaffMfaOwner(payload.action, payload, mfaContext);
      if (mfaOwner) return json(mfaOwner.status, mfaOwner.body);

      // Media agreement write guard (teacherMediaAgreement.ts, Owner 21/12): for a write that creates or publishes content carrying a
      // teacher's name, likeness or voice, the handler's first database call first asks mcy_teacher_agreement_require. Edge variable
      // unset: no call at all; database switch OFF: 'off', the action runs unchanged. Refused: 409 media_agreement_required, and no
      // write reached the database. `server` below is that wrapped client (the same object for every unguarded action).
      const guarded = guardMediaAgreement(serviceClient, typeof payload.action === "string" ? payload.action : "", payload, identity.user.id, dependencies.env);
      const server = guarded.server;
      const reply = (answer: { status: number; body: Record<string, unknown> }) => {
        const outcome = guarded.outcome();
        if (outcome === "required") return json(409, { ...MEDIA_AGREEMENT_REQUIRED_BODY });
        if (outcome === "unavailable") return json(503, { error: "owner_service_unavailable" });
        return json(answer.status, answer.body);
      };

      // Versioned content store: actors are verified inside the RPCs (Owner or an active teacher), so this runs before the review queue read.
      const workspace = await handleContentWorkspace(payload, identity.user.id, server);
      if (workspace) return reply(workspace);

      // Teacher profiles (wave B): the teacher's own profile and the Owner's decision; actors are re-checked inside the RPCs.
      const profile = await handleTeacherProfile(payload, identity.user.id, server);
      if (profile) return reply(profile);

      const certificates = await handleTeacherCertificates(payload, identity.user.id, server);
      if (certificates) return reply(certificates);

      // Slice C2: a certificate's public copy on the teacher page (not deployed; the Owner's legal question Q2 is open).
      const certificatesPublic = await handleTeacherCertificatesPublic(payload, identity.user.id, server);
      if (certificatesPublic) return reply(certificatesPublic);

      const portraits = await handleTeacherPortraits(payload, identity.user.id, server);
      if (portraits) return reply(portraits);

      // Pictures inside a teacher's reading lesson (board BD-6): reserve, finish, list and open; the actor is re-checked in the RPCs.
      const readingImages = await handleReadingImages(payload, identity.user.id, server);
      if (readingImages) return reply(readingImages);

      // LC0 live classes (migration 20261203141401, applied to staging 3/12; DB switch off): Owner and the cohort's teacher; off unless
      // MCY_LIVE_CLASSES_ENABLED is "true"; roles, the DB switch and quotas are re-checked inside the RPCs.
      const live = await handleLiveStaff(payload, identity.user.id, server, dependencies.env);
      if (live) return reply(live);

      // LC2 teacher class proposals (draft migration 20261210105118, not applied): off unless MCY_LIVE_TEACHER_PROPOSALS_ENABLED and the
      // LC0 switch are "true"; role, ownership, the DB switches and limits are re-checked inside the RPCs.
      const proposals = await handleLiveProposalsStaff(payload, identity.user.id, server, dependencies.env);
      if (proposals) return reply(proposals);
      // LC1a in-app notifications (draft migration 20261210105531, not applied): own staff feed; settings Owner only; same LC0 gate.
      const notify = await handleNotificationsStaff(payload, identity.user.id, server, dependencies.env);
      if (notify) return reply(notify);

      // LC3 teacher account deletion request (draft migration 20261210163215, not applied): the Owner's queue, checklist, refuse, approve,
      // execute, content transfer and intake switch; off unless MCY_LIVE_TEACHER_DELETION_ENABLED and the LC0 switch are "true".
      const teacherDeletion = await handleTeacherDeletionStaff(payload, identity.user.id, server, dependencies.env);
      if (teacherDeletion) return reply(teacherDeletion);

      // Media agreement review queue (migration 20261222024433 (applied to staging 22/12/2026); plan sections 16-17): Owner only, re-checked inside
      // every RPC; no Edge switch of its own (the queue stays empty until the migration is applied and a teacher withdraws part A).
      const withdrawalQueue = await handleWithdrawalQueueOwner(payload, identity.user.id, server);
      if (withdrawalQueue) return reply(withdrawalQueue);

      // E4 user feedback inbox (draft migration 20261208172917, not applied): Owner only, re-checked inside the RPCs.
      const feedback = await handleFeedbackOwner(payload, identity.user.id, server);
      if (feedback) return reply(feedback);

      // Early access programmes (draft migration 20261208172747, not applied): Owner only, re-checked inside every RPC.
      const earlyAccess = await handleEarlyAccessOwner(payload, identity.user.id, server);
      if (earlyAccess) return reply(earlyAccess);

      // "Nhật ký email" (draft migration 20261210014845, not applied): read-only, Owner only, re-checked inside the RPC.
      const contactLog = await handleOwnerContactCopyLog(payload, identity.user.id, server);
      if (contactLog) return reply(contactLog);

      // P1-1 anonymous measurement (migration 20261223170546, applied to staging 23/12/2026): Owner only, re-checked inside every RPC.
      const measure = await handleMeasureOwner(payload, identity.user.id, server);
      if (measure) return reply(measure);

      const review = await handleContentReview(payload, identity.user.id, server);
      if (review) return reply(review);

      if (payload.action === "read_ai") {
        const { data: config, error } = await server.rpc("mcy_ai_get_owner_config", { p_actor_id: identity.user.id });
        if (error || !config) return json(403, { error: "owner_access_required" });
        const providerKey = dependencies.env("OPENROUTER_API_KEY");
        const spendControlApproved = dependencies.env("MCY_AI_SPEND_CONTROL_APPROVED") === "true";
        const enableGateOpen = aiSpendGateOpen({
          supabaseUrl: dependencies.env("SUPABASE_URL"),
          allowedProjectUrls: dependencies.env(AI_PROJECT_URLS_ENV),
          stagingEnabled: dependencies.env("MCY_AI_ENABLE_STAGING"),
          spendControlApproved: dependencies.env("MCY_AI_SPEND_CONTROL_APPROVED"),
          providerApiKey: providerKey,
        });
        // Owner catalogue readiness is a read, independent of inference admission.
        // Keep the DB switch, spend gate and learner cohort closed while choosing.
        const providerModels = projectGateOpen(dependencies.env, "ai") && providerKey
          ? await dependencies.readModels(providerKey).catch(() => null) : null;
        // Applied Owner RPC cannot persist ':' variants; do not offer them.
        const models = providerModels?.filter(model => /^[a-z0-9][a-z0-9._/-]{1,200}$/.test(model.id)) ?? null;
        return json(200, {
          config,
          models,
          modelCatalogAvailable: Array.isArray(models),
          provider: "openrouter",
          providerKeyConfigured: Boolean(providerKey?.trim()),
          // Older AI-off clients may still read this field; never imply a Gateway key is configured.
          gatewayKeyConfigured: false,
          spendControlApproved,
          enableGateOpen,
          // Owner diagnostics (6/12), after the Owner read above: booleans only, never a secret's value.
          stagingFlag: dependencies.env("MCY_AI_ENABLE_STAGING") === "true",
          // Anthropic also says whether a well-formed ANTHROPIC_WORKSPACE_ID is set (7/12), as a boolean only.
          providers: AI_PROVIDER_IDS.map(id => ({
            provider: id, keyConfigured: providerKeyFor(dependencies.env, id) !== null,
            ...(id === "anthropic" ? { workspaceConfigured: providerWorkspaceId(dependencies.env, id) !== null } : {}),
          })),
          environment: "staging",
        });
      }

      // S4 AI budget (draft migration 20261205111355, not applied): budget, acknowledgements, prices, provider order and the
      // providers' live model lists (read with the Edge secret; the key never leaves).
      const budget = await handleAiBudgetOwner(payload, identity.user.id, server, dependencies);
      if (budget) return json(budget.status, budget.body);

      if (payload.action === "save_ai" && payload.config && typeof payload.config === "object" && !Array.isArray(payload.config)
        && "provider" in payload.config) {
        // A save that names its provider uses mcy_ai_save_owner_config_v2; without one the applied path below is unchanged.
        const saved = await saveAiWithProvider(payload.config as Record<string, unknown>, identity.user.id, server, dependencies);
        return json(saved.status, saved.body);
      }

      if (payload.action === "save_ai") {
        const config = payload.config as Record<string, unknown> | null;
        if (!config || typeof config.enabled !== "boolean"
          || typeof config.model_id !== "string"
          || typeof config.system_prompt !== "string"
          || typeof config.temperature !== "number"
          || !Number.isInteger(config.max_output_tokens)
          || !Number.isInteger(config.per_user_daily_limit)
          || !Number.isInteger(config.global_daily_limit)
          || !Number.isInteger(config.version_no)) {
          return json(400, { error: "invalid_configuration" });
        }
        if (config.enabled) {
          // Owner first (R3 S4, fixed 6/12): the gate answer says which condition is missing and whether the OpenRouter key
          // is set, which nobody else may learn.
          const { data: currentConfig, error: ownerError } = await server.rpc("mcy_ai_get_owner_config", { p_actor_id: identity.user.id });
          if (ownerError || !currentConfig) return json(403, { error: "owner_access_required" });
          const gateEnvironment = {
            supabaseUrl: dependencies.env("SUPABASE_URL"),
            allowedProjectUrls: dependencies.env(AI_PROJECT_URLS_ENV),
            stagingEnabled: dependencies.env("MCY_AI_ENABLE_STAGING"),
            spendControlApproved: dependencies.env("MCY_AI_SPEND_CONTROL_APPROVED"),
            providerApiKey: dependencies.env("OPENROUTER_API_KEY"),
          };
          if (!aiSpendGateOpen(gateEnvironment)) {
            return json(409, { error: "ai_staging_gate_closed", provider: "openrouter", gate: aiSpendGateStatus(gateEnvironment) });
          }
          if (Number((currentConfig as Record<string, unknown>).version_no) !== config.version_no) {
            return json(409, { error: "configuration_conflict" });
          }
          let availableModels: Array<{ id: string }>;
          try {
            availableModels = await dependencies.readModels(dependencies.env("OPENROUTER_API_KEY") ?? "");
          } catch {
            return json(503, { error: "model_catalog_unavailable" });
          }
          if (!availableModels.some(item => item.id === config.model_id)) {
            return json(400, { error: "unsupported_model" });
          }
        }
        const { data: saved, error } = await server.rpc("mcy_ai_save_owner_config", {
          p_actor_id: identity.user.id,
          p_expected_version: config.version_no,
          p_enabled: config.enabled,
          p_model_id: config.model_id,
          p_system_prompt: config.system_prompt,
          p_temperature: config.temperature,
          p_max_output_tokens: config.max_output_tokens,
          p_per_user_daily_limit: config.per_user_daily_limit,
          p_global_daily_limit: config.global_daily_limit,
        });
        if (error || !saved) {
          // A real serialization failure is infrastructure, not a business conflict.
          // Never retry here or infer a 409 from its potentially overlapping message.
          if (error?.code === "40001") return json(503, { error: "owner_service_unavailable" });
          if (error?.code === "PT409" || (!error?.code && error?.message?.includes("changed; reload"))) {
            return json(409, { error: "configuration_conflict" });
          }
          if (error?.code === "42501" || (!error?.code && error?.message?.includes("Owner role"))) {
            return json(403, { error: "owner_access_required" });
          }
          return json(400, { error: "configuration_rejected" });
        }
        return json(200, { config: saved });
      }

      return json(400, { error: "unsupported_action" });
    } catch {
      return json(503, { error: "owner_service_unavailable" });
    }
  };
}
