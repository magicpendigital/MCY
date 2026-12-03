import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createOwnerControlPlaneHandler } from '../supabase/functions/_shared/ownerControlPlane.ts';
import { liveFailure, liveReasonCodes, liveStaffActions } from '../supabase/functions/_shared/liveClasses.ts';

// Static contract between the migration 20261203141401 (applied to staging 3/12) and the LC0 Edge (liveClasses.ts). Text checks and a
// fake rpc only: the PGlite rehearsal (tests/entitlements-cohorts-rehearsal.cjs) runs the SQL; neither proves staging privileges.
const sql = readFileSync(new URL('../supabase/migrations/20261203141401_entitlements_and_cohorts.sql', import.meta.url), 'utf8');
const edge = readFileSync(new URL('../supabase/functions/_shared/liveClasses.ts', import.meta.url), 'utf8');

const functions = new Map();
for (const m of sql.matchAll(/create function public\.(\w+)\(([^)]*)\)\s*returns jsonb language plpgsql security definer set search_path = '' as \$\$/g)) {
  const params = m[2].split(',').map(p => p.trim().split(/\s+/)).filter(p => p[0]);
  functions.set(m[1], { names: params.map(p => p[0]), types: params.map(p => p[1]).join(', ') });
}
const block = (start, end) => { const i = sql.indexOf(start); assert.ok(i >= 0, start); const j = sql.indexOf(end, i); assert.ok(j > i, end); return sql.slice(i, j); };

test('twelve public RPCs, each security definer with an empty search_path, revoked from clients and granted to service_role only', () => {
  const all = [...sql.matchAll(/create (?:or replace )?function public\.(\w+)/g)].map(m => m[1]);
  assert.equal(all.length, 12);
  assert.deepEqual([...functions.keys()].sort(), [...all].sort(), 'every public function has the definer header');
  const revoked = block('revoke all on function public.', 'from public, anon, authenticated;');
  const granted = block('grant execute on function public.', 'to service_role;');
  for (const [name, f] of functions) {
    assert.ok(revoked.includes(`public.${name}(${f.types})`), `revoke ${name}(${f.types})`);
    assert.ok(granted.includes(`public.${name}(${f.types})`), `grant ${name}(${f.types})`);
    assert.equal(f.names[0], 'p_actor', `${name} takes the actor first`);
  }
  assert.doesNotMatch(sql, /grant[^;]*\bto\s+(anon|authenticated|public)\b/i);
  assert.match(sql, /enabled boolean not null default false/, 'the DB switch is off by default');
});

test('every RPC the Edge calls exists with the exact parameter names the Edge sends', async () => {
  const bodies = {
    live_settings_set: { enabled: true, expectedRevision: 0 },
    live_cohort_save: { kind: 'group', title: 'Nhóm', teacherId: '6c000000-0000-4000-8000-000000000003', status: 'open', expectedRevision: 0 },
    live_entitlement_grant: { userId: '6c000000-0000-4000-8000-000000000002', subjectKind: 'course', subjectRef: 'course-1', validUntilMode: 'none',
      reasonCode: 'gift', idempotencyKey: 'contract-key-1' },
    live_entitlement_update: { entitlementId: '6c000000-0000-4000-8000-0000000000e1', validUntilMode: 'none', reasonCode: 'extension', expectedRevision: 1 },
    live_entitlement_revoke: { entitlementId: '6c000000-0000-4000-8000-0000000000e1', reasonCode: 'refund', expectedRevision: 1 },
    live_entitlements_read: {}, live_audit_read: {},
    live_session_save: { cohortId: '6c000000-0000-4000-8000-0000000000c1', startsAt: '2026-12-20T10:00:00Z', durationMinutes: 60, expectedRevision: 0 },
    live_session_set_status: { sessionId: '6c000000-0000-4000-8000-0000000000a1', status: 'held', expectedRevision: 1 },
    live_staff_read: {}, live_meeting_link: { sessionId: '6c000000-0000-4000-8000-0000000000a1' },
  };
  assert.deepEqual(Object.keys(bodies).sort(), [...liveStaffActions].sort());
  const calls = [];
  const handler = createOwnerControlPlaneHandler({
    env: name => name === 'SUPABASE_URL' ? 'https://mhumbczqrzutdnraafhs.supabase.co' : name === 'MCY_LIVE_CLASSES_ENABLED' ? 'true' : undefined,
    clients: () => ({ user: { auth: { getUser: async () => ({ data: { user: { id: '6c000000-0000-4000-8000-000000000001', email_confirmed_at: 'x' } }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); return { data: { ok: true, meeting_url: 'https://meet.example.test/a' }, error: null }; } } }),
    readModels: async () => [], readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false,
  });
  for (const [action, fields] of Object.entries(bodies)) {
    const r = await handler(new Request('https://edge.invalid', { method: 'POST', headers: { authorization: 'Bearer fictional', 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...fields }) }));
    assert.equal(r.status, 200, action);
  }
  for (const { name, args } of calls) {
    assert.ok(functions.has(name), name);
    assert.deepEqual(Object.keys(args).sort(), [...functions.get(name).names].sort(), name);
  }
  for (const name of ['mcy_my_entitlements']) assert.ok(edge.includes(`"${name}"`) && functions.has(name));
  const edgeRpcs = new Set([...edge.matchAll(/"(mcy_[a-z_]+)"/g)].map(m => m[1]));
  assert.deepEqual([...edgeRpcs].sort(), [...functions.keys()].sort(), 'the Edge uses exactly the twelve RPCs');
});

