// A fictional LC3 backend for the teacher "Tài khoản" page and the Owner deletion queue. Fake data only: no staging, no key, no live
// call. Every teacher_deletion_* request goes through the REAL Edge handlers (supabase/functions/_shared/teacherDeletion.ts: unknown
// keys, shapes, error mapping, the {result} wrapper of teacher-collaboration) with a small stateful `rpc` that mirrors the main SQL
// rules of migration 20261210163215 (one open request, revisions, blockers, typed code, learners-notified box, busy execute).
// UI evidence only: it proves nothing about RLS, the real database, roles, JWTs or devices.
import type { Page, Route } from '@playwright/test';
import { handleTeacherDeletionStaff, handleTeacherDeletionTeacher } from '../../supabase/functions/_shared/teacherDeletion';
import { LEGACY_BLOCKER_KEYS } from '../../supabase/functions/_shared/teacherDeletionContract';
import { endpoint, ownerId, ownerSession } from './aiOwnerFake';

export type Json = Record<string, any>;
const DAY = 24 * 3600 * 1000;
export const at = (ms: number) => new Date(Date.now() + ms).toISOString();
export const teacherId = '33333333-3333-4333-8333-333333333333';
export const REQ = '3c000000-0000-4000-8000-0000000000a1';
export const REQ2 = '3c000000-0000-4000-8000-0000000000a2';
export const COHORT = '3c000000-0000-4000-8000-0000000000c1';
export const COHORT2 = '3c000000-0000-4000-8000-0000000000c2';

export type FakeDeletion = {
  envOpen: boolean;
  /** The teacher's own request (null = none yet). Owner rows add teacher_name, last_error_code, refuse_note, counts_at_approval. */
  requests: Json[];
  cohorts: Json[];
  pendingProposals: number;
  items: { id: string; visible: boolean }[];
  cancelledLearners: number;
  /** The next execute answers held with this reason (then clears). */
  executeHeld?: 'teacher_busy' | 'blockers_remain' | 'guard_refused';
  /** Forced errors per RPC name (stay until the test clears them; React dev mode reads twice on open). */
  fail?: Record<string, { code: string; message: string }>;
  /** The teacher's session ends after the request turns done (a deleted account can no longer read). */
  goneAfterDone: boolean;
  calls: Json[];
  /** LC3d step 2: the teacher's content and what was moved away (undefined = the plain LC3 fake, list empty). */
  content?: FakeContent;
  /** LC3d: the content list answers "switch off" (404 teacher_deletion_unavailable) while the rest still works. */
  contentOff?: boolean;
  /** LC3d: the "Giảng viên" roster the move dialog reads. */
  roster?: Json[];
  /** LC3d: Owner control-plane calls outside the deletion handler (set_visibility, sync_content_snapshot, read_content, teacher_roster). */
  plane: Json[];
  /** LC3d review: awaited before an Owner call is answered, so a spec can hold one answer back (late preview, slow reload). */
  gate?: (body: Json) => Promise<void> | void;
  /** LC3d C (migration 20261212122817): the leaving teacher's id the list answers while open (undefined = the applied list, no key). */
  leaverId?: string;
  /** LC3d B: the Edge's learner-view rebuild after a move that moved something (undefined = no Storage in the runtime, no flag). */
  transferSnapshot?: boolean;
};

/** One item of the LC3d fake catalog. owner 'self' = the teacher being deleted; 'mcy' or a teacher id after a move. */
export type FakeItem = { kind: 'course_group' | 'video_lesson' | 'reading_unit'; title: string; visible: boolean; seq: number;
  decision: 'pending' | 'approved' | 'changes_requested'; shownSeq: number | null; owner: string; lessons?: string[]; movedAt?: string; youtubeId?: string };
export type FakeContent = {
  items: Record<string, FakeItem>;
  /** The next paged read (with a cursor) answers content_list_changed once. */
  changeOnce?: boolean;
  /** Each set_visibility after this many answers content_limit_reached. */
  visibilityLimitAfter?: number;
};

export function makeDeletion(patch: Partial<FakeDeletion> = {}): FakeDeletion {
  return {
    envOpen: true, requests: [],
    cohorts: [
      { id: COHORT, title: 'Hơi thở và lưng nhẹ buổi tối · Đợt 2', kind: 'group', status: 'active', intake_open: true, revision: 2, learners: 6 },
      { id: COHORT2, title: 'PT 1 kèm 1 · Chị Hà (thử)', kind: 'pt_1_1', status: 'open', intake_open: false, revision: 1, learners: 1 },
    ],
    pendingProposals: 1,
    items: Array.from({ length: 12 }, (_, i) => ({ id: `video-thu-${i + 1}`, visible: i < 8 })),
    cancelledLearners: 0, goneAfterDone: true, calls: [], plane: [],
    ...patch,
  };
}

