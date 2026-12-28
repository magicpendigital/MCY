import { contentReviewCandidates } from "./contentReviewCandidates.ts";
import { loadReadingUnits, newestPerUnit } from "./readingUnitSource.ts";
import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { reviewChecks } from "./contentReviewContract.ts";
import { evaluateUnit, projectUnit, syncPublication, UPLOAD_BUCKET, type PublishableUnit, type PublicationSnapshot, type PublicationStorage, type SyncResult, type TextOnlyMode } from "./readingPublication.ts";
import { uploadPath, uploadsOf } from "./contentWorkspaceContract.ts";

const actions = ["read_content_review", "read_reading_preview", "save_content_review", "assign_content_reviewer", "read_reading_publication", "set_reading_publication", "sync_reading_publication", "set_reading_web"];
const allowedKeys: Record<string, string[]> = {
  read_content_review: ["action"],
  read_reading_preview: ["action", "candidateId"],
  save_content_review: ["action", "candidateId", "contentVersion", "expectedRevision", "decision", "qualification", "reviewBasis", "rightsBasis", "checklist"],
  assign_content_reviewer: ["action", "candidateId", "contentVersion", "expectedRevision", "reviewerId", "active", "expiresInDays"],
  read_reading_publication: ["action"],
  sync_reading_publication: ["action"],
  set_reading_publication: ["action", "candidateId", "contentVersion", "visible", "textOnlyMode", "defaultTextOnlyAllowed"],
  set_reading_web: ["action", "candidateId", "contentVersion", "web"],
};
// Private bucket holding the reviewed-draft reading images, addressed by the exact SHA-256 of each file.
const PREVIEW_BUCKET = "reading-preview";
const UPLOAD_URL_SECONDS = 300; // a teacher's own photo: the short link BD-6 promises
const PREVIEW_URL_SECONDS = 900;
const sha = /^[a-f0-9]{64}$/;
const id = /^[a-z0-9_-]{1,80}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length >= 10 && v.length <= max;
// Intro (client-visible) plus the server-only reading units (approved database versions first, the registry for the rest); only the
// fixed metadata is sent to the database. The review read accepts 30 candidates at a time, so a longer list is read in chunks.
type Candidate = { id: string; version: string; scope: string; title: string };
const meta = (c: Candidate) => ({ id: c.id, version: c.version, scope: c.scope, title: c.title });
const QUEUE_CHUNK = 25;
async function readQueue(actor: string, server: Server, candidates: readonly Candidate[]) {
  let first: Record<string, unknown> | null = null;
  let refused: { code?: string } | null = null;
  const items: unknown[] = [];
  for (let at = 0; at < Math.max(candidates.length, 1); at += QUEUE_CHUNK) {
    const result = await server.rpc("mcy_content_review_read", { p_actor_id: actor, p_candidates: candidates.slice(at, at + QUEUE_CHUNK).map(meta) });
    // A teacher reviewer with nothing assigned in one chunk is refused; that is only an error when no chunk has anything for them.
    if (result.error?.code === "42501") { refused = result.error; continue; }
    if (result.error || !plain(result.data) || !Array.isArray(result.data.items)) return result;
    first = first ?? result.data;
    items.push(...result.data.items);
  }
  return first ? { data: { ...first, items }, error: null } : { data: null, error: refused ?? { code: "XX000" } };
}
type Result = { status: number; body: Record<string, unknown> };
export async function handleContentReview(payload: Record<string, unknown>, actor: string, server: ReturnType<OwnerControlPlaneDependencies["clients"]>["server"]): Promise<Result | null> {
  if (typeof payload.action !== "string" || !actions.includes(payload.action)) return null;
  const action = payload.action;
  const allowed = allowedKeys[action];
  if (Object.keys(payload).some(k => !allowed.includes(k))) return { status: 400, body: { error: "invalid_request" } };
  const readingUnits = await loadReadingUnits(actor, (name, args) => server.rpc(name, args));
  const allCandidates = [...contentReviewCandidates, ...readingUnits] as readonly (Candidate & Record<string, unknown>)[];
  const { data: queue, error: readError } = await readQueue(actor, server, allCandidates);
  if (readError || !plain(queue) || !Array.isArray(queue.items) || typeof queue.can_assign !== "boolean") return { status: readError?.code === "42501" ? 403 : 503, body: { error: readError?.code === "42501" ? "content_review_access_required" : "content_review_not_ready" } };
  if (action === "read_content_review") {
    return { status: 200, body: { ...queue, candidates: allCandidates.filter(c => (queue.items as Record<string, unknown>[]).some(item => item.candidate_id === c.id && item.content_version === c.version)) } };
  }
  if (action === "read_reading_preview") return readingPreview(payload, queue.items as Record<string, unknown>[], server, readingUnits);
  if (action === "read_reading_publication") return readReadingPublication(queue.items as Record<string, unknown>[], Boolean(queue.can_assign), actor, server, readingUnits);
  if (action === "sync_reading_publication") {
    if (!queue.can_assign) return { status: 403, body: { error: "owner_access_required" } };
    return syncResponse(await syncPublished(actor, server), {});
  }
  if (action === "set_reading_publication") return setReadingPublication(payload, queue.items as Record<string, unknown>[], Boolean(queue.can_assign), actor, server, readingUnits);
  if (action === "set_reading_web") return setReadingWeb(payload, queue.items as Record<string, unknown>[], Boolean(queue.can_assign), actor, server, readingUnits);
  const candidate = allCandidates.find(c => c.id === payload.candidateId && c.version === payload.contentVersion);
  if (!candidate || !id.test(candidate.id) || !Number.isInteger(payload.expectedRevision) || Number(payload.expectedRevision) < 0) return { status: 400, body: { error: "invalid_request" } };
  if (!(queue.items as Record<string, unknown>[]).some(item => item.candidate_id === candidate.id && item.content_version === candidate.version)) return { status: 403, body: { error: "content_review_access_required" } };
  let name: string;
  const args: Record<string, unknown> = { p_actor_id: actor, p_candidate: meta(candidate), p_expected_revision: payload.expectedRevision };
  if (action === "save_content_review") {
    if (typeof payload.decision !== "string" || !["approved", "changes_requested", "withdrawn"].includes(payload.decision) || !text(payload.qualification, 1000) || !text(payload.reviewBasis, 2000) || !text(payload.rightsBasis, 2000) || !plain(payload.checklist) || Object.keys(payload.checklist).sort().join() !== [...reviewChecks].sort().join() || reviewChecks.some(k => typeof (payload.checklist as Record<string, unknown>)[k] !== "boolean")) return { status: 400, body: { error: "invalid_review" } };
    name = "mcy_content_review_save";
    Object.assign(args, { p_decision: payload.decision, p_qualification: payload.qualification, p_review_basis: payload.reviewBasis, p_rights_basis: payload.rightsBasis, p_checklist: payload.checklist });
  } else {
    if (!queue.can_assign) return { status: 403, body: { error: "owner_access_required" } };
    if (typeof payload.reviewerId !== "string" || !uuid.test(payload.reviewerId) || typeof payload.active !== "boolean" || !Number.isInteger(payload.expiresInDays) || Number(payload.expiresInDays) < 1 || Number(payload.expiresInDays) > 30) return { status: 400, body: { error: "invalid_assignment" } };
    name = "mcy_content_reviewer_assign";
    Object.assign(args, { p_reviewer_id: payload.reviewerId, p_active: payload.active, p_expires_in_days: payload.expiresInDays });
  }
  const { data, error } = await server.rpc(name, args);
  if (error || !plain(data)) {
    const code = error?.code;
    return { status: code === "PT409" ? 409 : code === "42501" ? 403 : code === "PT429" ? 429 : code === "22023" ? 400 : 503, body: { error: code === "PT409" ? "content_review_conflict" : code === "42501" ? "content_review_access_required" : code === "PT429" ? "content_review_limit_reached" : code === "22023" ? "invalid_review" : "content_review_result_uncertain" } };
  }
  // A new review (including withdrawal) can hide a unit that is live, so reading units re-sync the public snapshot.
  let publicationSynced: boolean | undefined;
  if (action === "save_content_review" && candidate.scope === "learning_reading" && server.storage) {
    try { const synced = await syncPublished(actor, server); publicationSynced = synced !== null && synced.ok; } catch { publicationSynced = false; }
  }
  return { status: 200, body: { receipt: data, published: false, aiEnabled: false, ...(publicationSynced === undefined ? {} : { publicationSynced }) } };
}

