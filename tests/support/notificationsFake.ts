// A fictional LC1a notifications backend for tests/notifications-ui.spec.ts. Fake data only: no staging, no key, no live call.
// Every notify_* request goes through the REAL Edge readers (handleNotificationsLearner / handleNotificationsStaff in
// supabase/functions/_shared/notifications.ts: unknown keys, shapes, error mapping) with a fake `rpc` that mirrors the answers of
// migration 20261210105531 (switch off -> enabled:false, feature_disabled on writes, PT409 stale_revision, Owner-only settings).
// UI evidence only: it proves nothing about RLS, the SQL consent check, the real database, roles or devices.
import type { Page, Route } from '@playwright/test';
import { handleNotificationsLearner, handleNotificationsStaff } from '../../supabase/functions/_shared/notifications';
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from '../../src/backend/learnerData';
import { endpoint as ownerEndpoint, ownerId, ownerSession } from './aiOwnerFake';
import { answer as liveAnswer, makeLive, teacherId, type FakeLive } from './liveClassesFake';

export type Json = Record<string, any>;
export const origin = 'https://mcy-playwright.invalid';
export const learnerEndpoint = `${origin}/functions/v1/teacher-collaboration`;
export const learnerId = '77777777-7777-4777-8777-777777777777';
export const HOUR = 3600 * 1000;
export const at = (ms: number) => new Date(Date.now() + ms).toISOString();
const hex = (n: number) => n.toString(16).padStart(12, '0');
export const nid = (n: number) => `a1a1a1a1-0000-4000-8000-${hex(n)}`;
export const COHORT = 'c0c0c0c0-0000-4000-8000-000000000001';

export type FakeNotify = {
  actor: string;
  role: 'learner' | 'teacher' | 'owner';
  inAppEnabled: boolean;
  liveEnabled: boolean;
  dailyLimit: number;
  revision: number;
  consentVersion: string;
  /** Server-side consent_current for reminders (the SQL check of the latest notifications event). */
  consentCurrent: boolean;
  prefs: { reminder_day: boolean; access_ending: boolean; pt_left: boolean; revision: number };
  items: { learner: Json[]; staff: Json[] };
  folded: { learner: Json[]; staff: Json[] };
  /** Forced error per rpc name ({code, message}); one-off unless `sticky` (dev StrictMode runs each effect twice); `network` drops the request. */
  fail: Record<string, { code: string; message: string; sticky?: boolean } | 'network'>;
  requests: Json[];
  /** Notification consent the learner fixture restores (purpose state + policy version). */
  consent: { granted: boolean; version: string };
  consentWrites: Json[];
};

export function item(n: number, kind: string, payload: Json, patch: Json = {}): Json {
  return { id: nid(n), kind, subject_kind: 'session', subject_id: null, cohort_id: COHORT, payload, created_at: at(-n * HOUR), read: false,
    cohort_title: 'Đợt 1', cohort_kind: 'group', ...patch };
}

export function makeNotify(patch: Partial<FakeNotify> = {}): FakeNotify {
  return {
    actor: learnerId, role: 'learner', inAppEnabled: true, liveEnabled: true, dailyLimit: 10, revision: 2,
    consentVersion: 'notifications-review-0.2', consentCurrent: true,
    prefs: { reminder_day: true, access_ending: true, pt_left: true, revision: 0 },
    items: { learner: [], staff: [] }, folded: { learner: [], staff: [] }, fail: {}, requests: [],
    consent: { granted: true, version: CONSENT_POLICY_VERSIONS.notifications }, consentWrites: [],
    ...patch,
  };
}

const ok = (data: Json) => ({ data, error: null });
const err = (code: string, message: string) => ({ data: null, error: { code, message } });
const open = (f: FakeNotify) => f.inAppEnabled && f.liveEnabled;
const scopeOf = (args: Json): 'learner' | 'staff' => args.p_scope === 'staff' ? 'staff' : 'learner';

