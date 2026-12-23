// A fictional owner-control-plane for the LC0 staff specs (Owner tab "Lớp trực tuyến", teacher "Đợt học của tôi"). Fake data only:
// no staging, no key, no live call. Every live_* request goes through the REAL Edge reader (handleLiveStaff in
// supabase/functions/_shared/liveClasses.ts: unknown keys, shapes, error mapping) with a fake `rpc` that mirrors the SQL guards of
// migration 20261203141401 (owner_required, revisions, the teacher 24-hour rule, held only after the start, idempotent grants).
// UI evidence only: it proves nothing about RLS, the real database, roles or devices.
import type { Page, Route } from '@playwright/test';
import { handleLiveStaff } from '../../supabase/functions/_shared/liveClasses';
import { handleLiveProposalsStaff } from '../../supabase/functions/_shared/liveProposals';
import { endpoint, ownerId, ownerSession } from './aiOwnerFake';
import { answerStaffMfaOff } from './staffMfaOff';

export type Json = Record<string, any>;
export const HOUR = 3600 * 1000;
export const DAY = 24 * HOUR;
export const at = (ms: number) => new Date(Date.now() + ms).toISOString();
export const teacherId = '33333333-3333-4333-8333-333333333333';
export const otherTeacherId = '44444444-4444-4444-8444-444444444444';
export const learnerId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
export const learner2Id = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
const hex = (n: number) => n.toString(16).padStart(12, '0');
export const cid = (n: number) => `c0c0c0c0-0000-4000-8000-${hex(n)}`;
export const sid = (n: number) => `5e5e5e5e-0000-4000-8000-${hex(n)}`;
export const eid = (n: number) => `e1e1e1e1-0000-4000-8000-${hex(n)}`;
export const pid = (n: number) => `d0d0d0d0-0000-4000-8000-${hex(n)}`;

export type FakeLive = {
  role: 'owner' | 'teacher';
  actor: string;
  /** Env switch (handleLiveStaff answers 404 live_classes_unavailable when off). */
  envOpen: boolean;
  settings: Json;
  cohorts: Json[];
  sessions: Json[];
  links: Record<string, string>;
  entitlements: Json[];
  audit: Json[];
  /** teacher_roster answer rows (the existing Owner action). */
  teachers: Json[];
  /** Accounts that exist with a confirmed email (learner_not_found otherwise). */
  learners: string[];
  names: Record<string, string>;
  sharing: string[];
  keys: Record<string, string>;
  requests: Json[];
  /** One-off answer for an action (to show an error code). */
  fail?: Record<string, { code: string; message: string }>;
  /** LC2: env MCY_LIVE_TEACHER_PROPOSALS_ENABLED (live_proposals_unavailable when off). */
  proposalEnvOpen: boolean;
  /** LC2: private.mcy_live_settings.teacher_proposals_enabled (shares settings.revision with LC0). */
  proposalsOn: boolean;
  /** LC2 proposals as stored (owner view: teacher_id, note). */
  proposals: Json[];
  /** The teacher's reviewed, shown online courses (the only ones a proposal may name). */
  proposalCourses: Json[];
  /** Times (ms) of the teacher's counted writes (propose + update; withdraw is never counted). */
  proposalWrites: number[];
  proposalKeys: Record<string, { id: string; hash: string }>;
};

export function cohort(n: number, patch: Json = {}): Json {
  return { id: cid(n), kind: 'group', title: `Yoga buổi tối · đợt ${n}`, teacher_id: teacherId, max_learners: null, course_item_id: null,
    paid_sessions: null, auto_max_days: 120, timezone: 'Asia/Ho_Chi_Minh', status: 'open', revision: 1, created_at: at(-10 * DAY - n * HOUR), ...patch };
}
export function session(n: number, cohortN: number, startsIn: number, patch: Json = {}): Json {
  return { id: sid(n), cohort_id: cid(cohortN), seq: n, starts_at: at(startsIn), duration_minutes: 60, status: 'scheduled', status_reason: null,
    revision: 1, ...patch };
}
export function entitlement(n: number, cohortN: number, user: string, patch: Json = {}): Json {
  return { id: eid(n), user_id: user, subject_kind: 'cohort', cohort_id: cid(cohortN), course_item_id: null, source: 'manual_transfer',
    valid_from: at(-3 * DAY), valid_until: at(40 * DAY), valid_until_mode: 'auto', status: 'active', granted_by: ownerId, granted_at: at(-3 * DAY),
    reason_code: 'bank_transfer', note: null, revoked_at: null, revoke_reason_code: null, revision: 1, ...patch };
}