export function request(patch: Json = {}): Json {
  return { id: REQ, request_code: 'XOA-3F9A2C', status: 'submitted', submitted_at: at(-9 * DAY), decided_at: null, executed_step: 0, revision: 1,
    refuse_reason_code: null, teacher_name: 'Cô Lan Thử', last_error_code: null, refuse_note: null, counts_at_approval: null, ...patch };
}

const TEACHER_KEYS = ['id', 'request_code', 'status', 'submitted_at', 'decided_at', 'executed_step', 'revision', 'refuse_reason_code'];
const teacherView = (r: Json | null) => r ? Object.fromEntries(TEACHER_KEYS.map(k => [k, r[k]])) : null;
const ok = (data: unknown) => ({ data, error: null });
const err = (code: string, message: string) => ({ data: null, error: { code, message } });
const live = (f: FakeDeletion) => f.cohorts.filter(c => c.status === 'open' || c.status === 'active');
const own = (f: FakeDeletion) => f.requests.find(r => r.id === REQ) || null;
const openReq = (f: FakeDeletion) => f.requests.find(r => r.status === 'submitted' || r.status === 'executing') || null;

function counts(f: FakeDeletion): Json {
  const l = live(f);
  const legacy = Object.fromEntries(LEGACY_BLOCKER_KEYS.map(k => [k, 0]));
  return { open_cohorts: l.length, pending_proposals: f.pendingProposals, open_cohort_learners: l.reduce((n, c) => n + c.learners, 0),
    cancelled_cohorts: f.cancelledLearners > 0 ? 1 : 0, cancelled_learners: f.cancelledLearners, finished_cohorts: f.cohorts.filter(c => c.status === 'finished').length,
    legacy, legacy_total: 0, blockers: l.length + f.pendingProposals, items: f.items.length, visible_items: f.items.filter(i => i.visible).length };
}