test('reason codes are the same fixed list on both sides (B3: no free text in the audit log)', () => {
  const m = sql.match(/mcy_live_reason_code_ok\(p_code text\)[\s\S]*?in \(([^)]*)\)/);
  assert.ok(m);
  const codes = [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]);
  assert.deepEqual(codes, [...liveReasonCodes]);
});

test('every business error the RPCs raise reaches the app under its own name', () => {
  // Guard triggers fire only on direct table writes, never by design from an RPC: a generic 403 is right for them.
  const guards = new Set(['entitlement_change_not_allowed', 'cohort_change_not_allowed', 'session_change_not_allowed', 'truncate_not_allowed']);
  const raised = new Set([...sql.matchAll(/errcode = '(\w+)', message = '(\w+)'/g)].map(m => `${m[1]}:${m[2]}`));
  assert.ok(raised.size > 30);
  for (const item of raised) {
    const [code, message] = item.split(':');
    if (guards.has(message)) continue;
    const answer = liveFailure({ code, message });
    assert.equal(answer.body.error, message, item);
    assert.equal(answer.status, { PT409: 409, PT429: 429, '42501': 403, '22023': message.endsWith('_not_found') ? 404 : 400 }[code], item);
  }
  for (const code of ['40001', '40P01', '23505', 'XX000']) assert.equal(liveFailure({ code, message: 'x' }).status, 503, code);
});

test('every meeting-link refusal the SQL can answer is a named Edge answer', () => {
  const denials = [...new Set([...sql.matchAll(/v_error := '(\w+)'/g)].map(m => m[1]))].sort();
  assert.deepEqual(denials, ['meeting_link_closed', 'meeting_link_missing', 'meeting_link_not_allowed', 'meeting_link_not_open', 'session_closed']);
  for (const name of denials) assert.ok(edge.includes(`"${name}"`), name);
  // The refusal is an answer, so its audit row is kept and counts toward the link quota.
  assert.match(sql, /'live\.meeting_link_denied'/);
  assert.match(sql, /mcy_live_recent\(p_actor, array\['live\.meeting_link_read', 'live\.meeting_link_denied'\]\)/);
  // QC G-2: over quota is an answer too (one trace row per actor per day), never a raise that rolls the trace back.
  assert.match(sql, /return jsonb_build_object\('ok', false, 'error', 'link_limit_reached'\)/);
  assert.doesNotMatch(sql, /message = 'link_limit_reached'/);
  assert.ok(edge.includes('"link_limit_reached"'));
});

test('QC G-2: both quota counts run under one per-actor advisory lock', () => {
  for (const fn of ['mcy_owner_entitlement_grant', 'mcy_live_meeting_link']) {
    const body = sql.split(`create function public.${fn}(`)[1].split('end $$;')[0];
    const lock = body.indexOf(`hashtextextended('mcy.live-quota:' || p_actor::text, 0)`);
    const count = body.indexOf('private.mcy_live_recent(p_actor');
    assert.ok(lock > 0 && count > lock, `${fn}: the quota lock comes before the count`);
  }
});

test('the Edge switch is off unless set to exactly "true"', () => {
  assert.match(edge, /env\("MCY_LIVE_CLASSES_ENABLED"\) === "true"/);
});