/** A stored LC2 proposal (owner view). */
export function proposal(n: number, patch: Json = {}): Json {
  const created = at(-n * HOUR - HOUR);
  return { id: pid(n), kind: 'group', title: `Thở chậm cuối tuần ${n}`, course_item_id: 'khoa-tho-cham', course_title: 'Khóa thở chậm (thử)',
    desired_sessions: 8, desired_capacity: 12, planned_first_session_at: at(5 * DAY), duration_minutes: 60, status: 'pending',
    decline_reason_code: null, cohort_id: null, has_note: false, revision: 1, created_at: created, updated_at: created, closed_at: null,
    teacher_id: teacherId, teacher_name: 'Cô Lan Thử', note: null, ...patch };
}

export function makeLive(patch: Partial<FakeLive> = {}): FakeLive {
  return {
    role: 'owner', actor: ownerId, envOpen: true,
    settings: { enabled: true, teacher_sharing_version: 'lc0-share-1', owner_grant_daily_limit: 20, link_read_daily_limit: 60,
      link_open_before_minutes: 15, link_close_after_minutes: 30, revision: 3 },
    cohorts: [], sessions: [], links: {}, entitlements: [], audit: [],
    teachers: [
      { user_id: teacherId, label: 'Cô Lan Thử', email: 'lan@example.test', verified: true, role_active: true, profile_active: true },
      { user_id: otherTeacherId, label: 'Thầy Minh Thử', email: 'minh@example.test', verified: true, role_active: true, profile_active: true },
      { user_id: '55555555-5555-4555-8555-555555555555', label: 'Cô Ngừng Dạy', email: 'off@example.test', verified: true, role_active: false, profile_active: true },
      { user_id: '66666666-6666-4666-8666-666666666666', label: 'Thầy Chưa Kích Hoạt', email: 'new@example.test', verified: false, role_active: true, profile_active: true },
    ],
    learners: [learnerId, learner2Id], names: { [learnerId]: 'Học viên An' }, sharing: [learnerId], keys: {}, requests: [],
    proposalEnvOpen: true, proposalsOn: true, proposals: [],
    proposalCourses: [{ item_id: 'khoa-tho-cham', title: 'Khóa thở chậm (thử)' }, { item_id: 'khoa-buoi-toi', title: 'Khóa yoga buổi tối (thử)' }],
    proposalWrites: [], proposalKeys: {},
    ...patch,
  };
}

const NAMES: Record<string, string> = { [teacherId]: 'Cô Lan Thử', [otherTeacherId]: 'Thầy Minh Thử' };
const err = (code: string, message: string) => ({ data: null, error: { code, message } });
const ok = (data: Json) => ({ data, error: null });
const stateOf = (e: Json) => e.status === 'revoked' ? 'revoked' : Date.parse(e.valid_from) > Date.now() ? 'scheduled'
  : e.valid_until && Date.parse(e.valid_until) <= Date.now() ? 'expired' : 'active';
const entJson = (e: Json) => ({ ...e, state: stateOf(e) });
const sessionJson = (s: Json, f: FakeLive) => ({ id: s.id, cohort_id: s.cohort_id, seq: s.seq, starts_at: s.starts_at, duration_minutes: s.duration_minutes,
  status: s.status, has_link: !!f.links[s.id], status_reason: s.status_reason, revision: s.revision });
const cohortJson = (c: Json) => ({ ...c, teacher_name: NAMES[c.teacher_id] ?? null });
const live = (e: Json) => e.status === 'active' && ['active', 'scheduled'].includes(stateOf(e));

function audit(f: FakeLive, action: string, objectId: string, reason: string | null, metadata: Json = {}) {
  f.audit.unshift({ occurred_at: new Date().toISOString(), actor_id: f.actor, action, object_table: null, object_id: objectId, reason,
    metadata: { by_role: f.role, ...metadata } });
}

