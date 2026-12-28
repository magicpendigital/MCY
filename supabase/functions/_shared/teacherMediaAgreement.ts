// Teacher media agreement actions of the teacher control plane (plan plans/active/2026-12-20-teacher-media-agreement.md, step 3;
// API in section 14). Called by teacherControlPlane.ts AFTER the JWT check, the project gate and the B10 staff-MFA aal2 gate, so an
// active teacher or the Owner needs aal2 here; an invitee holds no staff role yet and passes the gate, exactly as for accept_invite.
// The database decides who may act (migration 20261222024433_teacher_media_agreement.sql); this file only validates the request
// shape, computes the address hash from the verified token (never from the body), refuses answers that do not match the shared
// contract, and checks that the database's current text is the text this build shows (else 503 agreement_text_unavailable, so a
// screen never records consent to a text it did not display). An agreement also sends this build's text hash, and the database
// refuses it (409 agreement_text_changed) before writing when its current text has another hash. A withdrawal never depends on the
// build's text: it is sent whatever version the screen names, and its answer is not refused when the texts differ.
import {
  isTeacherAgreementList,
  isTeacherAgreementState,
  TEACHER_AGREEMENT_SOURCES,
  TEACHER_MEDIA_AGREEMENT_TEXT_HASH,
  TEACHER_MEDIA_AGREEMENT_VERSION,
  type TeacherAgreementState,
} from "./teacherMediaAgreementContract.ts";

export const TEACHER_AGREEMENT_ACTIONS = ["get_agreement_status", "record_agreement", "withdraw_agreement", "list_agreement_status"] as const;

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
export type AgreementReply = { status: number; body: Record<string, unknown> };