type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];

async function publicationSnapshot(actor: string, server: Server): Promise<PublicationSnapshot | null> {
  const { data, error } = await server.rpc("mcy_reading_publication_snapshot", { p_actor_id: actor });
  if (error || !plain(data) || typeof data.role !== "string" || typeof data.default_text_only_allowed !== "boolean" || !Array.isArray(data.approved) || !Array.isArray(data.rows)) return null;
  return data as unknown as PublicationSnapshot;
}

// Rebuilds the public snapshot from database state. If the state changes while it runs, it runs once more.
async function syncPublished(actor: string, server: Server): Promise<SyncResult | null> {
  let last: SyncResult | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await publicationSnapshot(actor, server);
    if (!before) return last;
    last = await syncPublication(server.storage as unknown as PublicationStorage | undefined, await loadReadingUnits(actor, (name, args) => server.rpc(name, args)), before);
    if (!last.ok) return last;
    const after = await publicationSnapshot(actor, server);
    if (after && JSON.stringify(after) === JSON.stringify(before)) return last;
  }
  return last;
}

function syncResponse(result: SyncResult | null, extra: Record<string, unknown>): Result {
  if (!result) return { status: 503, body: { error: "reading_publication_not_ready" } };
  if (!result.ok) return { status: 503, body: { error: result.error === "storage_unavailable" ? "reading_publication_not_ready" : "reading_publication_result_uncertain" } };
  return { status: 200, body: { ...extra, synced: true, shown: result.shown, held: result.held } };
}

