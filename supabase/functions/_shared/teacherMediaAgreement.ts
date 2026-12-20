// Teacher media agreement actions of the teacher control plane (plan plans/active/2026-12-20-teacher-media-agreement.md, step 3;
// API in section 14). Called by teacherControlPlane.ts AFTER the JWT check, the project gate and the B10 staff-MFA aal2 gate, so an
// active teacher or the Owner needs aal2 here; an invitee holds no staff role yet and passes the gate, exactly as for accept_invite.
// The database decides who may act (migration 20261221100000_teacher_media_agreement.sql); this file only validates the request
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

async function emailHash(context: TeacherAgreementContext): Promise<string | null | AgreementReply> {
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

  const hash = await emailHash(context);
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
