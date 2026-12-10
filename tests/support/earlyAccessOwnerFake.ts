// A fictional owner-control-plane for the E3 wave 2b Owner specs (tabs "Dùng thử sớm", "Góp ý" and "Nhật ký email"). Fake data only: no
// staging, no key, no live call. Shapes follow supabase/functions/_shared/earlyAccessContract.ts (mcy_program_json,
// mcy_program_member_json, the {program, active, waitlist, left, audit} detail), feedbackContract.ts (owner_feedback_*) and
// ownerContactCopyLogContract.ts (owner_contact_copy_log: rows already in the answer shape, keyset pages of 50).
// It refuses unknown or missing keys and bad shapes like the Edge, and mirrors the SQL guards (program_closed, ended,
// program_window_*, closes_at_past, program_has_members, program_already_opened, capacity_*), so client drift fails a spec.
// UI evidence only: it proves nothing about RLS, the real Edge function, roles or devices.
import type { Page, Route } from '@playwright/test';
import { endpoint, ownerSession } from './aiOwnerFake';

export type Json = Record<string, any>;
const DAY = 24 * 60 * 60 * 1000;
export const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

export type FakeProgram = { id: string; key: string; title: string; capacity: number; opens_at: string; closes_at: string;
  status: 'draft' | 'open' | 'closed'; closed_at: string | null; consent_text_version: string; revision: number; created_at: string; updated_at: string };
export type FakeMember = { member_id: string; program_id: string; status: 'active' | 'waitlist' | 'withdrawn' | 'removed'; allow_contact: boolean;
  display_name: string | null; email: string | null; joined_at: string; admitted_at: string | null; admit_source: string | null;
  ended_at: string | null; removed_reason: string | null; blocked_reenroll: boolean; seq: number };
export type FakeState = {
  programs: FakeProgram[];
  members: FakeMember[];
  audit: Json[];
  feedback: Json[];
  purgedFeedback: number;
  /** read_ai answer: 200 for the Owner, 403 for any other account. */
  owner: boolean;
  requests: Json[];
  /** "Chép email" audit rows the fake wrote (one per accepted copy, as private.mcy_owner_contact_copies). */
  copies: Json[];
  /** "Nhật ký email" rows, in the answer shape of mcy_owner_contact_copy_log (no email, no feedback text, short codes only). */
  log: Json[];
  /** Copies by this Owner in the last 24 hours, as the log answer reports them. */
  logMine24h: number;
  override?: (body: Json, state: FakeState) => {status: number; body: Json} | undefined;
  /** Holds one request until the returned promise settles (to test a late answer); the answer is computed after the hold. */
  hold?: (body: Json) => Promise<void> | undefined;
};

const hex = (n: number, len: number) => n.toString(16).padStart(len, '0');
export const pid = (n: number) => `aaaaaaaa-0000-4000-8000-${hex(n, 12)}`;
export const mid = (n: number) => `${hex(0x7c1e0000 + n, 8)}-1111-4111-8111-${hex(0xa0 + n, 12)}`;
export const fid = (n: number) => `${hex(0x1a2b0000 + n, 8)}-2222-4222-8222-${hex(n, 12)}`;

export function program(n: number, patch: Partial<FakeProgram> = {}): FakeProgram {
  return { id: pid(n), key: `dot-${n}-fake0000`, title: `Trợ lý Chút · đợt ${n}`, capacity: 20, opens_at: inDays(-7), closes_at: inDays(38),
    status: 'open', closed_at: null, consent_text_version: 'dts-1', revision: 3, created_at: inDays(-10), updated_at: inDays(-7), ...patch };
}

let seq = 0;
export function member(programN: number, n: number, patch: Partial<FakeMember> = {}): FakeMember {
  seq += 1;
  return { member_id: mid(n), program_id: pid(programN), status: 'active', allow_contact: false, display_name: null, email: null,
    joined_at: inDays(-5), admitted_at: inDays(-5), admit_source: 'auto_available', ended_at: null, removed_reason: null, blocked_reenroll: false,
    seq, ...patch };
}

export function feedbackItem(n: number, patch: Json = {}): Json {
  return { id: fid(n), kind: 'bug', body: `Góp ý thử số ${n}: nút lưu không phản hồi.`, status: 'new', owner_note: null, revision: 1,
    created_at: new Date(Date.now() - n * 3600 * 1000).toISOString(), updated_at: new Date(Date.now() - n * 3600 * 1000).toISOString(),
    from_account: true, contact_email: null, screen_hint: null, app_version: null, locale: null, ...patch };
}

