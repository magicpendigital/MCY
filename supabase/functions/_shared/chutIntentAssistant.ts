import { containsDirectIdentifiers } from "./aiPrivacy.ts";
import { containsUnsafeMedicalAdvice } from "./aiSafety.ts";
import { CHUT_INTENT_MAX_CHARS, canonicalChutText, scanChutStop, stripChutInvisible, type ChutStopKind } from "./chutIntentText.ts";
import { CHUT_INTENT_CONTRACT, CHUT_INTENT_SCHEMA, CHUT_INTENT_SCHEMA_NAME, CHUT_INTENT_SYSTEM, coerceChutIntentOutput, type ChutIntentOutput } from "./chutIntentOutput.ts";
import { parseFreeTextConsentRow, type FreeTextConsent } from "./aiFreeTextConsent.ts";
import { turnLimits, type AiTurnLimits } from "./aiFailover.ts";
import { earlyAccessAiMember } from "./earlyAccessGate.ts";
import { AI_CONSENT_VERSION, AI_STAGING_SUPABASE_URL, AI_UUID, aiGateOpen, aiJson as json, aiPreflight, beginAiTurn, closeAiTurn, cohortContains, finishAiTurn, newAiTurn, readAiAdmissionState, runAiAttempts, type AiAssistantClients, type AiAssistantDependencies } from "./practiceAssistant.ts";

// Chút layer 3b (plans/active/2026-12-05-ai-s9-layer3b.md): ONE short sentence, sent only when the device's layer 3a asked
// again (clarify), is mapped by a model to closed enum values. Wire contract "chut-intent-1" on mcy-ai-assistant.
//
// What leaves the server: the fixed system text and the sentence alone (no actor id, identity, history, email, name,
// catalogue or earlier turn), with a strict enum-only schema. What comes back to the learner: enum values only, never the
// model's text and never the sentence. The sentence is in no RPC argument, usage row, error code, response or log.
//
// Order. Before identity: shape and the CHUT_INTENT_MAX_CHARS limit (1 000 characters, chutIntentText.ts) (400; an over-limit sentence that holds a stop phrase is not refused
// but answered with the fixed stop at the screen step below). Then identity (401), pilot cohort and spend gate (404),
// then the server's own screen, which never trusts the client's 3a: a stop phrase or a medical question gets a fixed
// sentence key (200 safety_stop) with no RPC at all (no hold, no usage turn); direct identifiers are refused (400).
// Only then: the Owner's switch and ai_processing consent, the separate ai_free_text consent (granted, current text),
// begin_request (daily/burst limits, duplicate ids), per-attempt budget holds with failover (practiceAssistant.ts), the
// answer coerced to the enum, and switch, consents, gate and identity read again before anything is shown.

export { CHUT_INTENT_MAX_CHARS };
/** Fixed sentence keys for the stop answer. The copy itself is not written here (Owner open item: approved copy). */
export const CHUT_STOP_MESSAGE_KEYS: Readonly<Record<ChutStopKind, string>> = { medical: "chut.stop.medical", self_harm: "chut.stop.self_harm" };
const BODY_KEYS = ["action", "contract", "requestId", "text"];

type Dependencies = AiAssistantDependencies & { clock?(): number; turnLimits?: Partial<AiTurnLimits> };
type Server = AiAssistantClients["server"];

/** The sentence as it may leave the server: invisible/control characters removed, composed (NFC), trimmed. */
export function chutIntentSentence(text: string): string {
  return stripChutInvisible(text).normalize("NFC").trim();
}

/** The server's own screen of the sentence. null = may go on to admission; otherwise the stop kind or a refusal code. */
export function screenChutIntentText(text: string): { stop: ChutStopKind } | { refuse: "message_contains_identifiers" } | null {
  const stop = scanChutStop(text);
  if (stop) return { stop };
  const sentence = chutIntentSentence(text);
  // A question about a diagnosis or a treatment is never sent; it gets the same fixed medical answer.
  if (containsUnsafeMedicalAdvice(sentence) || containsUnsafeMedicalAdvice(canonicalChutText(text, " "))) return { stop: "medical" };
  if (containsDirectIdentifiers(sentence) || containsDirectIdentifiers(stripChutInvisible(text, " ").normalize("NFC"))) return { refuse: "message_contains_identifiers" };
  return null;
}

