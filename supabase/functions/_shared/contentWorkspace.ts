import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { reviewChecks } from "./contentReviewContract.ts";
import { authorableKinds, readingEditProblem, validDisplayConfig, validPayload, validNewReadingUnit, contentByteLimit, hasLinkOrTag, newReadingBytes, storedBytes } from "./contentWorkspaceContract.ts";
import { readingImageLimits, resolvedImages, teacherImageEntries, validReadingImages, withImages, withoutTeacherImages, imageEntry, type ReadingImageInput } from "./readingImageContract.ts";
import { readingUnitCandidates } from "./readingUnitCandidates.ts";
import { videoCatalogItems } from "./videoCatalogCandidates.ts";
import { publishSnapshotConverging, republishSnapshot, type SnapshotSource } from "./contentPublication.ts";
import { CHUT_SEQUENCE_VERSIONS, CHUT_SEQUENCES, chutSequenceSeconds, isLayer2Meta } from "./layer2Catalog.ts";

// Versioned content store (phase 1 of the content workspace). Every action is a thin, validated call to a service-only RPC
// that re-checks the verified Owner or active-teacher actor; nothing here approves or publishes anything.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const actions = ["list_content", "read_content", "save_content", "submit_content", "review_content", "import_catalog", "read_display", "save_display", "set_visibility", "sync_content_snapshot", "read_author_notes", "save_author_note", "read_tracking", "share_set", "share_read", "shared_list", "share_note", "legacy_lessons", "teacher_roster", "read_expert_review", "set_expert_review", "read_ai_catalog", "set_ai_catalog", "read_chut_pool", "set_chut_pool", "set_chut_pool_global", "reading_new_state", "create_reading_unit", "discard_draft", "delete_unshown_content"];
const allowedKeys: Record<string, string[]> = {
  list_content: ["action"],
  read_content: ["action", "itemId", "seq"],
  save_content: ["action", "itemId", "kind", "title", "payload", "expectedSeq", "images"],
  submit_content: ["action", "itemId", "expectedSeq"],
  review_content: ["action", "itemId", "seq", "expectedRevision", "decision", "qualification", "reviewBasis", "rightsBasis", "checklist"],
  import_catalog: ["action"],
  read_display: ["action"],
  save_display: ["action", "expectedVersion", "config"],
  set_visibility: ["action", "itemId", "seq", "visible", "deferSnapshot"],
  sync_content_snapshot: ["action"],
  read_author_notes: ["action", "itemId"],
  save_author_note: ["action", "itemId", "seq", "note"],
  read_tracking: ["action"],
  share_set: ["action", "itemId", "reviewerId", "active", "expiresInDays"],
  share_read: ["action", "itemId"],
  shared_list: ["action"],
  share_note: ["action", "itemId", "seq", "note"],
  legacy_lessons: ["action"],
  teacher_roster: ["action"],
  read_expert_review: ["action", "itemId"],
  set_expert_review: ["action", "itemId", "seq", "reviewed", "expertName"],
  read_ai_catalog: ["action"],
  set_ai_catalog: ["action", "kind", "itemId", "seq", "eligible", "meta"],
  read_chut_pool: ["action"],
  set_chut_pool: ["action", "itemId", "seq", "enabled"],
  set_chut_pool_global: ["action", "enabled"],
  reading_new_state: ["action"],
  create_reading_unit: ["action", "title", "payload", "requestId"],
  discard_draft: ["action", "itemId", "expectedSeq"],
  delete_unshown_content: ["action", "itemId"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const itemId = /^[a-z0-9_-]{1,80}$/;
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const natural = (v: unknown, min: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= 1_000_000;
const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length >= 10 && v.length <= max;

// Database messages that are safe to name to the caller; anything else is reported as an uncertain result.
const forbiddenMessages: Record<string, string> = {
  owner_access_required: "owner_access_required",
  content_kind_not_allowed: "content_kind_not_allowed",
  teacher_content_is_reviewed_not_edited: "teacher_content_is_reviewed_not_edited",
  self_review_not_allowed: "self_review_not_allowed",
  active_teacher_required: "active_teacher_required",
  reading_create_disabled: "reading_create_disabled",
};
function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code;
  if (code === "PT409") return { status: 409, body: { error: error?.message === "display_conflict" || error?.message === "content_was_shown" ? error.message : "content_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: error?.message === "reading_unit_limit_reached" ? "reading_unit_limit_reached" : "content_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbiddenMessages[error?.message ?? ""] ?? "content_access_required" } };
  if (code === "22023") {
    const m = error?.message;
    if (m === "content_not_submitted" || m === "draft_already_sent") return { status: 409, body: { error: m } };
    if (m === "content_item_not_found") return { status: 404, body: { error: "content_item_not_found" } };
    if (m === "review_checks_incomplete") return { status: 400, body: { error: "review_checks_incomplete" } };
    if (m === "content_not_approved" || m === "labels_incomplete" || m === "editors_choice_not_shown" || m === "expert_review_not_applicable" || m === "duration_unknown") return { status: 409, body: { error: m } };
    if (m === "invalid_display_config" || m === "invalid_visibility" || m === "invalid_note" || m === "invalid_share" || m === "invalid_expert_review" || m === "invalid_ai_catalog_entry" || m === "invalid_chut_pool_entry" || m === "duration_mismatch") return { status: 400, body: { error: m } };
    return { status: 400, body: { error: "invalid_content" } };
  }
  return { status: 503, body: { error: "content_result_uncertain" } };
}

// Rebuilds the public snapshot from the database. The action that changed what is shown has already succeeded; if publishing fails
// the response says so (snapshotSynced: false) and the Owner can repeat it with sync_content_snapshot.
function publishSnapshot(actor: string, server: Server): Promise<boolean | undefined> {
  return republishSnapshot(server as unknown as Parameters<typeof republishSnapshot>[0], "mcy_content_snapshot", actor);
}

export async function handleContentWorkspace(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  if (typeof payload.action !== "string" || !actions.includes(payload.action)) return null;
  const action = payload.action;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };

  // Sharing (Owner 28/11, option A): the Owner invites an active teacher to view and comment on one MCY lesson or course.
  // Comment only: no review decision, no edit right, and the Owner's own decision is never touched. The RPCs re-check every actor.
  if (action === "share_set") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || typeof payload.reviewerId !== "string" || !uuid.test(payload.reviewerId)
      || typeof payload.active !== "boolean" || !natural(payload.expiresInDays, 1) || (payload.expiresInDays as number) > 30) return { status: 400, body: { error: "invalid_share" } };
    const { data, error } = await server.rpc("mcy_content_share_set", { p_actor_id: actor, p_item_id: payload.itemId, p_reviewer_id: payload.reviewerId, p_active: payload.active, p_expires_in_days: payload.expiresInDays });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }
  if (action === "share_read") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_share_read", { p_actor_id: actor, p_item_id: payload.itemId });
    return error || !plain(data) ? failure(error) : { status: 200, body: data };
  }
  if (action === "shared_list") {
    const { data, error } = await server.rpc("mcy_content_shared_list", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { items: data.items } };
  }
  if (action === "share_note") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || typeof payload.note !== "string" || payload.note.trim().length < 1 || payload.note.length > 1000) return { status: 400, body: { error: "invalid_note" } };
    const { data, error } = await server.rpc("mcy_content_share_note", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_note: payload.note.trim() });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }
  // Standardising (Owner 28/11): MCY video lessons whose latest version has no areas yet. The Owner then saves new versions in the hub.
  if (action === "legacy_lessons") {
    const { data, error } = await server.rpc("mcy_content_legacy_lessons", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { items: data.items } };
  }

  // W2 (Owner 28/11, Q5): the Owner's "Giảng viên" tab. Masked emails and counts only; the RPC re-checks the Owner.
  if (action === "teacher_roster") {
    const { data, error } = await server.rpc("mcy_owner_teacher_roster", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.teachers) || !Array.isArray(data.invites) ? failure(error) : { status: 200, body: { teachers: data.teachers, invites: data.invites } };
  }

  // T1 (W1): the version learners may see, review history and the courses that hold each own item; the RPC re-checks the actor.
  if (action === "read_tracking") {
    const { data, error } = await server.rpc("mcy_content_tracking", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { items: data.items } };
  }

  if (action === "list_content") {
    const { data, error } = await server.rpc("mcy_content_list", { p_actor_id: actor });
    return error || !plain(data) ? failure(error) : { status: 200, body: { ...data, published: false } };
  }

  if (action === "read_content") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || (payload.seq !== undefined && !natural(payload.seq, 1))) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_read_version", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq ?? null });
    return error || !plain(data) ? failure(error) : { status: 200, body: { version: data, published: false } };
  }

  // A teacher writes a new reading lesson, or drops drafts that were never sent (boards BD-5/BD-6). The database re-checks who may.
  if (action === "reading_new_state") {
    const { data, error } = await server.rpc("mcy_reading_create_state", { p_actor_id: actor });
    return error || !plain(data) || typeof data.allowed !== "boolean" ? failure(error) : { status: 200, body: data };
  }
  if (action === "create_reading_unit") {
    if (typeof payload.title !== "string" || payload.title.trim().length < 1 || payload.title.length > 200 || typeof payload.requestId !== "string" || !uuid.test(payload.requestId)
      || hasLinkOrTag(payload.title) || !validNewReadingUnit(payload.payload) || JSON.stringify(payload.payload).length > 20000
      || newReadingBytes(payload.payload as Record<string, unknown>, payload.title.trim()) > contentByteLimit) return { status: 400, body: { error: "invalid_content" } };
    const { data, error } = await server.rpc("mcy_reading_unit_create", { p_actor_id: actor, p_title: payload.title.trim(), p_payload: payload.payload, p_request_id: payload.requestId });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data, published: false } };
  }
  if (action === "discard_draft") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.expectedSeq, 1)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_discard_draft", { p_actor_id: actor, p_item_id: payload.itemId, p_expected_seq: payload.expectedSeq });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }
  if (action === "delete_unshown_content") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_delete_unshown", { p_actor_id: actor, p_item_id: payload.itemId });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }

  if (action === "save_content") {
    const kind = payload.kind;
    // A reading lesson may carry pictures (board BD-6). The request names only the pictures wanted; the server builds their media
    // entries from the database. Whatever media entries the request holds for pictures are ignored and rebuilt, so the payload is
    // checked and size-limited without them.
    const wantsImages = payload.images !== undefined;
    const bare = kind === "reading_unit" && plain(payload.payload) ? withoutTeacherImages(payload.payload) : payload.payload;
    if (typeof kind !== "string" || !authorableKinds.includes(kind as never) || typeof payload.title !== "string" || payload.title.trim().length < 1 || payload.title.length > 200
      || !natural(payload.expectedSeq, 0)
      || (payload.itemId !== undefined && payload.itemId !== null && (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)))
      || (wantsImages && (kind !== "reading_unit" || !validReadingImages(payload.images)))
      || !validPayload(kind, bare) || JSON.stringify(bare).length > 20000
      || storedBytes(bare) > contentByteLimit || (kind === "reading_unit" && hasLinkOrTag(String(payload.title)))) return { status: 400, body: { error: "invalid_content" } };
    // A reading unit is only ever edited here (the import or create_reading_unit makes it). A new version may change the text and the
    // steps' order and number; identity, language, the library media list and the existing steps' library media stay as the previous
    // version had them. Pictures a teacher added are not library media: they are carried over or replaced as the request says.
    let toSave: unknown = payload.payload;
    if (kind === "reading_unit") {
      if (typeof payload.itemId !== "string") return { status: 400, body: { error: "invalid_content" } };
      const steps = (Array.isArray((bare as Record<string, unknown>).steps) ? (bare as Record<string, unknown>).steps as unknown[] : []).map(s => (plain(s) ? s.id : null));
      if (wantsImages && (payload.images as ReadingImageInput[]).some(i => !steps.includes(i.stepId))) return { status: 400, body: { error: "invalid_content" } };
      const { data: previous, error: previousError } = await server.rpc("mcy_content_read_version", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: null });
      if (previousError || !plain(previous)) return failure(previousError);
      if (!plain(previous.payload) || readingEditProblem(withoutTeacherImages(previous.payload), bare as Record<string, unknown>)) return { status: 400, body: { error: "invalid_content" } };
      let entries: Record<string, unknown>[];
      if (wantsImages) {
        const wanted = payload.images as ReadingImageInput[];
        if (wanted.length > readingImageLimits.perLesson) return { status: 400, body: { error: "invalid_content" } };
        entries = [];
        if (wanted.length) {
          const { data: found, error: foundError } = await server.rpc("mcy_reading_images_resolve", { p_actor_id: actor, p_item_id: payload.itemId, p_ids: wanted.map(i => i.imageId) });
          if (foundError) return failure(foundError);
          const files = resolvedImages(found);
          if (!files) return failure(null);
          for (const input of wanted) {
            const file = files.find(f => f.id === input.imageId);
            // A picture must be uploaded, finished and the author's own, on this lesson; otherwise the whole save is refused.
            if (!file) return { status: 400, body: { error: "image_not_ready" } };
            entries.push(imageEntry(input, file));
          }
        }
      } else {
        // No picture list in the request: the pictures of the last version stay, those of a removed step go.
        entries = teacherImageEntries(previous.payload).filter(e => steps.includes(e.stepId));
      }
      toSave = withImages(bare as Record<string, unknown>, entries);
      if (storedBytes(toSave) > contentByteLimit) return { status: 400, body: { error: "content_too_large" } };
    }
    const { data, error } = await server.rpc("mcy_content_save_version", {
      p_actor_id: actor, p_item_id: payload.itemId ?? null, p_kind: kind, p_title: payload.title.trim(), p_payload: toSave, p_expected_seq: payload.expectedSeq,
    });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data, published: false } };
  }

  if (action === "submit_content") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.expectedSeq, 1)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_submit", { p_actor_id: actor, p_item_id: payload.itemId, p_expected_seq: payload.expectedSeq });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data, published: false } };
  }

  if (action === "review_content") {
    const checklist = payload.checklist;
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || !natural(payload.expectedRevision, 0)
      || typeof payload.decision !== "string" || !["approved", "changes_requested", "withdrawn"].includes(payload.decision)
      || !text(payload.qualification, 1000) || !text(payload.reviewBasis, 2000) || !text(payload.rightsBasis, 2000)
      || !plain(checklist) || Object.keys(checklist).sort().join() !== [...reviewChecks].sort().join()
      || reviewChecks.some(k => typeof checklist[k] !== "boolean")) return { status: 400, body: { error: "invalid_review" } };
    const { data, error } = await server.rpc("mcy_content_review_item", {
      p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_expected_revision: payload.expectedRevision, p_decision: payload.decision,
      p_qualification: payload.qualification, p_review_basis: payload.reviewBasis, p_rights_basis: payload.rightsBasis, p_checklist: checklist,
    });
    // Approval and publication stay separate: a decision here never makes anything learner-visible.
    if (error || !plain(data)) return failure(error);
    // A decision can hide shown content (a newer review), so the public snapshot is rebuilt. Approval alone still shows nothing new.
    return { status: 200, body: { receipt: data, published: false, aiEnabled: false, snapshotSynced: await publishSnapshot(actor, server) } };
  }

  if (action === "read_display") {
    const { data: config, error } = await server.rpc("mcy_display_read", { p_actor_id: actor });
    if (error || !plain(config)) return failure(error);
    const { data: shown, error: shownError } = await server.rpc("mcy_content_visibility_list", { p_actor_id: actor });
    if (shownError || !plain(shown)) return failure(shownError);
    return { status: 200, body: { ...config, visibility: Array.isArray(shown.rows) ? shown.rows : [], published: false } };
  }

  if (action === "save_display") {
    if (!natural(payload.expectedVersion, 1) || !validDisplayConfig(payload.config)) return { status: 400, body: { error: "invalid_display_config" } };
    const { data, error } = await server.rpc("mcy_display_save", { p_actor_id: actor, p_expected_version: payload.expectedVersion, p_config: payload.config });
    if (error || !plain(data)) return failure(error);
    return { status: 200, body: { receipt: data, snapshotSynced: await publishSnapshot(actor, server) } };
  }

  if (action === "set_visibility") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || typeof payload.visible !== "boolean"
      || (payload.deferSnapshot !== undefined && typeof payload.deferSnapshot !== "boolean")) return { status: 400, body: { error: "invalid_visibility" } };
    const { data, error } = await server.rpc("mcy_content_set_visibility", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_visible: payload.visible });
    if (error || !plain(data)) return failure(error);
    // Bulk visibility (Owner 2/12): the caller writes many items one by one and rebuilds the public snapshot once at the end with
    // `sync_content_snapshot`; the receipt is the same and says the rebuild was left to the caller.
    if (payload.deferSnapshot === true) return { status: 200, body: { receipt: data, snapshotDeferred: true } };
    return { status: 200, body: { receipt: data, snapshotSynced: await publishSnapshot(actor, server) } };
  }

  // Owner 30/11: the per-version "expert reviewed" switch of a course's guidance. Owner only (the RPCs re-check the actor); a name is
  // required to turn it on and stays private to the Owner. Publishing the snapshot afterwards is what changes the learner app.
  if (action === "read_expert_review") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_expert_read", { p_actor_id: actor, p_item_id: payload.itemId });
    return error || !plain(data) || !Array.isArray(data.rows) ? failure(error) : { status: 200, body: { rows: data.rows } };
  }
  if (action === "set_expert_review") {
    const name = typeof payload.expertName === "string" ? payload.expertName.trim() : "";
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || typeof payload.reviewed !== "boolean"
      || (payload.expertName !== undefined && typeof payload.expertName !== "string") || name.length > 80 || /[<>]|https?:|www\./i.test(name)
      || (payload.reviewed && name.length < 2)) return { status: 400, body: { error: "invalid_expert_review" } };
    const { data, error } = await server.rpc("mcy_content_expert_set", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_reviewed: payload.reviewed, p_expert_name: name || null });
    if (error || !plain(data)) return failure(error);
    return { status: 200, body: { receipt: data, snapshotSynced: await publishSnapshot(actor, server) } };
  }

  // S7 (plan 2026-12-05-ai-s7-layer2): the Owner's "cho AI chọn" switch. Owner only (the RPCs re-check the actor after the lock);
  // a lesson only for a version the Owner already approved; a Chút sequence only at the version this server computes from the
  // current sequence list (never a version sent by the client). Labels are enums only. Nothing here approves or publishes content.
  if (action === "read_ai_catalog") {
    // The current Chút versions go to the database, so a row of an older sequence is reported as not effective.
    const { data, error } = await server.rpc("mcy_ai_layer2_list", { p_actor_id: actor, p_chut_versions: CHUT_SEQUENCE_VERSIONS });
    if (error || !plain(data) || !Array.isArray(data.rows) || !Array.isArray(data.events) || typeof data.truncated !== "boolean") return failure(error);
    return { status: 200, body: { rows: data.rows, truncated: data.truncated, events: data.events, chutSequences: Object.entries(CHUT_SEQUENCES).map(([id, s]) => ({ id, version: s.version, durationSeconds: s.seconds })) } };
  }
  if (action === "set_ai_catalog") {
    const kind = payload.kind;
    const chutVersion = kind === "chut_sequence" && typeof payload.itemId === "string" && Object.prototype.hasOwnProperty.call(CHUT_SEQUENCE_VERSIONS, payload.itemId) ? CHUT_SEQUENCE_VERSIONS[payload.itemId] : null;
    if ((kind !== "video_lesson" && kind !== "chut_sequence") || typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || typeof payload.eligible !== "boolean"
      || (kind === "video_lesson" && !natural(payload.seq, 1)) || (kind === "chut_sequence" && (payload.seq !== undefined || !chutVersion))
      || (payload.eligible ? !isLayer2Meta(payload.meta) : payload.meta !== undefined)) return { status: 400, body: { error: "invalid_ai_catalog_entry" } };
    // A Chút sequence's declared length must be its real length (the lesson check runs in the database on the reviewed payload).
    if (kind === "chut_sequence" && payload.eligible && isLayer2Meta(payload.meta) && payload.meta.durationSeconds !== chutSequenceSeconds(payload.itemId)) return { status: 400, body: { error: "duration_mismatch" } };
    const { data, error } = await server.rpc("mcy_ai_layer2_set", { p_actor_id: actor, p_kind: kind, p_item_id: payload.itemId, p_seq: kind === "video_lesson" ? payload.seq : null,
      p_content_version: chutVersion, p_eligible: payload.eligible, p_meta: payload.eligible ? payload.meta : null });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }

  // CL4 (plan 2026-12-14-chut-lesson-pool): the Owner's "cho Chút dùng" switch per lesson version and the global "Chút dùng kho bài"
  // switch (default off). Owner only (the RPCs re-check the actor after the lock). A lesson goes on only for a version the Owner
  // approved whose four required labels are complete. Switching rebuilds the public snapshot, because that file is what Chút reads;
  // the receipt says whether it was rewritten (snapshotSynced) and sync_content_snapshot repeats it. Nothing here approves content.
  if (action === "read_chut_pool") {
    const { data, error } = await server.rpc("mcy_chut_pool_list", { p_actor_id: actor });
    if (error || !plain(data) || typeof data.global !== "boolean" || !Array.isArray(data.rows) || !Array.isArray(data.events) || typeof data.truncated !== "boolean") return failure(error);
    return { status: 200, body: { global: data.global, rows: data.rows, truncated: data.truncated, events: data.events } };
  }
  if (action === "set_chut_pool") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || typeof payload.enabled !== "boolean") return { status: 400, body: { error: "invalid_chut_pool_entry" } };
    const { data, error } = await server.rpc("mcy_chut_pool_set", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_enabled: payload.enabled });
    if (error || !plain(data)) return failure(error);
    return { status: 200, body: { receipt: data, snapshotSynced: await publishSnapshot(actor, server) } };
  }
  if (action === "set_chut_pool_global") {
    if (typeof payload.enabled !== "boolean") return { status: 400, body: { error: "invalid_chut_pool_entry" } };
    const { data, error } = await server.rpc("mcy_chut_pool_global_set", { p_actor_id: actor, p_enabled: payload.enabled });
    if (error || !plain(data)) return failure(error);
    return { status: 200, body: { receipt: data, snapshotSynced: await publishSnapshot(actor, server) } };
  }

  if (action === "sync_content_snapshot") {
    if (!server.storage) return { status: 503, body: { error: "content_publication_not_ready" } };
    const { data, error } = await server.rpc("mcy_content_snapshot", { p_actor_id: actor });
    if (error || !plain(data) || !plain(data.display) || !Array.isArray(data.items)) return failure(error);
    const result = await publishSnapshotConverging(server as unknown as Parameters<typeof republishSnapshot>[0], "mcy_content_snapshot", actor, data as unknown as SnapshotSource);
    if (!result) return { status: 503, body: { error: "content_publication_not_ready" } };
    return result.ok ? { status: 200, body: { synced: true, groups: result.groups, lessons: result.lessons } } : { status: 503, body: { error: "content_publication_not_ready" } };
  }

  if (action === "read_author_notes") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_content_notes_read", { p_actor_id: actor, p_item_id: payload.itemId });
    return error || !plain(data) ? failure(error) : { status: 200, body: data };
  }

  if (action === "save_author_note") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !natural(payload.seq, 1) || typeof payload.note !== "string" || payload.note.trim().length < 1 || payload.note.length > 1000) return { status: 400, body: { error: "invalid_note" } };
    const { data, error } = await server.rpc("mcy_content_note_save", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq, p_note: payload.note.trim() });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }

  // import_catalog: record the current reading units and the free-course catalogue as submitted versions. Owner only (the RPC checks).
  let created = 0, unchanged = 0;
  const items: Array<{ id: string; kind: string; title: string; payload: unknown; hash: string | null }> = [
    ...readingUnitCandidates.map(c => ({ id: c.id, kind: "reading_unit", title: c.title, payload: c.unit, hash: c.version })),
    ...videoCatalogItems.map(c => ({ id: c.id, kind: c.kind, title: c.title, payload: c.payload, hash: null })),
  ];
  for (const item of items) {
    const { data, error } = await server.rpc("mcy_content_import", { p_actor_id: actor, p_item_id: item.id, p_kind: item.kind, p_title: item.title, p_payload: item.payload, p_trusted_hash: item.hash });
    if (error || !plain(data)) {
      // The first call also proves the actor: an Owner-only refusal stops everything without partial detail.
      const result = failure(error);
      return { status: result.status, body: { ...result.body, created, unchanged, failedItem: item.id } };
    }
    if (data.unchanged === true) unchanged++; else created++;
  }
  return { status: 200, body: { created, unchanged, total: items.length, published: false } };
}