export function makeState(patch: Partial<FakeState> = {}): FakeState {
  return { programs: [], members: [], audit: [], feedback: [], purgedFeedback: 0, owner: true, requests: [], copies: [], log: [], logMine24h: 0, ...patch };
}

function stateOf(p: FakeProgram): string {
  const now = Date.now();
  if (p.status === 'draft') return 'draft';
  if (p.status === 'closed') return 'closed';
  if (now < Date.parse(p.opens_at)) return 'upcoming';
  if (now >= Date.parse(p.closes_at)) return 'ended';
  return 'open';
}

function programJson(s: FakeState, p: FakeProgram): Json {
  const of = s.members.filter(m => m.program_id === p.id);
  return { ...p, feature_key: 'chut_assistant', state: stateOf(p), counts: {
    active: of.filter(m => m.status === 'active').length, waitlist: of.filter(m => m.status === 'waitlist').length,
    left: of.filter(m => m.status === 'withdrawn' || m.status === 'removed').length } };
}

function waitlistOf(s: FakeState, programId: string): FakeMember[] {
  return s.members.filter(m => m.program_id === programId && m.status === 'waitlist').sort((a, b) => a.seq - b.seq);
}

function memberJson(s: FakeState, m: FakeMember): Json {
  const position = m.status === 'waitlist' ? waitlistOf(s, m.program_id).indexOf(m) + 1 : null;
  // As migration 20261210014754: name and email only while contact is allowed and the member is active or waiting.
  const shown = m.allow_contact && (m.status === 'active' || m.status === 'waitlist');
  return { member_id: m.member_id, status: m.status, display_name: shown ? m.display_name : null, email: shown ? m.email : null,
    allow_contact: m.allow_contact, consent_version: 'dts-1', consented_at: m.joined_at, joined_at: m.joined_at, admitted_at: m.admitted_at,
    admit_source: m.admit_source, ended_at: m.ended_at, removed_reason: m.removed_reason, blocked_reenroll: m.blocked_reenroll, waitlist_position: position };
}

let auditId = 100;
function audit(s: FakeState, programId: string, action: string, before: Json | null, after: Json | null, memberId: string | null = null) {
  auditId += 1;
  s.audit.unshift({ id: auditId, program_id: programId, action, actor_kind: 'owner', member_id: memberId, before, after, created_at: new Date().toISOString() });
}

function admitHeads(s: FakeState, p: FakeProgram, source: string) {
  const active = () => s.members.filter(m => m.program_id === p.id && m.status === 'active').length;
  for (const m of waitlistOf(s, p.id)) {
    if (active() >= p.capacity) break;
    Object.assign(m, { status: 'active', admitted_at: new Date().toISOString(), admit_source: source });
  }
}

const err = (status: number, error: string) => ({ status, body: { error } });

// Keys per action, as supabase/functions/_shared/earlyAccessOwner.ts (required + optional; anything else or anything missing is
// invalid_request) and feedbackOwner.ts (allowed keys; feedbackId and expectedRevision checked per action). If the client
// drifts from the contract, the specs fail here instead of passing against a lenient fake.
const EA_KEYS: Record<string, { keys: string[]; optional?: string[] }> = {
  early_access_list: { keys: [] },
  early_access_get: { keys: ['programId'], optional: ['auditLimit'] },
  early_access_create: { keys: ['key', 'title', 'featureKey', 'capacity', 'opensAt', 'closesAt', 'status', 'consentTextVersion'] },
  early_access_update: { keys: ['programId', 'expectedRevision', 'title', 'opensAt', 'closesAt', 'status', 'consentTextVersion'] },
  early_access_add_capacity: { keys: ['programId', 'expectedRevision', 'delta'] },
  early_access_close: { keys: ['programId', 'expectedRevision'] },
  early_access_reopen: { keys: ['programId', 'expectedRevision'] },
  early_access_remove_member: { keys: ['memberId', 'reason', 'blockReenroll'] },
  early_access_drop_from_waitlist: { keys: ['memberId'] },
  early_access_admit_from_waitlist: { keys: ['programId', 'expectedRevision'] },
  early_access_copy_contact: { keys: ['memberId'] },
};
const FB_KEYS: Record<string, string[]> = {
  owner_feedback_list: ['kind', 'status', 'page'],
  owner_feedback_get: ['feedbackId'],
  owner_feedback_update: ['feedbackId', 'status', 'ownerNote', 'expectedRevision'],
  owner_feedback_delete: ['feedbackId', 'expectedRevision'],
  owner_feedback_copy_contact: ['feedbackId'],
};
/** Same limit as private.mcy_contact_copy_admit: 200 copies per Owner per rolling 24 hours. */
const COPY_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const LOG_KEYS = ['source', 'range', 'mine', 'before'];
const isInt = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isTime = (v: unknown) => typeof v === 'string' && TIME.test(v) && !Number.isNaN(Date.parse(v));
const isTitle = (v: unknown) => typeof v === 'string' && v === v.trim() && v.length >= 1 && v.length <= 120 && !/[\u0000-\u001f\u007f]/.test(v);
const REASONS = ['not_participating', 'conduct', 'duplicate_account', 'learner_request', 'other'];