async function readReadingPublication(items: Record<string, unknown>[], canSetDefault: boolean, actor: string, server: Server, readingUnits: readonly PublishableUnit[]): Promise<Result> {
  const snapshot = await publicationSnapshot(actor, server);
  if (!snapshot) return { status: 503, body: { error: "reading_publication_not_ready" } };
  const evaluated = readingUnits.flatMap(c => {
    const state = admitted(items, c);
    return state ? [{ c, state, result: evaluateUnit(c, snapshot) }] : [];
  });
  // Only the newest shown version of a unit is published (see syncPublication), so an older one that is still switched on says so.
  const newest = new Map<string, number>();
  for (const { c, result } of evaluated) if (result.show && result.projection?.ok) newest.set(c.id, Math.max(newest.get(c.id) ?? 0, c.seq ?? 0));
  // The public web switch is the Owner's alone; a database without it (or a failed read) simply leaves the web rows out.
  const web = canSetDefault ? await readingWebState(actor, server) : null;
  const units = evaluated.map(({ c, state, result }) => {
    const superseded = result.show && (c.seq ?? 0) < (newest.get(c.id) ?? 0);
    const show = superseded ? false : result.show;
    const row = web?.find(r => r.candidate_id === c.id && r.content_version === c.version);
    const author = typeof row?.author_name === "string" ? row.author_name : null;
    return {
      id: c.id, version: c.version, seq: c.seq ?? 0, title: c.title, decision: state.decision, steps: c.unit.steps.length,
      images: result.coverage.state, switchOn: result.visible, textOnlyMode: result.mode, show, reason: superseded ? "superseded" : result.reason,
      contentReady: projectUnit(c).ok,
      ...(web ? { web: { on: row?.web_on === true, author, blocker: webBlocker(show, author, row) } } : {}),
    };
  });
  return { status: 200, body: { units, defaultTextOnlyAllowed: snapshot.default_text_only_allowed, canSetDefault } };
}