function rpc(f: FakeDeletion, name: string, args: Json) {
  f.calls.push({ name, args });
  const forced = f.fail?.[name];
  if (forced) return err(forced.code, forced.message);
  const find = (id: string) => f.requests.find(r => r.id === id);
  switch (name) {
    case 'mcy_teacher_deletion_request_read': {
      const c = counts(f);
      const mine = own(f);
      return ok({ ok: true, request: mine && mine.status !== 'done' ? teacherView(mine) : teacherView(mine),
        blockers: { open_cohorts: c.open_cohorts, pending_proposals: c.pending_proposals, other: 0, total: c.blockers },
        cohorts: f.cohorts.map(x => ({ id: x.id, title: x.title, kind: x.kind, status: x.status, intake_open: x.intake_open, revision: x.revision, learners: x.learners })),
        items: c.items, visible_items: c.visible_items });
    }
    case 'mcy_teacher_deletion_request_submit': {
      const open = openReq(f);
      if (open) return ok({ ok: true, replayed: true, request: teacherView(open) });
      f.requests = f.requests.filter(r => r.id !== REQ);
      const r = request({ submitted_at: at(0), revision: 1 });
      f.requests.push(r);
      return ok({ ok: true, request: teacherView(r) });
    }
    case 'mcy_teacher_deletion_request_withdraw': {
      const r = find(args.p_request_id);
      if (!r || (r.status !== 'submitted' && r.status !== 'executing')) return err('PT409', 'request_not_open');
      if (r.revision !== args.p_expected_revision) return err('PT409', 'stale_revision');
      Object.assign(r, { status: 'withdrawn', decided_at: at(0), revision: r.revision + 1 });
      return ok({ ok: true, request: teacherView(r) });
    }
    case 'mcy_teacher_content_hide': {
      if (!openReq(f)) return err('PT409', 'no_open_request');
      let hidden = 0; let already = 0;
      for (const id of args.p_item_ids as string[]) {
        const item = f.items.find(i => i.id === id);
        if (item && item.visible) { item.visible = false; hidden++; } else already++;
      }
      return ok({ ok: true, hidden, already_hidden: already });
    }
    case 'mcy_teacher_live_cohort_stop_intake': {
      const c = f.cohorts.find(x => x.id === args.p_cohort_id);
      if (!c) return err('22023', 'cohort_not_found');
      c.intake_open = false; c.revision++;
      return ok({ ok: true, cohort_id: c.id, intake_open: false, revision: c.revision });
    }
    case 'mcy_owner_teacher_deletion_queue_read':
      return ok({ ok: true, requests: f.requests.map(r => r.status === 'done' ? { ...r, teacher_name: null } : r) });
    case 'mcy_owner_teacher_deletion_checklist': {
      const r = find(args.p_request_id);
      if (!r) return err('22023', 'request_not_found');
      const c = counts(f);
      return ok({ ok: true, request: r, counts: c, blocked: c.blockers > 0, needs_learners_notified: c.cancelled_learners > 0 });
    }
    case 'mcy_owner_teacher_deletion_refuse': {
      const r = find(args.p_request_id);
      if (!r || (r.status !== 'submitted' && r.status !== 'executing')) return err('PT409', 'request_not_open');
      if (r.revision !== args.p_expected_revision) return err('PT409', 'stale_revision');
      Object.assign(r, { status: 'refused', decided_at: at(0), revision: r.revision + 1, refuse_reason_code: args.p_reason_code, refuse_note: args.p_note ?? null });
      return ok({ ok: true, request: r });
    }
    case 'mcy_owner_teacher_deletion_approve': {
      const r = find(args.p_request_id);
      if (!r || r.status !== 'submitted') return err('PT409', 'request_not_open');
      if (r.revision !== args.p_expected_revision) return err('PT409', 'stale_revision');
      if (String(args.p_typed_code).trim().toUpperCase() !== r.request_code) return err('22023', 'code_mismatch');
      const c = counts(f);
      if (c.blockers > 0) return err('PT409', 'blockers_remain');
      if (c.cancelled_learners > 0 && args.p_learners_notified !== true) return err('PT409', 'learners_not_notified');
      Object.assign(r, { status: 'executing', decided_at: at(0), revision: r.revision + 1, counts_at_approval: c });
      return ok({ ok: true, request: r });
    }
    case 'mcy_owner_teacher_deletion_execute': {
      const r = find(args.p_request_id);
      if (!r) return err('22023', 'request_not_found');
      if (r.status === 'done') return ok({ ok: true, replayed: true, request: { ...r, teacher_name: null } });
      if (r.status !== 'executing') return err('PT409', 'request_not_open');
      if (f.executeHeld) {
        const reason = f.executeHeld; f.executeHeld = undefined;
        Object.assign(r, { last_error_code: reason, revision: r.revision + 1 });
        return ok({ ok: false, error: reason, request: r });
      }
      Object.assign(r, { status: 'done', executed_step: 6, last_error_code: null, revision: r.revision + 1, teacher_name: null });
      f.items.forEach(i => { i.visible = false; });
      return ok({ ok: true, request: r });
    }
    case 'mcy_owner_teacher_deletion_content': return contentPage(f, args);
    case 'mcy_content_transfer_owner': return transfer(f, args);
    default: return err('XX000', 'not in the fake');
  }
}