/** Shape and type checks of the Edge, before any "RPC". Returns invalid_request (400) or null. */
function shapeError(body: Json): {status: number; body: Json} | null {
  const action = String(body.action);
  const present = Object.keys(body).filter(k => k !== 'action');
  const ea = EA_KEYS[action];
  if (ea) {
    const allowed = [...ea.keys, ...(ea.optional ?? [])];
    if (present.some(k => !allowed.includes(k)) || ea.keys.some(k => !present.includes(k))) return err(400, 'invalid_request');
    const ok = (['programId', 'memberId'].every(k => body[k] === undefined || (typeof body[k] === 'string' && UUID.test(body[k]))))
      && (body.expectedRevision === undefined || isInt(body.expectedRevision, 0, 2147483647))
      && (body.auditLimit === undefined || isInt(body.auditLimit, 1, 200))
      && (body.title === undefined || isTitle(body.title))
      && (body.opensAt === undefined || isTime(body.opensAt)) && (body.closesAt === undefined || isTime(body.closesAt))
      && (body.status === undefined || body.status === 'draft' || body.status === 'open')
      && (body.consentTextVersion === undefined || (typeof body.consentTextVersion === 'string' && /^[a-z0-9][a-z0-9.-]{0,31}$/.test(body.consentTextVersion)))
      && (body.key === undefined || (typeof body.key === 'string' && /^[a-z0-9][a-z0-9-]{2,47}$/.test(body.key)))
      && (body.featureKey === undefined || body.featureKey === 'chut_assistant')
      && (body.capacity === undefined || isInt(body.capacity, 1, 500))
      && (body.delta === undefined || (isInt(body.delta, -499, 499) && body.delta !== 0))
      && (body.reason === undefined || REASONS.includes(body.reason))
      && (body.blockReenroll === undefined || typeof body.blockReenroll === 'boolean');
    return ok ? null : err(400, 'invalid_request');
  }
  const fb = FB_KEYS[action];
  if (fb) {
    if (present.some(k => !fb.includes(k))) return err(400, 'invalid_request');
    if (action === 'owner_feedback_list') return null;
    if (typeof body.feedbackId !== 'string' || !UUID.test(body.feedbackId)) return err(400, 'invalid_request');
    if (action !== 'owner_feedback_get' && action !== 'owner_feedback_copy_contact' && !isInt(body.expectedRevision, 1, 2147483647)) return err(400, 'invalid_request');
    return null;
  }
  if (action === 'owner_contact_copy_log') {
    // As ownerContactCopyLog.ts: allowed keys only; source, range, mine and the cursor checked strictly.
    if (present.some(k => !LOG_KEYS.includes(k))) return err(400, 'invalid_request');
    const before = body.before;
    const ok = (body.source === undefined || body.source === null || body.source === 'program_member' || body.source === 'feedback')
      && (body.range === undefined || body.range === '7d' || body.range === '30d' || body.range === '12m')
      && (body.mine === undefined || typeof body.mine === 'boolean')
      && (before === undefined || before === null || (typeof before === 'object' && Object.keys(before).sort().join(',') === 'before_at,before_id'
        && isTime(before.before_at) && typeof before.before_id === 'string' && UUID.test(before.before_id)));
    return ok ? null : err(400, 'invalid_request');
  }
  return action === 'read_ai' ? null : err(400, 'invalid_request');
}