async function readFreeTextConsent(server: Server, actor: string): Promise<FreeTextConsent | null> {
  try {
    const { data, error } = await server.rpc("mcy_ai_read_free_text_consent_state", { p_actor_id: actor });
    return error ? null : parseFreeTextConsentRow(data);
  } catch { return null; }
}

export function createChutIntentHandler(d: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return aiPreflight();
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (d.env("SUPABASE_URL")?.replace(/\/$/, "") !== AI_STAGING_SUPABASE_URL) return json(404, { error: "ai_temporarily_unavailable" });
    const authorization = request.headers.get("Authorization") ?? "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    // Guests are chip-only: no account, no free text.
    if (!token) return json(401, { error: "authentication_required" });
    const clock = d.clock ?? Date.now;
    const limits = turnLimits(d.turnLimits);
    const arrivedAt = clock();
    const remaining = () => limits.turnDeadlineMs - (clock() - arrivedAt);
    const turn = newAiTurn();
    let server: Server | null = null;
    try {
      let raw: unknown;
      try { raw = await d.readJson(request, 8192); }
      catch (e) { return json(d.isBodyTooLarge(e) ? 413 : d.isBodyTimeout(e) ? 408 : 400, { error: "invalid_request" }); }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json(400, { error: "invalid_request" });
      const body = raw as Record<string, unknown>;
      if (body.contract !== CHUT_INTENT_CONTRACT || Object.keys(body).some(key => !BODY_KEYS.includes(key))) return json(400, { error: "invalid_request" });
      const action = body.action;
      const interpret = action === "interpret";
      if (action === "capability") { if (body.text !== undefined || body.requestId !== undefined) return json(400, { error: "invalid_request" }); }
      else if (!interpret || typeof body.requestId !== "string" || !AI_UUID.test(body.requestId) || typeof body.text !== "string") return json(400, { error: "invalid_request" });
      const text = interpret ? body.text as string : "";
      // For an over-limit sentence the linear stop scan runs first (the body is already bounded to 8192 bytes), so one that holds a
      // stop phrase still gets the fixed stop answer below, never a bare 400. The limit is counted after NFC (decomposed typing
      // is not penalised), before any identity, consent or quota work; an over-limit sentence without a stop phrase is refused here.
      const overLimitStop = interpret && text.normalize("NFC").length > CHUT_INTENT_MAX_CHARS ? scanChutStop(text) : null;
      if (interpret && !overLimitStop && (text.normalize("NFC").length > CHUT_INTENT_MAX_CHARS || chutIntentSentence(text) === "")) return json(400, { error: "invalid_request" });

      const clients = d.clients(authorization);
      server = clients.server;
      const identity = await clients.user.auth.getUser(token);
      if (identity.error || !identity.data.user?.id || !identity.data.user.email_confirmed_at) return json(401, { error: "authentication_required" });
      const actor = identity.data.user.id;
      turn.actor = actor;
      const gate = () => aiGateOpen(d.env);
      if (!gate() || !(cohortContains(d.env("MCY_AI_PILOT_ACTORS"), actor) || await earlyAccessAiMember(d.env, clients.server, actor))) return interpret ? json(404, { error: "ai_temporarily_unavailable" }) : json(200, { contract: CHUT_INTENT_CONTRACT, available: false, reason: "disabled" });

      if (!interpret) {
        // Available only when the switch is on AND this learner's free-text consent state is knowable (the draft migration
        // is applied). Whether to ask for consent is the client's to read; this opens nothing.
        const state = await readAiAdmissionState(clients.server, actor);
        const freeText = state ? await readFreeTextConsent(clients.server, actor) : null;
        return json(200, { contract: CHUT_INTENT_CONTRACT, available: Boolean(state?.enabled && freeText), reason: !state ? "not_ready" : !state.enabled ? "disabled" : !freeText ? "not_ready" : "ready", consentRequired: !state?.consent_current, consentPolicyVersion: AI_CONSENT_VERSION, freeTextConsent: freeText });
      }

      // The server's own screen, before any RPC: a stop or a medical question is answered with a fixed key, nothing held or counted.
      const screened = overLimitStop ? { stop: overLimitStop } : screenChutIntentText(text);
      if (screened && "stop" in screened) return json(200, { contract: CHUT_INTENT_CONTRACT, status: "safety_stop", stopKind: screened.stop, messageKey: CHUT_STOP_MESSAGE_KEYS[screened.stop] });
      if (screened) return json(400, { error: screened.refuse });

      const state = await readAiAdmissionState(clients.server, actor);
      if (!state?.enabled) return json(503, { error: "ai_temporarily_unavailable" });
      if (!state.consent_current) return json(403, { error: "current_ai_consent_required" });
      const freeTextGranted = async () => (await readFreeTextConsent(clients.server, actor))?.state === "granted";
      const freeText = await readFreeTextConsent(clients.server, actor);
      if (!freeText) return json(503, { error: "ai_temporarily_unavailable" });
      if (freeText.state !== "granted") return json(403, { error: "ai_free_text_consent_required" });

      const requestId = body.requestId as string;
      turn.requestId = requestId;
      const begun = await beginAiTurn(clients.server, turn, state);
      if ("response" in begun) return begun.response;
      const config = begun.config;
      const { answer, contextChanged } = await runAiAttempts<ChutIntentOutput>({
        d, server: clients.server, turn, config, limits, remaining, aborted: () => request.signal?.aborted === true,
        system: CHUT_INTENT_SYSTEM, user: chutIntentSentence(text), schemaName: CHUT_INTENT_SCHEMA_NAME, schema: CHUT_INTENT_SCHEMA,
        parse: coerceChutIntentOutput,
        admissionOpen: async () => {
          const fresh = await readAiAdmissionState(clients.server, actor);
          return Boolean(fresh?.enabled && fresh.consent_current && fresh.version_no === config.version_no && gate() && await freeTextGranted());
        },
      });
      if (contextChanged) return json(409, { error: "ai_context_changed" });
      if (!answer) return json(503, { error: "ai_temporarily_unavailable" });
      turn.failure = "request_failed";
      const after = await readAiAdmissionState(clients.server, actor);
      const identityAfter = await clients.user.auth.getUser(token);
      if (!after?.enabled || !after.consent_current || after.version_no !== config.version_no || !gate() || !await freeTextGranted() || identityAfter.error || identityAfter.data.user?.id !== actor) { turn.failure = "admission_changed"; return json(409, { error: "ai_context_changed" }); }
      if (!await finishAiTurn(clients.server, turn)) return json(503, { error: "ai_temporarily_unavailable" });
      return json(200, { contract: CHUT_INTENT_CONTRACT, status: "answered", requestId, result: answer, ranker: "ai" });
    } catch { return json(503, { error: "ai_temporarily_unavailable" }); }
    finally { await closeAiTurn(server, turn); }
  };
}

/**
 * mcy-ai-assistant entry: reads the body once (bounded), then hands the same request to the Chút 3b handler when the body
 * names contract "chut-intent-1", otherwise to the practice handler exactly as before (contracts v1/v2). A read failure is
 * replayed to the practice handler, so its order of checks (auth before body errors) is unchanged.
 */
export function createAiAssistantRouter<P extends AiAssistantDependencies>(d: P, practice: (d: P) => (request: Request) => Promise<Response>, chut: (d: P) => (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") return practice(d)(request);
    let raw: unknown, failed = false, failure: unknown;
    try { raw = await d.readJson(request, 8192); } catch (e) { failed = true; failure = e; }
    const replay: P = { ...d, readJson: async () => { if (failed) throw failure; return raw; } };
    const isChut = !failed && Boolean(raw) && typeof raw === "object" && !Array.isArray(raw) && (raw as Record<string, unknown>).contract === CHUT_INTENT_CONTRACT;
    return (isChut ? chut(replay) : practice(replay))(request);
  };
}