// ---- LC3d step 2: the content list (migration 20261211190055) and the move (20261211190157), as the UI needs them ----
const RANK: Record<string, number> = { course_group: 0, video_lesson: 1, reading_unit: 2 };
/** Without an LC3d catalog, the plain LC3 items are the teacher's loose approved lessons (rebuilt per read, so hides show). */
function cat(f: FakeDeletion): FakeContent {
  if (f.content) return f.content;
  const items: Record<string, FakeItem> = {};
  for (const i of f.items) items[i.id] = { kind: 'video_lesson', title: `Bài thử ${i.id.slice(10)}`, visible: i.visible, seq: 1, decision: 'approved', shownSeq: 1, owner: 'self' };
  return { items };
}
function contentRow(f: FakeDeletion, id: string, nested: boolean): Json {
  const c = cat(f); const it = c.items[id];
  const row: Json = { item_id: id, kind: it.kind, title: it.title, latest_seq: it.seq, latest_status: 'submitted', latest_decision: it.decision,
    approved_seq: it.decision === 'approved' ? it.seq : it.shownSeq, shown_seq: it.visible ? it.shownSeq : null, learner_visible: it.visible, visible: it.visible };
  if (!nested && it.kind === 'course_group') {
    const mine = (it.lessons || []).filter(l => c.items[l] && c.items[l].owner === 'self');
    row.lessons = mine.map(l => contentRow(f, l, true));
    row.other_lessons = (it.lessons || []).length - mine.length;
  }
  return row;
}
function contentRows(f: FakeDeletion): Json[] {
  const c = cat(f);
  const mine = Object.keys(c.items).filter(id => c.items[id].owner === 'self');
  const inCourse = new Set(mine.filter(id => c.items[id].kind === 'course_group').flatMap(id => c.items[id].lessons || []));
  const top = mine.filter(id => c.items[id].kind !== 'video_lesson' || !inCourse.has(id));
  top.sort((a, b) => (RANK[c.items[a].kind] - RANK[c.items[b].kind]) || c.items[a].title.localeCompare(c.items[b].title, 'vi') || (a < b ? -1 : 1));
  return top.map(id => contentRow(f, id, false));
}
function contentPage(f: FakeDeletion, args: Json) {
  const r = f.requests.find(x => x.id === args.p_request_id);
  if (!r) return err('22023', 'request_not_found');
  const open = r.status === 'submitted' || r.status === 'executing';
  const all = open ? contentRows(f) : [];
  const c = cat(f);
  let start = 0;
  if (args.p_cursor) {
    if (c.changeOnce) { c.changeOnce = false; return err('PT409', 'content_list_changed'); }
    const at0 = all.findIndex(x => x.item_id === args.p_cursor);
    if (at0 < 0) return err('PT409', 'content_list_changed');
    start = at0 + 1;
  }
  const limit = args.p_limit ?? 20;
  const rows = all.slice(start, start + limit);
  const next = start + limit < all.length ? rows[rows.length - 1].item_id : null;
  const ids = Object.keys(c.items);
  const mine = ids.filter(id => c.items[id].owner === 'self');
  const moved = ids.filter(id => c.items[id].owner !== 'self' && c.items[id].movedAt);
  const transferred = args.p_cursor || !open ? [] : moved.slice(0, 100).map(id => ({ item_id: id, kind: c.items[id].kind, title: c.items[id].title,
    to: c.items[id].owner === 'mcy' ? 'mcy' : 'teacher', at: c.items[id].movedAt }));
  const kind = (k: string) => mine.filter(id => c.items[id].kind === k).length;
  return ok({ ok: true, request_id: r.id, open, ...(f.leaverId !== undefined ? { teacher_id: open ? f.leaverId : null } : {}), rows, next_cursor: next, transferred,
    summary: open ? { courses: kind('course_group'), lessons: kind('video_lesson'), reading_units: kind('reading_unit'),
      visible: mine.filter(id => c.items[id].visible).length, hidden: mine.filter(id => !c.items[id].visible).length,
      pending_review: mine.filter(id => c.items[id].decision === 'pending').length, transferred: moved.length }
      : { courses: 0, lessons: 0, reading_units: 0, visible: 0, hidden: 0, pending_review: 0, transferred: 0 } });
}
function transfer(f: FakeDeletion, args: Json) {
  const c = f.content; if (!c) return err('22023', 'content_item_not_found');
  const ids = args.p_item_ids as string[];
  const to = (args.p_to_teacher_id as string | null) || 'mcy';
  if (ids.some(id => !c.items[id])) return err('22023', 'content_item_not_found');
  if (to !== 'mcy') {
    if (ids.some(id => c.items[id].kind === 'reading_unit')) return err('22023', 'content_kind_not_transferable');
    const t = (f.roster || []).find(x => x.user_id === to);
    if (!t || !(t.verified && t.role_active && t.profile_active)) return err('22023', 'teacher_not_active');
  }
  let moved = 0; let already = 0;
  for (const id of ids) {
    if (c.items[id].owner === to) { already++; continue; }
    c.items[id].owner = to; c.items[id].movedAt = at(0); moved++;
  }
  return ok({ ok: true, moved, already_there: already, shares_closed: 0, item_ids: ids });
}
/** The content workspace actions step 2 uses (owner-control-plane, outside the deletion handler). */
function plane(f: FakeDeletion, body: Json): { status: number; body: unknown } | null {
  const c = f.content;
  if (body.action === 'teacher_roster') { f.plane.push(body); return { status: 200, body: { teachers: f.roster || [], invites: [] } }; }
  if (body.action === 'set_visibility') {
    f.plane.push(body);
    const it = c && c.items[body.itemId];
    if (!it) return { status: 404, body: { error: 'content_item_not_found' } };
    const done = f.plane.filter(x => x.action === 'set_visibility').length - 1;
    if (c.visibilityLimitAfter !== undefined && done >= c.visibilityLimitAfter) return { status: 429, body: { error: 'content_limit_reached' } };
    const unchanged = !it.visible; it.visible = false;
    return { status: 200, body: { receipt: { item_id: body.itemId, seq: body.seq, visible: false, unchanged }, snapshotDeferred: true } };
  }
  if (body.action === 'sync_content_snapshot') { f.plane.push(body); return { status: 200, body: { synced: true } }; }
  if (body.action === 'read_content') {
    f.plane.push(body);
    const it = c && c.items[body.itemId];
    if (!it) return { status: 404, body: { error: 'content_item_not_found' } };
    const payload: Json = it.kind === 'course_group' ? { summary: 'Một khóa nhẹ nhàng cho buổi tối.', lessonIds: it.lessons || [] }
      : it.kind === 'reading_unit' ? { unitId: 'mcy.thu.doc', revision: 'r1', locale: 'vi-VN', title: it.title, intro: 'Đọc chậm, thở đều.', steps: [], media: [] }
      : { summary: 'Thả lỏng vai và lưng trong vài phút.', durationLabel: '8 phút', orientation: 'portrait', youtubeId: it.youtubeId || 'abcdefghijk' };
    return { status: 200, body: { version: { item_id: body.itemId, kind: it.kind, author_kind: 'teacher', author_label: 'Cô Lan Thử', seq: body.seq ?? it.seq,
      latest_seq: it.seq, title: it.title, payload, status: 'submitted', origin: 'authored', review: { decision: it.decision, revision: 1 } } } };
  }
  return null;
}