// The one reason a greyed web switch shows, in the order of board BD-3: the app switch, then the author's consent (with its own
// wording when a withdrawal took the page down), then the author's name. consent is null when no teacher wrote the lesson.
function webBlocker(show: boolean, author: string | null, row: Record<string, unknown> | undefined): string | null {
  if (!show) return "not_shown";
  if (row?.consent === false) return row.withdrawn === true ? "withdrawn" : "no_consent";
  if (!author) return "no_author";
  return row?.consent === true ? null : "no_consent";
}

async function readingWebState(actor: string, server: Server): Promise<Record<string, unknown>[] | null> {
  try {
    const { data, error } = await server.rpc("mcy_reading_web_state", { p_actor_id: actor });
    return !error && Array.isArray(data) ? data.filter(plain) : null;
  } catch { return null; }
}

// "Trên web công khai": the database checks the app switch, the author's name and the author's consent; nothing is copied or synced,
// because the public list (Edge reading-web) is computed from the database on every read.
const webRefusals = ["reading_web_app_off", "reading_web_author_missing", "reading_web_consent_missing"];
async function setReadingWeb(payload: Record<string, unknown>, items: Record<string, unknown>[], isOwner: boolean, actor: string, server: Server, readingUnits: readonly PublishableUnit[]): Promise<Result> {
  const candidate = typeof payload.candidateId === "string" && id.test(payload.candidateId)
    ? readingUnits.find(c => c.id === payload.candidateId && c.version === payload.contentVersion) : undefined;
  if (!candidate || typeof payload.web !== "boolean") return { status: 400, body: { error: "invalid_request" } };
  if (!isOwner) return { status: 403, body: { error: "owner_access_required" } };
  if (!admitted(items, candidate)) return { status: 403, body: { error: "content_review_access_required" } };
  const { data, error } = await server.rpc("mcy_reading_publication_set_web", { p_actor_id: actor, p_candidate: meta(candidate), p_web: payload.web });
  if (error?.code === "PT409" && webRefusals.includes(error.message ?? "")) return { status: 409, body: { error: error.message } };
  if (error || !plain(data)) return publicationError(error);
  return { status: 200, body: { receipt: data } };
}

const textModes: readonly TextOnlyMode[] = ["inherit", "allow", "require"];
function publicationError(error: { code?: string; message?: string } | null): Result {
  const code = error?.code;
  if (code === "22023" && error?.message === "unit_not_approved") return { status: 409, body: { error: "unit_not_approved" } };
  return { status: code === "42501" ? 403 : code === "PT429" ? 429 : code === "22023" ? 400 : 503, body: { error: code === "42501" ? (error?.message === "owner_access_required" ? "owner_access_required" : "content_review_access_required") : code === "PT429" ? "reading_publication_limit_reached" : code === "22023" ? "invalid_publication" : "reading_publication_result_uncertain" } };
}

async function setReadingPublication(payload: Record<string, unknown>, items: Record<string, unknown>[], canSetDefault: boolean, actor: string, server: Server, readingUnits: readonly PublishableUnit[]): Promise<Result> {
  if (payload.candidateId === undefined) {
    if (typeof payload.defaultTextOnlyAllowed !== "boolean" || Object.keys(payload).some(k => !["action", "defaultTextOnlyAllowed"].includes(k))) return { status: 400, body: { error: "invalid_request" } };
    if (!canSetDefault) return { status: 403, body: { error: "owner_access_required" } };
    const { data, error } = await server.rpc("mcy_reading_publication_set_default", { p_actor_id: actor, p_text_only_allowed: payload.defaultTextOnlyAllowed });
    if (error || !plain(data)) return publicationError(error);
    return syncResponse(await syncPublished(actor, server), { receipt: data });
  }
  const candidate = typeof payload.candidateId === "string" && id.test(payload.candidateId)
    ? readingUnits.find(c => c.id === payload.candidateId && c.version === payload.contentVersion) : undefined;
  if (!candidate || typeof payload.visible !== "boolean" || !textModes.includes(payload.textOnlyMode as TextOnlyMode) || payload.defaultTextOnlyAllowed !== undefined) return { status: 400, body: { error: "invalid_request" } };
  if (!admitted(items, candidate)) return { status: 403, body: { error: "content_review_access_required" } };
  const { data, error } = await server.rpc("mcy_reading_publication_set", { p_actor_id: actor, p_candidate: meta(candidate), p_visible: payload.visible, p_text_only_mode: payload.textOnlyMode });
  if (error || !plain(data)) return publicationError(error);
  const synced = await syncPublished(actor, server);
  // The switch is already saved; if publishing fails the screen says so and the sync can be repeated safely.
  if (!synced || !synced.ok) return { status: 200, body: { receipt: data, synced: false } };
  return syncResponse(synced, { receipt: data });
}