export type TeacherAgreementContext = {
  actorId: string;
  /** Lower-cased email of the verified token, or null when it is not a usable address. */
  email: string | null;
  env(name: string): string | undefined;
  hashInviteEmail(email: string, secret: string): Promise<string>;
  rpc(name: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VERSION_PATTERN = /^teacher-media-[0-9]{1,3}\.[0-9]{1,3}$/;

const reply = (status: number, body: Record<string, unknown>): AgreementReply => ({ status, body });
const unavailable = () => reply(503, { error: "teacher_service_unavailable" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Maps a database refusal of an agreement RPC; `forbidden` is the 403 code for this action. */
function mapAgreementFailure(error: { code?: string; message?: string }, forbidden: string): AgreementReply {
  if (error.code === "22023") return reply(400, { error: "invalid_agreement" });
  if (error.code === "42501") return reply(403, { error: forbidden });
  if (error.code === "PT409" && error.message === "agreement_version_stale") return reply(409, { error: "agreement_version_stale" });
  if (error.code === "PT409" && error.message === "agreement_withdraw_required") return reply(409, { error: "agreement_withdraw_required" });
  if (error.code === "PT409" && error.message === "agreement_text_changed") return reply(409, { error: "agreement_text_changed" });
  return unavailable();
}

/** The database's current text must be the one this build displays. */
function matchesBuild(state: { current_version: string; current_text_hash: string }): boolean {
  return state.current_version === TEACHER_MEDIA_AGREEMENT_VERSION && state.current_text_hash === TEACHER_MEDIA_AGREEMENT_TEXT_HASH;
}

function checkedState(data: unknown): AgreementReply | TeacherAgreementState {
  if (!isTeacherAgreementState(data)) return unavailable();
  if (!matchesBuild(data)) return reply(503, { error: "agreement_text_unavailable" });
  return data;
}

/** The caller's invite-address hash from the verified token (null when the token has no usable address); 503 without the secret. */
export async function agreementEmailHash(context: TeacherAgreementContext): Promise<string | null | AgreementReply> {
  const secret = context.env("MCY_TEACHER_INVITE_HASH_SECRET");
  if (!secret || secret.length < 32) return unavailable();
  return context.email ? await context.hashInviteEmail(context.email, secret) : null;
}

function writeFields(body: Record<string, unknown>): { version: string; source: string; requestId: string } | null {
  const { version_id: version, source, request_id: requestId } = body;
  if (typeof version !== "string" || !VERSION_PATTERN.test(version)) return null;
  if (typeof source !== "string" || (TEACHER_AGREEMENT_SOURCES as readonly string[]).indexOf(source) < 0) return null;
  if (typeof requestId !== "string" || !UUID_PATTERN.test(requestId)) return null;
  return { version, source, requestId: requestId.toLowerCase() };
}

/** Answers one agreement action, or null when `action` is not one of them. */
export async function handleTeacherAgreementAction(action: string, body: Record<string, unknown>, context: TeacherAgreementContext): Promise<AgreementReply | null> {
  if ((TEACHER_AGREEMENT_ACTIONS as readonly string[]).indexOf(action) < 0) return null;

  if (action === "list_agreement_status") {
    const { data, error } = await context.rpc("mcy_teacher_agreement_list", { p_actor_id: context.actorId });
    if (error) return mapAgreementFailure(error, "owner_access_required");
    if (!isTeacherAgreementList(data)) return unavailable();
    if (!matchesBuild(data)) return reply(503, { error: "agreement_text_unavailable" });
    return reply(200, { agreements: data });
  }

  const hash = await agreementEmailHash(context);
  if (isRecord(hash)) return hash;

  if (action === "get_agreement_status") {
    const { data, error } = await context.rpc("mcy_teacher_agreement_status", { p_actor_id: context.actorId, p_email_hash: hash });
    if (error) return mapAgreementFailure(error, "workspace_access_required");
    const state = checkedState(data);
    return "body" in state ? state : reply(200, { agreement: state });
  }

  // record_agreement { version_id, part_a: true, part_b, source, request_id }
  // withdraw_agreement { version_id, part: "a" | "b", source, request_id } — "a" also withdraws B (Owner Q4).
  const fields = writeFields(body);
  let partA: boolean;
  let partB: boolean;
  if (action === "record_agreement") {
    if (!fields || body.part_a !== true || typeof body.part_b !== "boolean") return reply(400, { error: "invalid_agreement" });
    partA = true;
    partB = body.part_b;
  } else {
    if (!fields || (body.part !== "a" && body.part !== "b")) return reply(400, { error: "invalid_agreement" });
    partA = body.part === "a";
    partB = true;
  }
  const agreeing = action === "record_agreement";
  // A screen built for another text version must reload before it can agree; a withdrawal is never held back by the text.
  if (agreeing && fields.version !== TEACHER_MEDIA_AGREEMENT_VERSION) return reply(409, { error: "agreement_version_stale" });
  const { data, error } = await context.rpc("mcy_teacher_agreement_record", {
    p_actor_id: context.actorId,
    p_email_hash: hash,
    p_event: agreeing ? "agree" : "withdraw",
    p_version_id: fields.version,
    p_text_hash: TEACHER_MEDIA_AGREEMENT_TEXT_HASH,
    p_part_a: partA,
    p_part_b: partB,
    p_source: fields.source,
    p_request_id: fields.requestId,
  });
  if (error) return mapAgreementFailure(error, "workspace_access_required");
  if (!isRecord(data) || typeof data.changed !== "boolean" || Object.keys(data).length !== 2) return unavailable();
  if (!agreeing) {
    // The withdrawal is written; report it even when the database's current text is not this build's.
    if (!isTeacherAgreementState(data.agreement)) return unavailable();
    return reply(200, { changed: data.changed, agreement: data.agreement });
  }
  const state = checkedState(data.agreement);
  return "body" in state ? state : reply(200, { changed: data.changed, agreement: state });
}

/** accept_invite: the activation gate's refusal (switch ON, part A of the current version missing) gets its own 409 code. */
export function isMediaAgreementRequired(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "PT409" && error.message === "teacher_media_agreement_required";
}

// ---- The write guard (Owner 21/12; plan sections 14-15) ------------------------------------------------------------------------
// One shared check for every write that creates or publishes content carrying a teacher's name, likeness or voice. The database
// decides (public.mcy_teacher_agreement_require): switch OFF answers 'off' as its first statement, with no other read and no lock;
// switch ON refuses PT409 media_agreement_required unless the teacher concerned holds part A of the current version. It is enforced
// here, at the Edge, because the write RPCs are spread over many applied migrations and are EXECUTE service_role only (the Edge is
// their only caller). Each control plane wraps its service client with guardMediaAgreement() right after the B10 MFA gate: the check
// runs lazily, just before the action's FIRST database call, so a request its handler refuses as invalid still makes no call at all,
// and once refused or unavailable no further call of that request reaches the database. Reads, deletes and withdrawals are not in
// the list and pass untouched. Fails closed: any answer other than off / agreed / not_applicable is unavailable (503), so the
// migration must be applied before an Edge build carrying this guard is deployed.

/** Writes of the caller's own content (the teacher concerned is the caller when they are an active teacher). */
const SELF_WRITES = new Set([
  "save_draft", // teacher-control-plane: compose / save a lesson draft
  "save_content", "submit_content", // owner-control-plane content workspace: save a version, submit it for review
  "create_reading_unit", // the same workspace: a teacher's new reading lesson (discard_draft is a removal and stays unguarded)
  "reading_image_begin", "reading_image_finish", // a picture inside the teacher's own reading lesson (may show the teacher's own likeness)
  "profile_save", "profile_submit", "profile_save_send", // "Hồ sơ của tôi" (read-only without part A, Owner 21/12)
  "portrait_begin", "portrait_finish", "certificate_begin", "certificate_finish",
  "certificate_redacted_begin", "certificate_redacted_finish",
  "live_session_save", // live class create / edit
  "live_proposal_save", // class proposal (owner-control-plane staff op and teacher-collaboration)
]);
const GUARD_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUARD_ITEM = /^[a-z0-9_-]{1,80}$/;

export type MediaAgreementTarget = { subjectId: string | null; itemId: string | null };

/** Which guarded write this is, or null when the action is not guarded (reads, deletes, withdrawals, hiding, declining). */
export function mediaAgreementTarget(action: string, payload: Record<string, unknown>): MediaAgreementTarget | null {
  if (SELF_WRITES.has(action)) return { subjectId: null, itemId: null };
  // Showing a certificate publicly is a self write; hiding it is a withdrawal.
  if (action === "certificate_public_set") return payload.show === true ? { subjectId: null, itemId: null } : null;
  // The Owner publishing a lesson: the teacher concerned is the item's author (MCY content is not_applicable in the database).
  if (action === "set_visibility") {
    return payload.visible === true && typeof payload.itemId === "string" && GUARD_ITEM.test(payload.itemId)
      ? { subjectId: null, itemId: payload.itemId } : null;
  }
  // The Owner approving a lesson version (it then reaches learners through the published snapshot).
  if (action === "review_content") {
    return payload.decision === "approved" && typeof payload.itemId === "string" && GUARD_ITEM.test(payload.itemId)
      ? { subjectId: null, itemId: payload.itemId } : null;
  }
  // The Owner approving / publishing a teacher's profile, portrait or public certificate.
  const teacher = typeof payload.teacherId === "string" && GUARD_UUID.test(payload.teacherId) ? payload.teacherId.toLowerCase() : null;
  if (!teacher) return null;
  if ((action === "owner_profile_decide" || action === "owner_portrait_decide") && payload.decision === "approved") return { subjectId: teacher, itemId: null };
  if (action === "owner_portrait_publish") return { subjectId: teacher, itemId: null };
  if (action === "owner_certificate_public_decide" && payload.allow === true) return { subjectId: teacher, itemId: null };
  return null;
}

/**
 * The Edge half of the switch. The guard is asked only when this deploy-time variable is "true"; unset, every action runs exactly as
 * before (no extra call). Rollout order (plan section 14): apply the migration, deploy the Edge, set this variable to "true" (the
 * database then answers 'off' while its switch is off: one extra read, same replies), and only then turn the database switch on.
 * The database switch is the one the Owner turns; the variable only says the Edge build carrying the guard is live.
 */
export const MEDIA_AGREEMENT_GUARD_ENV = "MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED";
export function mediaAgreementGuardEnabled(env: (name: string) => string | undefined): boolean {
  return env(MEDIA_AGREEMENT_GUARD_ENV) === "true";
}

export type MediaAgreementOutcome = "ok" | "required" | "unavailable";
type GuardRpc = (name: string, args: Record<string, unknown>) => PromiseLike<RpcResult>;

/** Asks the database once. 'ok' for off / agreed / not_applicable; 'required' for PT409 media_agreement_required. */
export async function requireMediaAgreement(target: MediaAgreementTarget, actorId: string, rpc: GuardRpc): Promise<MediaAgreementOutcome> {
  try {
    const { data, error } = await rpc("mcy_teacher_agreement_require", { p_actor_id: actorId, p_subject_id: target.subjectId, p_item_id: target.itemId });
    if (error) return error.code === "PT409" && error.message === "media_agreement_required" ? "required" : "unavailable";
    return data === "off" || data === "agreed" || data === "not_applicable" ? "ok" : "unavailable";
  } catch {
    return "unavailable";
  }
}

/** The refusal every control plane answers when the guard says 'required'. */
export const MEDIA_AGREEMENT_REQUIRED_BODY = { error: "media_agreement_required" } as const;

export type MediaAgreementGuard<S> = {
  /** The service client to hand to the action: its rpc() runs the guard once before the action's first database call. */
  server: S;
  /** After the action: 'required' or 'unavailable' when the guard stopped it (the plane then answers 409 / its own 503). */
  outcome(): MediaAgreementOutcome;
};

/**
 * Wraps a service client for one request. For an unguarded action, or with the Edge variable unset, it returns the client itself. For a guarded one, the first rpc()
 * call asks mcy_teacher_agreement_require; on 'ok' that call and every later one go through unchanged; otherwise the call (and every
 * later one) answers a PT409 / unavailable error without reaching the database, and outcome() tells the plane to override the reply.
 */
export function guardMediaAgreement<S extends { rpc: GuardRpc }>(server: S, action: string, payload: Record<string, unknown>, actorId: string,
  env: (name: string) => string | undefined): MediaAgreementGuard<S> {
  const target = mediaAgreementGuardEnabled(env) ? mediaAgreementTarget(action, payload) : null;
  if (!target) return { server, outcome: () => "ok" };
  let pending: Promise<MediaAgreementOutcome> | null = null;
  let result: MediaAgreementOutcome = "ok";
  const rpc: GuardRpc = async (name, args) => {
    pending ??= requireMediaAgreement(target, actorId, (n, a) => server.rpc(n, a)).then(answer => (result = answer));
    const answer = await pending;
    if (answer === "required") return { data: null, error: { code: "PT409", message: "media_agreement_required" } };
    if (answer === "unavailable") return { data: null, error: { code: "PGRST000", message: "media_agreement_unavailable" } };
    return server.rpc(name, args);
  };
  const wrapped = new Proxy(server, {
    get(target_, property) {
      if (property === "rpc") return rpc;
      const value = Reflect.get(target_, property, target_);
      return typeof value === "function" ? value.bind(target_) : value;
    },
  });
  return { server: wrapped, outcome: () => result };
}