const env = (f: FakeDeletion) => (name: string) => name === 'MCY_LIVE_CLASSES_ENABLED' ? 'true'
  : name === 'MCY_LIVE_TEACHER_DELETION_ENABLED' ? (f.envOpen ? 'true' : 'false')
  : name === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined;
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const READ_AI = { config: { enabled: false, provider: 'openrouter', model_id: '', system_prompt: 'Fictional prompt with more than forty characters in it.',
  temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, environment: 'staging' };

export async function installOwnerDeletion(page: Page, f: FakeDeletion) {
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession());
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Json;
    if (f.gate) await f.gate(body);
    if (f.contentOff && (body.action === 'teacher_deletion_content_list' || body.action === 'teacher_deletion_content_transfer')) return reply(route, 404, { error: 'teacher_deletion_unavailable' });
    const a = await handleTeacherDeletionStaff(body, ownerId, { rpc: async (n: string, args: Json) => rpc(f, n, args) }, env(f));
    // The fake runtime has no Storage, so the handler adds no snapshot flag; the spec sets what the Edge would add after a real move.
    if (a && body.action === 'teacher_deletion_content_transfer' && a.status === 200 && f.transferSnapshot !== undefined && (a.body as Json).moved > 0) {
      return reply(route, 200, { ...(a.body as Json), snapshotSynced: f.transferSnapshot });
    }
    if (a) return reply(route, a.status, a.body);
    if (body.action === 'read_ai') return reply(route, 200, READ_AI);
    const p = plane(f, body);
    if (p) return reply(route, p.status, p.body);
    return reply(route, 400, { error: 'invalid_request' });
  });
}

export async function installTeacherDeletion(page: Page, f: FakeDeletion) {
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession(teacherId));
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route('**/functions/v1/teacher-control-plane', route => reply(route, 404, { error: 'not_available' }));
  await page.route('**/functions/v1/teacher-collaboration', async route => {
    const body = route.request().postDataJSON() as Json;
    const mine = own(f);
    if (f.goneAfterDone && mine && mine.status === 'done') return reply(route, 401, { error: 'authentication_required' });
    if (typeof body.action !== 'string' || !body.action.startsWith('teacher_deletion_')) return reply(route, 404, { error: 'not_available' });
    const a = await handleTeacherDeletionTeacher(body.action, body.payload ?? {}, teacherId, { rpc: async (n: string, args: Json) => rpc(f, n, args) }, env(f));
    return reply(route, a.status, a.status === 200 ? { result: a.body } : a.body);
  });
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Json;
    if (body.action === 'list_content') return reply(route, 200, { role: 'teacher', items: f.items.map(i => ({ kind: 'video', item_id: i.id, title: i.id, author_kind: 'teacher' })) });
    if (body.action === 'profile_read') return reply(route, 200, { public_name: 'Cô Lan Thử', draft: null, shown: null, pending: null, versions: [] });
    if (body.action === 'certificates_read') return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === 'certificate_public_read' || body.action === 'portrait_read') return reply(route, 200, { items: [] });
    return reply(route, 400, { error: 'invalid_request' });
  });
}

/** The Owner finishing the deletion while the teacher page is open (for state E). */
export function finishDeletion(f: FakeDeletion) {
  const r = own(f);
  if (r) Object.assign(r, { status: 'done', executed_step: 6, decided_at: r.decided_at || at(0), revision: r.revision + 1 });
}