type Admitted = { decision: string; revision: number };
const admitted = (items: Record<string, unknown>[], c: { id: string; version: string }): Admitted | null => {
  const found = items.find(i => i.candidate_id === c.id && i.content_version === c.version);
  const state = found && plain(found.state) ? found.state : null;
  return state ? { decision: typeof state.decision === "string" ? state.decision : "pending", revision: Number.isInteger(state.revision) ? Number(state.revision) : 0 } : null;
};
// Owner/assigned reviewer read model for the in-app Preview. Without candidateId it returns a light list (also the
// access probe); with candidateId it returns one unit plus short-lived signed image URLs. Nothing here publishes content.
async function readingPreview(payload: Record<string, unknown>, items: Record<string, unknown>[], server: Server, readingUnits: readonly PublishableUnit[]): Promise<Result> {
  if (payload.candidateId === undefined) {
    const units = newestPerUnit(readingUnits.filter(c => admitted(items, c))).flatMap(c => {
      const state = admitted(items, c);
      return state ? [{ id: c.id, version: c.version, title: c.title, decision: state.decision, revision: state.revision, steps: c.unit.steps.length, images: { present: c.unit.media.filter(m => m.status === "draft_present").length, total: c.unit.media.length } }] : [];
    });
    return { status: 200, body: { units, published: false } };
  }
  const ofUnit = typeof payload.candidateId === "string" && id.test(payload.candidateId) ? readingUnits.filter(c => c.id === payload.candidateId) : [];
  // The newest version this reviewer is admitted to; a known unit with no admitted version is refused below (403), an unknown one is a bad request.
  const candidate = newestPerUnit(ofUnit.filter(c => admitted(items, c)))[0] ?? ofUnit[0];
  if (!candidate) return { status: 400, body: { error: "invalid_request" } };
  const state = admitted(items, candidate);
  if (!state) return { status: 403, body: { error: "content_review_access_required" } };
  // Library drawings wait in the preview bucket under their hash; a teacher's uploads stay in the private teacher bucket.
  const paths = new Map<string, string>(), own = new Map<string, string>();
  for (const m of uploadsOf(candidate.unit)) if (typeof m.id === "string" && typeof m.path === "string" && uploadPath.test(m.path)) own.set(m.id, m.path);
  for (const m of candidate.unit.media) if (!own.has(m.id) && m.status === "draft_present" && typeof m.sha256 === "string" && sha.test(m.sha256)) paths.set(m.id, `${m.sha256}.webp`);
  const mediaUrls: Record<string, string> = {};
  for (const [bucket, wanted, seconds] of [[PREVIEW_BUCKET, paths, PREVIEW_URL_SECONDS], [UPLOAD_BUCKET, own, UPLOAD_URL_SECONDS]] as const) {
    if (!wanted.size || !server.storage) continue;
    try {
      const { data, error } = await server.storage.from(bucket).createSignedUrls([...new Set(wanted.values())], seconds);
      if (!error && Array.isArray(data)) {
        const byPath = new Map(data.filter(d => d.path && !d.error && typeof d.signedUrl === "string").map(d => [d.path as string, d.signedUrl]));
        for (const [mediaId, path] of wanted) { const url = byPath.get(path); if (url) mediaUrls[mediaId] = url; }
      }
    } catch { /* images are optional; the reader shows an honest "not uploaded" state */ }
  }
  return { status: 200, body: { unit: { id: candidate.id, version: candidate.version, title: candidate.title, decision: state.decision, revision: state.revision, content: candidate.unit }, mediaUrls, published: false } };
}