/** mcy_program_check_window: closing date required, after opening, at most 90 days after it, in the future. */
function windowError(opensAt: string, closesAt: string): {status: number; body: Json} | null {
  const open = Date.parse(opensAt), close = Date.parse(closesAt);
  if (close <= open) return err(400, 'program_window_invalid');
  if (close > open + 90 * DAY) return err(400, 'program_window_too_long');
  if (close <= Date.now()) return err(400, 'closes_at_past');
  return null;
}

/** The fake's answer to one request body (exported so a spec can check the fake itself against the contract). */
export function handle(body: Json, s: FakeState): {status: number; body: Json} {
  const shape = shapeError(body);
  if (shape) return shape;
  const custom = s.override?.(body, s);
  if (custom) return custom;
  if (body.action === 'read_ai') {
    return s.owner ? { status: 200, body: { config: { enabled: false, provider: 'openrouter', model_id: '', system_prompt: 'Fictional legacy prompt with more than forty characters.',
      temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 2 }, models: null, spendControlApproved: false,
      enableGateOpen: false, environment: 'staging' } } : err(403, 'owner_access_required');
  }
  if (!s.owner) return err(403, 'owner_access_required');
  const find = (id: unknown) => s.programs.find(p => p.id === id);
  const bump = (p: FakeProgram) => { p.revision += 1; p.updated_at = new Date().toISOString(); };
  switch (body.action) {
    case 'early_access_list':
      return { status: 200, body: { purged_members: 0, programs: s.programs.map(p => programJson(s, p)) } };
    case 'early_access_get': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      const of = s.members.filter(m => m.program_id === p.id);
      return { status: 200, body: { program: programJson(s, p),
        active: of.filter(m => m.status === 'active').map(m => memberJson(s, m)),
        waitlist: waitlistOf(s, p.id).map(m => memberJson(s, m)),
        left: of.filter(m => m.status === 'withdrawn' || m.status === 'removed').map(m => memberJson(s, m)),
        audit: s.audit.filter(a => a.program_id === p.id).slice(0, body.auditLimit ?? 50)
          .map(a => ({ id: a.id, action: a.action, actor_kind: a.actor_kind, member_id: a.member_id, before: a.before, after: a.after, created_at: a.created_at })) } };
    }
    case 'early_access_create': {
      const window = windowError(body.opensAt, body.closesAt);
      if (window) return window;
      if (s.programs.some(p => p.key === body.key)) return err(409, 'program_key_taken');
      const p = program(s.programs.length + 50, { key: body.key, title: body.title, capacity: body.capacity, opens_at: body.opensAt, closes_at: body.closesAt,
        status: body.status, consent_text_version: body.consentTextVersion, revision: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      s.programs.unshift(p);
      audit(s, p.id, 'program.create', null, { title: p.title });
      return { status: 200, body: programJson(s, p) };
    }
    case 'early_access_update': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      if (body.expectedRevision !== p.revision) return err(409, 'stale_revision');
      // Same order as mcy_program_update.
      if (p.status === 'closed') return err(409, 'program_closed');
      if (stateOf(p) === 'ended') return err(409, 'program_ended_create_new_wave');
      const window = windowError(body.opensAt, body.closesAt);
      if (window) return window;
      const of = s.members.filter(m => m.program_id === p.id);
      if (p.status === 'open' && body.status === 'draft' && of.length > 0) return err(409, 'program_has_members');
      if (body.consentTextVersion !== p.consent_text_version && of.some(m => m.status === 'active' || m.status === 'waitlist')) {
        return err(409, 'program_has_members');
      }
      if (stateOf(p) === 'open' && (Date.parse(body.opensAt) !== Date.parse(p.opens_at) || body.status === 'draft')) return err(409, 'program_already_opened');
      const before = { title: p.title, closes_at: p.closes_at };
      Object.assign(p, { title: body.title, opens_at: body.opensAt, closes_at: body.closesAt, status: body.status });
      bump(p);
      audit(s, p.id, 'program.update', before, { title: p.title, closes_at: p.closes_at });
      return { status: 200, body: programJson(s, p) };
    }
    case 'early_access_add_capacity': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      if (body.expectedRevision !== p.revision) return err(409, 'stale_revision');
      const next = p.capacity + body.delta;
      if (next < 1 || next > 500) return err(400, 'capacity_out_of_range');
      if (next < s.members.filter(m => m.program_id === p.id && m.status === 'active').length) return err(409, 'capacity_below_active');
      const before = p.capacity;
      p.capacity = next;
      bump(p);
      if (body.delta > 0) admitHeads(s, p, 'auto_waitlist_capacity');
      audit(s, p.id, 'program.capacity', { capacity: before }, { capacity: p.capacity });
      return { status: 200, body: programJson(s, p) };
    }
    case 'early_access_close': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      if (body.expectedRevision !== p.revision) return err(409, 'stale_revision');
      if (p.status !== 'open') return err(409, 'program_not_open');
      p.status = 'closed'; p.closed_at = new Date().toISOString(); bump(p);
      audit(s, p.id, 'program.close', null, null);
      return { status: 200, body: programJson(s, p) };
    }
    case 'early_access_reopen': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      if (body.expectedRevision !== p.revision) return err(409, 'stale_revision');
      if (p.status !== 'closed') return err(409, 'program_not_closed');
      if (Date.parse(p.closes_at) <= Date.now()) return err(409, 'program_ended_create_new_wave');
      p.status = 'open'; p.closed_at = null; bump(p);
      audit(s, p.id, 'program.reopen', null, null);
      return { status: 200, body: programJson(s, p) };
    }
    case 'early_access_remove_member': {
      const m = s.members.find(x => x.member_id === body.memberId);
      if (!m) return err(404, 'member_not_found');
      if (m.status !== 'active' && m.status !== 'waitlist') return err(409, 'member_not_live');
      const wasActive = m.status === 'active';
      Object.assign(m, { status: 'removed', removed_reason: body.reason, blocked_reenroll: body.blockReenroll === true, ended_at: new Date().toISOString() });
      const p = find(m.program_id)!;
      // No revision bump on a member change (mcy_program_remove_member); only a freed seat promotes the waitlist.
      if (wasActive) admitHeads(s, p, 'auto_waitlist_withdraw');
      audit(s, p.id, 'member.remove', null, { removed_reason: body.reason, blocked_reenroll: m.blocked_reenroll }, m.member_id);
      return { status: 200, body: { program: programJson(s, p), member: memberJson(s, m) } };
    }
    case 'early_access_drop_from_waitlist': {
      const m = s.members.find(x => x.member_id === body.memberId);
      if (!m) return err(404, 'member_not_found');
      if (m.status !== 'waitlist') return err(409, 'member_not_waitlisted');
      Object.assign(m, { status: 'removed', removed_reason: 'waitlist_dropped', ended_at: new Date().toISOString() });
      const p = find(m.program_id)!;
      audit(s, p.id, 'member.drop_waitlist', null, null, m.member_id);
      return { status: 200, body: { program: programJson(s, p), member: memberJson(s, m) } };
    }
    case 'early_access_admit_from_waitlist': {
      const p = find(body.programId);
      if (!p) return err(404, 'program_not_found');
      if (body.expectedRevision !== p.revision) return err(409, 'stale_revision');
      const head = waitlistOf(s, p.id)[0];
      if (!head) return err(409, 'waitlist_empty');
      // As mcy_program_admit_from_waitlist: the revision moves only when a seat has to be added.
      if (s.members.filter(m => m.program_id === p.id && m.status === 'active').length >= p.capacity) {
        if (p.capacity >= 500) return err(409, 'capacity_max');
        p.capacity += 1;
        bump(p);
      }
      Object.assign(head, { status: 'active', admitted_at: new Date().toISOString(), admit_source: 'owner' });
      audit(s, p.id, 'member.owner_admit', null, null, head.member_id);
      return { status: 200, body: { program: programJson(s, p), member: memberJson(s, head) } };
    }
    // "Chép email": the same order as mcy_owner_copy_*_contact (limit, row, live status, consent); an audit row only on success.
    case 'early_access_copy_contact': {
      if (s.copies.length >= COPY_LIMIT) return err(429, 'contact_copy_rate_limited');
      const m = s.members.find(x => x.member_id === body.memberId);
      if (!m) return err(404, 'member_not_found');
      if (m.status !== 'active' && m.status !== 'waitlist') return err(409, 'member_not_live');
      if (!m.allow_contact || !m.email) return err(409, 'contact_not_allowed');
      const copied_at = new Date().toISOString();
      s.copies.push({ source: 'program_member', id: m.member_id, copied_at });
      return { status: 200, body: { source: 'program_member', id: m.member_id, email: m.email, copied_at } };
    }
    case 'owner_feedback_copy_contact': {
      if (s.copies.length >= COPY_LIMIT) return err(429, 'contact_copy_rate_limited');
      const f = s.feedback.find(x => x.id === body.feedbackId);
      if (!f) return err(404, 'feedback_not_found');
      if (!f.from_account || !f.contact_email) return err(409, 'contact_not_allowed');
      const copied_at = new Date().toISOString();
      s.copies.push({ source: 'feedback', id: f.id, copied_at });
      return { status: 200, body: { source: 'feedback', id: f.id, email: f.contact_email, copied_at } };
    }
    case 'owner_feedback_list': {
      const of = s.feedback.filter(f => !body.kind || f.kind === body.kind);
      const counts = { new: 0, triaged: 0, done: 0 } as Json;
      for (const f of of) counts[f.status] += 1;
      const filtered = of.filter(f => !body.status || f.status === body.status);
      const page = body.page ?? 1;
      return { status: 200, body: { items: filtered.slice((page - 1) * 25, page * 25), total: filtered.length, page, page_size: 25,
        status_counts: counts, purged: s.purgedFeedback } };
    }
    case 'owner_feedback_get': {
      const f = s.feedback.find(x => x.id === body.feedbackId);
      return f ? { status: 200, body: { item: f } } : err(404, 'feedback_not_found');
    }
    case 'owner_feedback_update': {
      const f = s.feedback.find(x => x.id === body.feedbackId);
      if (!f) return err(404, 'feedback_not_found');
      if (body.expectedRevision !== f.revision) return err(409, 'feedback_changed');
      if (typeof body.ownerNote === 'string' && body.ownerNote.length > 2000) return err(400, 'owner_note_too_long');
      Object.assign(f, { status: body.status, owner_note: body.ownerNote, revision: f.revision + 1, updated_at: new Date().toISOString() });
      return { status: 200, body: { item: f } };
    }
    case 'owner_feedback_delete': {
      const f = s.feedback.find(x => x.id === body.feedbackId);
      if (!f) return err(404, 'feedback_not_found');
      if (body.expectedRevision !== f.revision) return err(409, 'feedback_changed');
      s.feedback = s.feedback.filter(x => x !== f);
      return { status: 200, body: { deleted: true, id: f.id } };
    }
    case 'owner_contact_copy_log': {
      const days = body.range === '7d' ? 7 : body.range === '12m' ? 365 : 30;
      const since = Date.now() - days * DAY;
      const order = (a: Json, b: Json) => (a.created_at === b.created_at ? (a.id < b.id ? 1 : -1) : (a.created_at < b.created_at ? 1 : -1));
      const inWindow = s.log.filter(r => Date.parse(r.created_at) >= since && (!body.mine || r.by_me)).sort(order);
      const filtered = inWindow.filter(r => !body.source || r.source === body.source)
        .filter(r => !body.before || r.created_at < body.before.before_at || (r.created_at === body.before.before_at && r.id < body.before.before_id));
      const items = filtered.slice(0, 50);
      const last = items[items.length - 1];
      return { status: 200, body: { items, next: filtered.length > 50 ? { before_at: last.created_at, before_id: last.id } : null,
        mine_24h: s.logMine24h, per_day: COPY_LIMIT,
        totals: { program_member: inWindow.filter(r => r.source === 'program_member').length, feedback: inWindow.filter(r => r.source === 'feedback').length },
        other_copiers: s.log.some(r => !r.by_me), since: new Date(since).toISOString() } };
    }
    default: return err(400, 'invalid_request');
  }
}

export async function installFake(page: Page, state: FakeState) {
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession());
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(endpoint, async (route: Route) => {
    const body = route.request().postDataJSON() as Json;
    state.requests.push(body);
    const held = state.hold?.(body);
    if (held) await held;
    const answer = handle(body, state);
    await route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) });
  });
}

export async function openOwnerTab(page: Page, name: 'Dùng thử sớm' | 'Góp ý' | 'Nhật ký email') {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('region', { name }).waitFor();
}