function staffRead(f: FakeLive): Json {
  if (f.role === 'teacher' && !f.settings.enabled) return { enabled: false, role: 'teacher' };
  const mine = f.cohorts.filter(c => f.role === 'owner' || c.teacher_id === f.actor);
  return { enabled: f.settings.enabled, role: f.role, settings: f.role === 'owner' ? f.settings : null,
    link_window: { open_before_minutes: f.settings.link_open_before_minutes, close_after_minutes: f.settings.link_close_after_minutes },
    cohorts: mine.map(c => {
      const rows = f.entitlements.filter(e => e.cohort_id === c.id && live(e));
      const shown = f.role === 'owner' ? rows : rows.filter(e => f.sharing.includes(e.user_id));
      return { ...cohortJson(c), sessions: f.sessions.filter(s => s.cohort_id === c.id).sort((a, b) => a.seq - b.seq).map(s => sessionJson(s, f)),
        enrolled_count: rows.length, hidden_count: f.role === 'teacher' ? rows.length - shown.length : 0,
        roster: shown.map(e => f.role === 'owner'
          ? { entitlement_id: e.id, user_id: e.user_id, display_name: f.names[e.user_id] ?? null, valid_from: e.valid_from, valid_until: e.valid_until,
            valid_until_mode: e.valid_until_mode, state: stateOf(e), revision: e.revision, teacher_sharing: f.sharing.includes(e.user_id) }
          : { entitlement_id: e.id, display_name: f.names[e.user_id] ?? null, valid_from: e.valid_from, valid_until: e.valid_until, state: stateOf(e) }) };
    }) };
}

// ---- LC2 proposals: the guards of migration 20261210105118, reduced to what the screens meet -----------------------------------
const OWNER_ONLY_KEYS = ['teacher_id', 'teacher_name', 'note'];
const teacherView = (p: Json) => Object.fromEntries(Object.entries(p).filter(([k]) => OWNER_ONLY_KEYS.indexOf(k) < 0));
const pgTime = (v: string | null) => v === null ? null : new Date(v).toISOString();
const proposalSettings = (f: FakeLive) => ({ live_enabled: !!f.settings.enabled, teacher_proposals_enabled: f.proposalsOn, revision: f.settings.revision });
const recentWrites = (f: FakeLive) => f.proposalWrites.filter(t => t > Date.now() - DAY).length;
const sameContent = (p: Json, a: Json) => p.kind === a.p_kind && p.title === a.p_title && p.course_item_id === a.p_course_item_id
  && p.desired_sessions === a.p_desired_sessions && p.desired_capacity === a.p_desired_capacity
  && p.planned_first_session_at === pgTime(a.p_planned_first_session_at) && p.duration_minutes === a.p_duration_minutes
  && (a.p_note === null || (a.p_note === '' ? p.note === null : p.note === a.p_note));