function rpc(f: FakeNotify, name: string, args: Json) {
  const forced = f.fail[name];
  if (forced && forced !== 'network') { if (!forced.sticky) delete f.fail[name]; return err(forced.code, forced.message); }
  switch (name) {
    case 'mcy_notify_my_list': {
      if (!open(f)) return ok({ enabled: false, items: [], has_more: false, unread: 0, folded: [] });
      const scope = scopeOf(args);
      const all = f.items[scope].slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      const start = args.p_before_id ? all.findIndex(i => i.id === args.p_before_id) + 1 : 0;
      const limit = Number(args.p_limit ?? 30);
      const page = all.slice(start, start + limit);
      return ok({ enabled: true, items: page, has_more: all.length > start + limit, unread: f.items[scope].filter(i => !i.read).length,
        folded: start === 0 ? f.folded[scope] : [] });
    }
    case 'mcy_notify_my_unread': {
      if (!open(f)) return ok({ enabled: false, unread: 0, folded_unread: 0 });
      const scope = scopeOf(args);
      return ok({ enabled: true, unread: f.items[scope].filter(i => !i.read).length, folded_unread: f.folded[scope].reduce((s, r) => s + r.unread, 0) });
    }
    case 'mcy_notify_my_mark_read': {
      if (!open(f)) return err('42501', 'feature_disabled');
      const scope = scopeOf(args);
      let marked = 0;
      for (const i of f.items[scope]) if (!i.read && (args.p_all === true || (args.p_ids ?? []).includes(i.id))) { i.read = true; marked++; }
      if (args.p_all === true) for (const r of f.folded[scope]) r.unread = 0;
      return ok({ ok: true, marked });
    }
    case 'mcy_notify_my_prefs':
      return ok({ enabled: open(f), consent_version: f.consentVersion, consent_current: f.consentCurrent, ...f.prefs });
    case 'mcy_notify_my_prefs_set': {
      if (!open(f)) return err('42501', 'feature_disabled');
      if (args.p_expected_revision !== f.prefs.revision) return err('PT409', 'stale_revision');
      f.prefs = { reminder_day: args.p_reminder_day, access_ending: args.p_access_ending, pt_left: args.p_pt_left, revision: f.prefs.revision + 1 };
      return ok({ ok: true, ...f.prefs });
    }
    case 'mcy_owner_notify_settings_read':
    case 'mcy_owner_notify_settings_set': {
      if (f.role !== 'owner') return err('42501', 'owner_required');
      if (name === 'mcy_owner_notify_settings_set') {
        if (args.p_expected_revision !== f.revision) return err('PT409', 'stale_revision');
        f.inAppEnabled = args.p_in_app_enabled; f.dailyLimit = args.p_in_app_daily_per_user; f.consentVersion = args.p_consent_version; f.revision++;
      }
      return ok({ in_app_enabled: f.inAppEnabled, enabled_at: f.inAppEnabled ? at(-HOUR) : null, consent_version: f.consentVersion,
        in_app_daily_per_user: f.dailyLimit, revision: f.revision, updated_at: at(-HOUR), live_enabled: f.liveEnabled });
    }
    default: return err('XX000', 'not in the fake');
  }
}

// Same gate values as liveClassesFake: the Edge gate compares SUPABASE_URL with the staging URL. Only a string for the gate; every
// request to *.supabase.co is aborted by the routes below.
const env = (name: string) => name === 'MCY_LIVE_CLASSES_ENABLED' ? 'true'
  : name === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : undefined;
const server = (f: FakeNotify) => ({ rpc: async (name: string, args: Json) => rpc(f, name, args) });
const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const networkFail = (f: FakeNotify, body: Json) => {
  const name = { notify_list: 'mcy_notify_my_list', notify_unread: 'mcy_notify_my_unread', notify_prefs_get: 'mcy_notify_my_prefs',
    notify_settings_read: 'mcy_owner_notify_settings_read' }[String(body.action)];
  return !!name && f.fail[name] === 'network';
};

function learnerSession() {
  return { access_token: 'fictional-notify-learner', refresh_token: 'fictional-refresh', token_type: 'bearer', expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600, user: { id: learnerId, email: 'notify-learner@example.test', aud: 'authenticated', role: 'authenticated',
      email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, identities: [], created_at: '2026-01-01T00:00:00Z' } };
}

