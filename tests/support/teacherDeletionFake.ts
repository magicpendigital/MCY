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
    cancelledLearners: 0, goneAfterDone: true, calls: [],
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
    default: return err('XX000', 'not in the fake');
  }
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
    const a = await handleTeacherDeletionStaff(body, ownerId, { rpc: async (n: string, args: Json) => rpc(f, n, args) }, env(f));
    if (a) return reply(route, a.status, a.body);
    if (body.action === 'read_ai') return reply(route, 200, READ_AI);
    if (body.action === 'teacher_roster') return reply(route, 200, { teachers: [] });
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