function proposalRpc(f: FakeLive, name: string, a: Json): { data: Json | null; error: { code: string; message: string } | null } | null {
  const owner = f.role === 'owner';
  const on = !!f.settings.enabled && f.proposalsOn;
  const mine = (p: Json) => owner || p.teacher_id === f.actor;
  switch (name) {
    case 'mcy_live_proposals_read': {
      if (!owner) {
        if (!on) return ok({ enabled: false, role: 'teacher' });
        const list = f.proposals.filter(mine);
        return ok({ enabled: true, role: 'teacher', limits: { pending_max: 10, daily_writes_max: 20, pending: list.filter(p => p.status === 'pending').length,
          writes_24h: recentWrites(f) }, courses: f.proposalCourses, proposals: list.map(teacherView) });
      }
      const sorted = f.proposals.slice().sort((x, y) => (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1) || Date.parse(y.created_at) - Date.parse(x.created_at));
      return ok({ enabled: on, role: 'owner', settings: proposalSettings(f), proposals: sorted });
    }
    case 'mcy_teacher_live_proposal_save': {
      if (owner) return err('42501', 'teacher_required');
      if (!on) return err('42501', 'teacher_proposals_disabled');
      const courseOk = () => f.proposalCourses.some(c => c.item_id === a.p_course_item_id);
      const fields = (p: Json) => Object.assign(p, { kind: a.p_kind, title: a.p_title, course_item_id: a.p_course_item_id,
        course_title: (f.proposalCourses.find(c => c.item_id === a.p_course_item_id) ?? {}).title ?? null, desired_sessions: a.p_desired_sessions,
        desired_capacity: a.p_desired_capacity, planned_first_session_at: pgTime(a.p_planned_first_session_at), duration_minutes: a.p_duration_minutes });
      if (!a.p_proposal_id) {
        // Like the migration: the cleaned request with the planned time as epoch seconds (not the ISO text), so the same instant
        // written with another offset hashes the same.
        const hash = JSON.stringify([a.p_kind, a.p_title, a.p_course_item_id, a.p_note || null, a.p_desired_sessions, a.p_desired_capacity,
          a.p_planned_first_session_at ? Date.parse(a.p_planned_first_session_at) / 1000 : null, a.p_duration_minutes]);
        const seen = f.proposalKeys[a.p_idempotency_key];
        if (seen) return seen.hash === hash ? ok({ ...teacherView(f.proposals.find(p => p.id === seen.id)!), replayed: true }) : err('PT409', 'idempotency_key_reused');
        if (a.p_expected_revision !== 0) return err('PT409', 'stale_revision');
        if (a.p_planned_first_session_at && Date.parse(a.p_planned_first_session_at) <= Date.now()) return err('22023', 'invalid_request');
        if (f.proposals.filter(p => p.teacher_id === f.actor && p.status === 'pending').length >= 10 || recentWrites(f) >= 20) return err('PT429', 'proposal_limit_reached');
        if (!courseOk()) return err('22023', 'course_not_owned');
        const now = new Date().toISOString();
        const p = fields(proposal(0, { id: pid(f.proposals.length + 100), teacher_id: f.actor, note: a.p_note || null, has_note: !!a.p_note,
          created_at: now, updated_at: now }));
        f.proposals.unshift(p);
        f.proposalKeys[a.p_idempotency_key] = { id: p.id, hash };
        f.proposalWrites.push(Date.now());
        audit(f, 'live.cohort_propose', p.id, null);
        return ok({ ...teacherView(p), replayed: false });
      }
      const p = f.proposals.find(x => x.id === a.p_proposal_id && mine(x));
      if (!p) return err('22023', 'proposal_not_found');
      if (p.status !== 'pending') return err('PT409', 'proposal_closed');
      if (sameContent(p, a)) return ok({ ...teacherView(p), replayed: true });
      if (p.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      const keepsDate = pgTime(a.p_planned_first_session_at) === p.planned_first_session_at;
      if (!keepsDate && a.p_planned_first_session_at && Date.parse(a.p_planned_first_session_at) <= Date.now()) return err('22023', 'invalid_request');
      if (recentWrites(f) >= 20) return err('PT429', 'proposal_limit_reached');
      if (!courseOk()) return err('22023', 'course_not_owned');
      fields(p);
      if (a.p_note !== null) { p.note = a.p_note || null; p.has_note = !!a.p_note; }
      Object.assign(p, { revision: p.revision + 1, updated_at: new Date().toISOString() });
      f.proposalWrites.push(Date.now());
      audit(f, 'live.cohort_proposal_update', p.id, null);
      return ok({ ...teacherView(p), replayed: false });
    }
    case 'mcy_teacher_live_proposal_withdraw': {
      if (owner) return err('42501', 'teacher_required');
      if (!on) return err('42501', 'teacher_proposals_disabled');
      const p = f.proposals.find(x => x.id === a.p_proposal_id && mine(x));
      if (!p) return err('22023', 'proposal_not_found');
      if (p.status === 'withdrawn') return ok({ ...teacherView(p), replayed: true });
      if (p.status !== 'pending') return err('PT409', 'proposal_closed');
      if (p.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      const now = new Date().toISOString();
      Object.assign(p, { status: 'withdrawn', closed_at: now, updated_at: now, revision: p.revision + 1 });
      audit(f, 'live.cohort_proposal_withdraw', p.id, null);
      return ok({ ...teacherView(p), replayed: false });
    }
    case 'mcy_owner_live_proposal_decide': {
      // The Owner decides whatever the switches say (mcy_live_require_owner only), so proposals sent before a switch-off can still be handled.
      if (!owner) return err('42501', 'owner_required');
      const p = f.proposals.find(x => x.id === a.p_proposal_id);
      if (!p) return err('22023', 'proposal_not_found');
      const cohortOf = () => cohortJson(f.cohorts.find(c => c.id === p.cohort_id)!);
      if (a.p_decision === 'open' && p.status === 'opened') return ok({ ...p, replayed: true, cohort: cohortOf() });
      if (a.p_decision === 'decline' && p.status === 'declined' && p.decline_reason_code === a.p_reason_code) return ok({ ...p, replayed: true });
      if (p.status !== 'pending') return err('PT409', 'proposal_closed');
      if (p.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      const now = new Date().toISOString();
      if (a.p_decision === 'decline') {
        Object.assign(p, { status: 'declined', decline_reason_code: a.p_reason_code, closed_at: now, updated_at: now, revision: p.revision + 1 });
        audit(f, 'live.cohort_proposal_decline', p.id, a.p_reason_code);
        return ok({ ...p, replayed: false });
      }
      if (!f.proposalCourses.some(c => c.item_id === p.course_item_id)) return err('22023', 'course_not_reviewed');
      const days = a.p_auto_max_days ?? 120;
      if (p.kind === 'pt_1_1' && a.p_paid_sessions === null) return err('22023', 'paid_sessions_required');
      if (p.kind === 'pt_1_1' && a.p_paid_sessions * 7 > days) return err('22023', 'auto_max_days_too_short');
      const made = rpc(f, 'mcy_owner_live_cohort_save', { p_cohort_id: null, p_kind: p.kind, p_title: p.title, p_teacher_id: p.teacher_id,
        p_max_learners: a.p_max_learners, p_course_item_id: p.course_item_id, p_paid_sessions: a.p_paid_sessions, p_auto_max_days: days,
        p_status: 'open', p_expected_revision: 0 });
      if (made.error) return made;
      Object.assign(p, { status: 'opened', cohort_id: made.data!.id, closed_at: now, updated_at: now, revision: p.revision + 1 });
      audit(f, 'live.cohort_proposal_open', p.id, null, { cohort_id: made.data!.id });
      return ok({ ...p, replayed: false, cohort: made.data });
    }
    case 'mcy_owner_live_proposals_settings_set': {
      if (!owner) return err('42501', 'owner_required');
      if (a.p_enabled === f.proposalsOn) return ok({ ...proposalSettings(f), replayed: true });
      if (a.p_expected_revision !== f.settings.revision) return err('PT409', 'stale_revision');
      f.proposalsOn = a.p_enabled;
      f.settings = { ...f.settings, revision: f.settings.revision + 1 };
      audit(f, 'live.proposals_settings_update', 'settings', null);
      return ok({ ...proposalSettings(f), replayed: false });
    }
    default: return null;
  }
}

/** The SQL side, reduced to the guards the screens meet. */
function rpc(f: FakeLive, name: string, a: Json): { data: Json | null; error: { code: string; message: string } | null } {
  const proposalAnswer = proposalRpc(f, name, a);
  if (proposalAnswer) return proposalAnswer;
  const owner = f.role === 'owner';
  const ownerOnly = ['mcy_owner_live_settings_set', 'mcy_owner_live_cohort_save', 'mcy_owner_entitlement_grant', 'mcy_owner_entitlement_update',
    'mcy_owner_entitlement_revoke', 'mcy_owner_entitlements_read', 'mcy_owner_live_audit_read'];
  if (!owner && ownerOnly.includes(name)) return err('42501', 'owner_required');
  if (!owner && name !== 'mcy_live_staff_read' && !f.settings.enabled) return err('42501', 'feature_disabled');
  switch (name) {
    case 'mcy_live_staff_read': return ok(staffRead(f));
    case 'mcy_owner_live_settings_set':
      if (a.p_expected_revision !== f.settings.revision) return err('PT409', 'stale_revision');
      f.settings = { ...f.settings, enabled: a.p_enabled, revision: f.settings.revision + 1 };
      audit(f, 'live.settings_update', 'settings', null);
      return ok(f.settings);
    case 'mcy_owner_live_cohort_save': {
      const t = f.teachers.find(x => x.user_id === a.p_teacher_id);
      if (!t || !t.verified || !t.role_active || !t.profile_active) return err('22023', 'teacher_not_active');
      if (a.p_kind === 'pt_1_1' && a.p_max_learners !== null && a.p_max_learners !== 1) return err('22023', 'pt_1_1_max_is_one');
      if (!a.p_cohort_id) {
        if (a.p_expected_revision !== 0) return err('PT409', 'stale_revision');
        const c = cohort(f.cohorts.length + 100, { title: a.p_title, kind: a.p_kind, teacher_id: a.p_teacher_id,
          max_learners: a.p_kind === 'pt_1_1' ? 1 : a.p_max_learners, course_item_id: a.p_course_item_id, paid_sessions: a.p_paid_sessions,
          auto_max_days: a.p_auto_max_days ?? 120, status: a.p_status, created_at: new Date().toISOString() });
        f.cohorts.unshift(c);
        audit(f, 'live.cohort_create', c.id, null);
        return ok(cohortJson(c));
      }
      const c = f.cohorts.find(x => x.id === a.p_cohort_id);
      if (!c) return err('22023', 'cohort_not_found');
      if (c.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      if (c.status === 'finished' || c.status === 'cancelled') return err('PT409', 'cohort_closed');
      if (c.kind !== a.p_kind) return err('22023', 'cohort_kind_fixed');
      const enrolled = f.entitlements.filter(e => e.cohort_id === c.id && live(e)).length;
      if (a.p_max_learners !== null && a.p_max_learners < enrolled) return err('PT409', 'cohort_over_capacity');
      Object.assign(c, { title: a.p_title, teacher_id: a.p_teacher_id, max_learners: c.kind === 'pt_1_1' ? 1 : a.p_max_learners,
        course_item_id: a.p_course_item_id, paid_sessions: a.p_paid_sessions ?? c.paid_sessions, auto_max_days: a.p_auto_max_days ?? c.auto_max_days,
        status: a.p_status, revision: c.revision + 1 });
      audit(f, 'live.cohort_update', c.id, null);
      return ok(cohortJson(c));
    }
    case 'mcy_owner_entitlements_read':
      return ok({ entitlements: f.entitlements.filter(e => !a.p_cohort_id || e.cohort_id === a.p_cohort_id).map(entJson) });
    case 'mcy_owner_live_audit_read': return ok({ events: f.audit.slice(0, a.p_limit ?? 100) });
    case 'mcy_owner_entitlement_grant': {
      if (f.keys[a.p_idempotency_key]) return ok({ ...entJson(f.entitlements.find(e => e.id === f.keys[a.p_idempotency_key])!), replayed: true });
      if (!f.learners.includes(a.p_user_id)) return err('22023', 'learner_not_found');
      const c = f.cohorts.find(x => x.id === a.p_subject_ref);
      if (!c) return err('22023', 'cohort_not_found');
      if (c.status === 'finished' || c.status === 'cancelled') return err('PT409', 'cohort_closed');
      if (f.entitlements.some(e => e.cohort_id === c.id && e.user_id === a.p_user_id && live(e))) return err('PT409', 'entitlement_exists');
      const e = entitlement(f.entitlements.length + 100, 0, a.p_user_id, { cohort_id: c.id, source: a.p_source, valid_from: a.p_valid_from ?? new Date().toISOString(),
        valid_until: a.p_valid_until_mode === 'date' ? a.p_valid_until : at(30 * DAY), valid_until_mode: a.p_valid_until_mode === 'date' ? 'owner' : 'auto',
        granted_at: new Date().toISOString(), reason_code: a.p_reason_code, note: a.p_note });
      f.entitlements.push(e);
      f.keys[a.p_idempotency_key] = e.id;
      audit(f, 'entitlement.grant', e.id, a.p_reason_code, { cohort_id: c.id });
      return ok(entJson(e));
    }
    case 'mcy_owner_entitlement_update':
    case 'mcy_owner_entitlement_revoke': {
      const e = f.entitlements.find(x => x.id === a.p_entitlement_id);
      if (!e) return err('22023', 'entitlement_not_found');
      if (e.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      if (e.status === 'revoked') return err('PT409', 'entitlement_revoked');
      if (name === 'mcy_owner_entitlement_revoke') Object.assign(e, { status: 'revoked', revoked_at: new Date().toISOString(), revoke_reason_code: a.p_reason_code });
      else Object.assign(e, { valid_until: a.p_valid_until_mode === 'date' ? a.p_valid_until : at(30 * DAY), valid_until_mode: a.p_valid_until_mode === 'date' ? 'owner' : 'auto' });
      if (a.p_note !== null) e.note = a.p_note || null;
      e.revision += 1;
      audit(f, name === 'mcy_owner_entitlement_revoke' ? 'entitlement.revoke' : 'entitlement.update', e.id, a.p_reason_code, { cohort_id: e.cohort_id });
      return ok(entJson(e));
    }
    case 'mcy_live_session_save': {
      const existing = a.p_session_id ? f.sessions.find(s => s.id === a.p_session_id) : null;
      if (a.p_session_id && !existing) return err('22023', 'session_not_found');
      const c = f.cohorts.find(x => x.id === (existing ? existing.cohort_id : a.p_cohort_id));
      if (!c || (!owner && c.teacher_id !== f.actor)) return err('42501', owner ? 'owner_required' : 'staff_required');
      if (c.status === 'finished' || c.status === 'cancelled') return err('PT409', 'cohort_closed');
      if (a.p_meeting_url && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(a.p_meeting_url)) return err('22023', 'invalid_request');
      const start = Date.parse(a.p_starts_at);
      if (!existing) {
        if (a.p_expected_revision !== 0) return err('PT409', 'stale_revision');
        if (start <= Date.now()) return err('22023', 'invalid_time');
        if (!owner && start < Date.now() + DAY) return err('PT409', 'teacher_notice_24h');
        const s = session(f.sessions.length + 1, 0, 0, { id: sid(f.sessions.length + 100), cohort_id: c.id, seq: f.sessions.filter(x => x.cohort_id === c.id).length + 1,
          starts_at: a.p_starts_at, duration_minutes: a.p_duration_minutes });
        f.sessions.push(s);
        if (a.p_meeting_url) f.links[s.id] = a.p_meeting_url;
        audit(f, 'live.session_create', s.id, null, { cohort_id: c.id, seq: s.seq, late_notice: start < Date.now() + DAY });
        return ok({ ...sessionJson(s, f), changed: true });
      }
      if (existing.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      if (existing.status === 'held' || existing.status === 'cancelled') return err('PT409', 'session_closed');
      const moved = start !== Date.parse(existing.starts_at) || a.p_duration_minutes !== existing.duration_minutes;
      if (moved) {
        if (!a.p_reason) return err('22023', 'reason_required');
        if (!owner && Date.parse(existing.starts_at) < Date.now() + DAY) return err('PT409', 'teacher_notice_24h');
        if (!owner && start < Date.now() + DAY) return err('PT409', 'teacher_notice_24h');
        Object.assign(existing, { starts_at: a.p_starts_at, duration_minutes: a.p_duration_minutes, status: 'rescheduled', status_reason: a.p_reason });
      }
      if (a.p_meeting_url === '') delete f.links[existing.id];
      else if (a.p_meeting_url) f.links[existing.id] = a.p_meeting_url;
      existing.revision += 1;
      audit(f, moved ? 'live.session_reschedule' : 'live.session_link_set', existing.id, null, { cohort_id: c.id, seq: existing.seq });
      return ok({ ...sessionJson(existing, f), changed: true });
    }
    case 'mcy_live_session_set_status': {
      const s = f.sessions.find(x => x.id === a.p_session_id);
      if (!s) return err('22023', 'session_not_found');
      const c = f.cohorts.find(x => x.id === s.cohort_id)!;
      if (!owner && c.teacher_id !== f.actor) return err('42501', 'staff_required');
      if (s.revision !== a.p_expected_revision) return err('PT409', 'stale_revision');
      if (s.status === 'held' || s.status === 'cancelled') return err('PT409', 'session_closed');
      if (a.p_status === 'held' && Date.parse(s.starts_at) > Date.now()) return err('PT409', 'session_not_started');
      if (a.p_status === 'cancelled') {
        if (!a.p_reason) return err('22023', 'reason_required');
        if (!owner && Date.parse(s.starts_at) < Date.now() + DAY) return err('PT409', 'teacher_notice_24h');
      }
      Object.assign(s, { status: a.p_status, status_reason: a.p_status === 'cancelled' ? a.p_reason : s.status_reason, revision: s.revision + 1 });
      audit(f, a.p_status === 'held' ? 'live.session_held' : 'live.session_cancel', s.id, null, { cohort_id: c.id, seq: s.seq });
      return ok(sessionJson(s, f));
    }
    default: return err('XX000', 'not in the fake');
  }
}

const env = (f: FakeLive) => (name: string) => name === 'MCY_LIVE_CLASSES_ENABLED' ? (f.envOpen ? 'true' : 'false')
  : name === 'MCY_LIVE_TEACHER_PROPOSALS_ENABLED' ? (f.proposalEnvOpen ? 'true' : 'false')
  : name === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined;

/** Answers one owner-control-plane body, or null when the action is not live_* / teacher_roster / list_content / read_ai. */
export async function answer(f: FakeLive, body: Json): Promise<{ status: number; body: Json } | null> {
  const server = { rpc: async (name: string, args: Json) => {
    const forced = f.fail?.[String(body.action)];
    if (forced) return { data: null, error: forced };
    return rpc(f, name, args);
  } };
  const liveAnswer = await handleLiveStaff(body, f.actor, server, env(f)) ?? await handleLiveProposalsStaff(body, f.actor, server, env(f));
  if (liveAnswer) return liveAnswer;
  if (body.action === 'read_ai') return f.role === 'owner'
    ? { status: 200, body: { config: { enabled: false, provider: 'openrouter', model_id: '', system_prompt: 'Fictional prompt with more than forty characters in it.',
      temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1 }, models: null, environment: 'staging' } }
    : { status: 403, body: { error: 'owner_required' } };
  if (body.action === 'teacher_roster') return f.role === 'owner' ? { status: 200, body: { teachers: f.teachers } } : { status: 403, body: { error: 'owner_required' } };
  if (body.action === 'list_content') return { status: 200, body: { role: f.role, items: f.role === 'owner'
    ? [{ kind: 'course_group', item_id: 'khoa-buoi-toi', title: 'Khóa yoga buổi tối (thử)' }] : [] } };
  return null;
}

const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export async function installOwner(page: Page, f: FakeLive) {
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession());
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Json;
    f.requests.push(body);
    const a = await answer(f, body);
    return a ? reply(route, a.status, a.body) : reply(route, 400, { error: 'invalid_request' });
  });
}

export async function openOwnerLive(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Lớp trực tuyến', exact: true }).click();
  await page.getByRole('region', { name: 'Lớp trực tuyến' }).waitFor({ timeout: 30_000 });
}

export async function installTeacher(page: Page, f: FakeLive) {
  f.role = 'teacher';
  f.actor = teacherId;
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession(teacherId));
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route('**/functions/v1/teacher-control-plane', route => { if (answerStaffMfaOff(route, (route.request().postDataJSON() as Json | null)?.action, 'teacher')) return; return reply(route, 404, { error: 'not_available' }); });   // the teacher workspace reads get_agreement_status (switch off) before anything else
  await page.route('**/functions/v1/teacher-collaboration', route => reply(route, 404, { error: 'not_available' }));
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON() as Json;
    f.requests.push(body);
    const a = await answer(f, body);
    if (a) return reply(route, a.status, a.body);
    if (body.action === 'profile_read') return reply(route, 200, { public_name: 'Cô Lan Thử', draft: null, shown: null, pending: null, versions: [] });
    if (body.action === 'certificates_read') return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === 'certificate_public_read' || body.action === 'portrait_read') return reply(route, 200, { items: [] });
    return reply(route, 400, { error: 'invalid_request' });
  });
}

export async function openTeacherLive(page: Page) {
  await page.goto('/?workspace=teacher');
  await page.getByRole('button', { name: 'Đợt học của tôi' }).click();
  await page.getByRole('region', { name: 'Đợt học của tôi' }).waitFor({ timeout: 30_000 });
}

/** The live_* writes the page sent, without reads. */
export const writes = (f: FakeLive) => f.requests.filter(b => typeof b.action === 'string' && b.action.startsWith('live_')
  && !['live_staff_read', 'live_entitlements_read', 'live_audit_read', 'live_proposals_read'].includes(b.action));

export async function openTeacherProposals(page: Page) {
  await page.goto('/?workspace=teacher');
  await page.getByRole('button', { name: 'Đề xuất lớp', exact: true }).click();
  await page.getByRole('region', { name: 'Đề xuất của tôi' }).waitFor({ timeout: 30_000 });
}