/** Learner web app, signed in as a fictional learner, everything else answered so the app loads quietly. */
export async function installLearner(page: Page, f: FakeNotify) {
  const s = learnerSession();
  const unexpected: string[] = [];
  await page.addInitScript(({ value }) => { if (!localStorage.getItem('sb-mcy-playwright-auth-token')) localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)); }, { value: s });
  await page.route('https://*.supabase.co/**', route => { unexpected.push('forbidden-staging-host'); return route.abort('blockedbyclient'); });
  await page.route(origin + '/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith('/profiles')) return route.fulfill({ json: { user_id: learnerId, display_name: 'Học viên Thử', locale: 'vi-VN', body_display_preference: 'neutral' } });
    if (pathname.endsWith('/get_my_consent_state')) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true, notifications: f.consent.granted } });
    if (pathname.endsWith('/get_my_consent_policy_versions')) return route.fulfill({ json: { ...CONSENT_POLICY_VERSIONS, notifications: f.consent.version } });
    if (pathname.endsWith('/record_my_consent')) {
      const body = request.postDataJSON() as Json;
      f.consentWrites.push(body);
      if (body.p_purpose === 'notifications') { f.consent = { granted: body.p_action === 'granted', version: body.p_policy_version }; f.consentCurrent = f.consent.granted && f.consent.version === f.consentVersion; }
      return route.fulfill({ json: { ok: true } });
    }
    if (pathname.endsWith('/checkins') || pathname.endsWith('/checkin_observations')) return route.fulfill({ json: [] });
    if (pathname.endsWith('/user')) return route.fulfill({ json: s.user });
    if (pathname.endsWith('/mcy-ai-assistant')) return route.fulfill({ json: { available: false, contractVersion: 'reviewed-practice-1' } });
    if (pathname.endsWith('/functions/v1/learner-practice')) return route.fulfill({ json: { result: { entries: [] } } });
    if (pathname.endsWith('/owner-control-plane')) return route.fulfill({ status: 403, json: { error: 'content_review_access_required' } });
    if (pathname.endsWith('/mcy-early-access')) return route.fulfill({ status: 404, json: { error: 'unavailable' } });
    if (pathname.endsWith('/content-published/manifest.json')) return route.fulfill({ status: 404, body: '' });
    if (request.url() === learnerEndpoint) {
      const body = request.postDataJSON() as { action: string; payload: Json };
      f.requests.push(body);
      if (body.action === 'workspace') return reply(route, 403, { error: 'collaboration_access_denied' });
      if (body.action === 'live_my_entitlements') return reply(route, 200, { result: { enabled: false, entitlements: [] } });
      if (body.action.startsWith('notify_')) {
        if (networkFail(f, body)) return route.abort('failed');
        const a = await handleNotificationsLearner(body.action, body.payload, learnerId, server(f), env);
        return a.status === 200 ? reply(route, 200, { result: a.body }) : reply(route, a.status, a.body);
      }
      return reply(route, 400, { error: 'invalid_collaboration_request' });
    }
    unexpected.push(pathname);
    return route.fulfill({ status: 500, json: { message: 'Unexpected fixture request' } });
  });
  return { unexpected };
}

export async function openProfile(page: Page) {
  await page.goto('/?mode=web');
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole('button', { name: 'Cá nhân', exact: true }).click();
  await page.locator('.mcy-account-home h1').filter({ hasText: 'Chào, Học viên Thử.' }).waitFor({ timeout: 30_000 });
}

async function staffRoute(page: Page, f: FakeNotify, live: FakeLive) {
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(ownerEndpoint, async route => {
    const body = route.request().postDataJSON() as Json;
    f.requests.push(body);
    if (networkFail(f, body)) return route.abort('failed');
    const n = await handleNotificationsStaff(body, f.actor, server(f), env);
    if (n) return reply(route, n.status, n.body);
    const a = await liveAnswer(live, body);
    if (a) return reply(route, a.status, a.body);
    if (body.action === 'profile_read') return reply(route, 200, { public_name: 'Cô Lan Thử', draft: null, shown: null, pending: null, versions: [] });
    if (body.action === 'certificates_read') return reply(route, 200, { items: [], badge: { on: false, accepted: 0, profile_approved: false } });
    if (body.action === 'certificate_public_read' || body.action === 'portrait_read') return reply(route, 200, { items: [] });
    return reply(route, 400, { error: 'invalid_request' });
  });
}

export async function installOwnerNotify(page: Page, f: FakeNotify) {
  f.role = 'owner'; f.actor = ownerId;
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession());
  await staffRoute(page, f, makeLive());
}

export async function installTeacherNotify(page: Page, f: FakeNotify) {
  f.role = 'teacher'; f.actor = teacherId;
  const live = makeLive({ role: 'teacher', actor: teacherId });
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession(teacherId));
  await page.route('**/functions/v1/teacher-control-plane', route => reply(route, 404, { error: 'not_available' }));
  await page.route('**/functions/v1/teacher-collaboration', route => reply(route, 404, { error: 'not_available' }));
  await staffRoute(page, f, live);
}

export const notifyCalls = (f: FakeNotify) => f.requests.filter(b => String(b.action).startsWith('notify_')).map(b => String(b.action));
