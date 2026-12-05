// A fictional owner-control-plane for the S6 Owner AI screen specs. Fake data only: no key, no provider, no live call.
// The shapes follow supabase/functions/_shared/aiBudgetOwner.ts (read_ai_budget, set_ai_*, read_ai_models, save_ai v2).
import type { Page, Route } from '@playwright/test';

export const endpoint = 'https://mcy-playwright.invalid/functions/v1/owner-control-plane';
export const ownerId = '22222222-2222-4222-8222-222222222222';
const DAY = 24 * 60 * 60 * 1000;

export function ownerSession(id = ownerId) {
  return {access_token:`fictional-${id}`, refresh_token:'fictional-refresh', token_type:'bearer', expires_in:3600,
    expires_at:Math.floor(Date.now()/1000)+3600, user:{id,aud:'authenticated',role:'authenticated', email:'owner@example.test',
      email_confirmed_at:'2026-09-01T00:00:00Z', app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[],
      created_at:'2026-09-01T00:00:00Z'}};
}

export type Json = Record<string, any>;
export type FakeState = {
  config: Json;
  budget: Json;
  providers: Json[];
  models: Record<string, {status: number; body: Json}>;
  requests: Json[];
  /** Optional override per action: return a reply to short-circuit the fake. */
  override?: (body: Json, state: FakeState) => {status: number; body: Json} | undefined | Promise<{status: number; body: Json} | undefined>;
};

export const FP = { openrouter:'a1b2c3d4e5f6', anthropic:'0f1e2d3c4b5a', gemini:'9a8b7c6d5e4f' } as const;
const today = () => { const d = new Date(Date.now() + 7*3600*1000); return d.toISOString().slice(0,10); };

export function provider(id: 'openrouter'|'anthropic'|'gemini', opts: {key?: boolean; privacy?: boolean; mode?: 'paid'|'free_test'|'none'; freeTierExpiresAt?: string|null; freeTierExpired?: boolean} = {}): Json {
  const key = opts.key ?? true;
  const privacy = opts.privacy ?? key;
  const mode = opts.mode ?? (privacy ? 'paid' : 'none');
  const kinds = id === 'gemini'
    ? [{kind:'privacy',current:privacy},{kind:'paid_tier_no_logs',current:mode==='paid'},{kind:'free_tier_test',current:mode==='free_test'}]
    : [{kind:'privacy',current:privacy}];
  return {provider:id, keyConfigured:key, keyFingerprint:key ? FP[id] : null, ackTextVersion:`${id}-ack-plan-2026-12-05`,
    freeTierAckTextVersion: id === 'gemini' ? 'gemini-free-tier-test-plan-2026-12-05' : null, acknowledgements:kinds,
    mode: id === 'gemini' ? mode : (privacy ? 'paid' : 'none'), acknowledgementsCurrent: id === 'gemini' ? mode !== 'none' : privacy,
    freeTierExpiresAt: opts.freeTierExpiresAt ?? null, freeTierExpired: opts.freeTierExpired ?? false};
}

export function price(providerId: string, modelId: string, input: number, output: number, extra: Json = {}): Json {
  return {provider:providerId, model_id:modelId, free_tier:false, input_micro_usd_per_mtok:input, output_micro_usd_per_mtok:output,
    fee_factor: providerId === 'openrouter' ? 1.055 : 1, source_url:`https://${providerId}.example.test/docs/pricing/models`, observed_on:today(),
    stale:false, revision:1, recorded_at:new Date().toISOString(), ...extra};
}

export function makeState(patch: Partial<FakeState> = {}): FakeState {
  const now = Date.now();
  return {
    config: {enabled:false, provider:'openrouter', model_id:'', system_prompt:'Fictional legacy prompt with more than forty characters.',
      temperature:0.3, max_output_tokens:320, per_user_daily_limit:10, global_daily_limit:100, version_no:2},
    budget: {budget_day:today(), daily_cap_micro_usd:1_000_000, cap_enabled:true, cap_revision:7, cap_updated_at:new Date(now - DAY).toISOString(),
      spent_micro_usd:790_000, held_micro_usd:30_000, remaining_micro_usd:180_000, warning:true, settled_count:41, held_count:2,
      expired_hold_count:0, blocked_count:3, free_tier_attempt_count:0,
      prices:[price('openrouter','fictional/model-a',140_000,280_000), price('anthropic','claude-fictional-1',3_000_000,15_000_000, {stale:true, observed_on:'2026-10-01'})],
      acknowledgements:[
        {provider:'openrouter',ack_kind:'privacy',text_version:'openrouter-ack-plan-2026-12-05',key_fingerprint:FP.openrouter,acknowledged_at:new Date(now - DAY).toISOString(),expires_at:null,expired:false},
        {provider:'anthropic',ack_kind:'privacy',text_version:'anthropic-ack-plan-2026-12-05',key_fingerprint:FP.anthropic,acknowledged_at:new Date(now - DAY).toISOString(),expires_at:null,expired:false},
      ],
      priority:{providers:['openrouter','anthropic','gemini'], models:[{provider:'openrouter',model_id:'fictional/model-a'},{provider:'anthropic',model_id:'claude-fictional-1'}], revision:4, updated_at:new Date(now - DAY).toISOString()}},
    providers:[provider('openrouter'), provider('anthropic'), provider('gemini',{key:false})],
    models: {
      openrouter:{status:200, body:{provider:'openrouter', truncated:false, models:[
        {id:'fictional/model-a',name:'Fictional Model A',inputCostPerToken:'0.00000014',outputCostPerToken:'0.00000028'},
        {id:'fictional/model-b',name:'Fictional Model B',inputCostPerToken:'0.00000025',outputCostPerToken:'0.000001'},
        {id:'fictional/model-c',name:'Fictional Model C'}]}},
      anthropic:{status:200, body:{provider:'anthropic', truncated:false, models:[{id:'claude-fictional-1',name:'Claude Fictional 1'}]}},
      gemini:{status:409, body:{error:'ai_key_missing'}},
    },
    requests: [],
    ...patch,
  };
}

async function handle(body: Json, state: FakeState): Promise<{status: number; body: Json}> {
  const custom = await state.override?.(body, state);
  if (custom) return custom;
  const b = state.budget;
  switch (body.action) {
    case 'read_ai': return {status:200, body:{config:state.config, models:null, spendControlApproved:false, enableGateOpen:false, environment:'staging'}};
    case 'read_ai_budget': return {status:200, body:{budget:b, providers:state.providers}};
    case 'read_ai_models': return state.models[body.provider] ?? {status:503, body:{error:'models_unavailable'}};
    case 'set_ai_budget_cap':
      if (body.expectedRevision !== b.cap_revision) return {status:409, body:{error:'revision_conflict'}};
      if (!body.capEnabled && !body.confirmNoCap) return {status:409, body:{error:'no_cap_unconfirmed', confirmationRequired:'no_cap'}};
      Object.assign(b, {daily_cap_micro_usd:body.dailyCapMicroUsd, cap_enabled:body.capEnabled, cap_revision:b.cap_revision+1,
        remaining_micro_usd: body.capEnabled ? Math.max(0, body.dailyCapMicroUsd - b.spent_micro_usd - b.held_micro_usd) : null, cap_updated_at:new Date().toISOString()});
      return {status:200, body:{cap:{daily_cap_micro_usd:b.daily_cap_micro_usd, cap_enabled:b.cap_enabled, revision:b.cap_revision}}};
    case 'set_ai_priority':
      if (body.expectedRevision !== b.priority.revision) return {status:409, body:{error:'revision_conflict'}};
      b.priority = {providers:body.providers, models:body.models.map((m: Json) => ({provider:m.provider, model_id:m.modelId})), revision:b.priority.revision+1, updated_at:new Date().toISOString()};
      return {status:200, body:{order:b.priority}};
    case 'set_ai_model_price': {
      const existing = b.prices.find((p: Json) => p.provider === body.provider && p.model_id === body.modelId);
      if ((existing?.revision ?? 0) !== body.expectedRevision) return {status:409, body:{error:'revision_conflict'}};
      if (existing && !body.confirmLargeChange) {
        const big = (a: number, c: number) => a > 0 && c > 0 && Math.max(a,c)/Math.min(a,c) > 5;
        if (big(existing.input_micro_usd_per_mtok, body.inputMicroUsdPerMtok) || big(existing.output_micro_usd_per_mtok, body.outputMicroUsdPerMtok))
          return {status:409, body:{error:'price_change_unconfirmed', confirmationRequired:'large_change'}};
      }
      if (existing && existing.input_micro_usd_per_mtok === body.inputMicroUsdPerMtok && existing.output_micro_usd_per_mtok === body.outputMicroUsdPerMtok
        && existing.observed_on !== body.observedOn && !body.confirmUnchangedReverified)
        return {status:409, body:{error:'price_reverify_unconfirmed', confirmationRequired:'unchanged_reverified'}};
      const row = price(body.provider, body.modelId, body.inputMicroUsdPerMtok, body.outputMicroUsdPerMtok,
        {free_tier:body.freeTier, source_url:body.sourceUrl, observed_on:body.observedOn, revision:(existing?.revision ?? 0)+1});
      b.prices = [...b.prices.filter((p: Json) => p !== existing), row];
      return {status:200, body:{price:row}};
    }
    case 'set_ai_provider_ack': {
      const p = state.providers.find(x => x.provider === body.provider);
      if (body.acknowledged && body.textVersion !== (body.kind === 'free_tier_test' ? p.freeTierAckTextVersion : p.ackTextVersion)) return {status:409, body:{error:'ack_text_outdated'}};
      const dbKind = body.kind === 'paid_tier_no_logs' ? 'paid_project' : body.kind;
      b.acknowledgements = b.acknowledgements.filter((a: Json) => !(a.provider === body.provider && a.ack_kind === dbKind));
      let expires: string | null = null;
      if (body.acknowledged) {
        expires = body.kind === 'free_tier_test' ? new Date(Date.now() + 30*DAY).toISOString() : null;
        b.acknowledgements.push({provider:body.provider, ack_kind:dbKind, text_version:body.textVersion, key_fingerprint:p.keyFingerprint, acknowledged_at:new Date().toISOString(), expires_at:expires, expired:false});
      }
      return {status:200, body:{acknowledgement:{provider:body.provider, ack_kind:dbKind, expires_at:expires}, freeTierExpiresAt:expires}};
    }
    case 'save_ai':
      if (body.config.version_no !== state.config.version_no) return {status:409, body:{error:'configuration_conflict'}};
      state.config = {...body.config, version_no:state.config.version_no+1};
      return {status:200, body:{config:state.config}};
    default: return {status:400, body:{error:'invalid_request'}};
  }
}

export async function installFake(page: Page, state: FakeState) {
  await page.addInitScript(value => localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value)), ownerSession());
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(endpoint, async (route: Route) => {
    const body = route.request().postDataJSON() as Json;
    state.requests.push(body);
    const answer = await handle(body, state);
    await route.fulfill({status:answer.status, contentType:'application/json', body:JSON.stringify(answer.body)});
  });
}

export async function openAiTab(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', {name:'Cấu hình AI', exact:true}).click();
  await page.getByRole('heading', {name:'Trợ lý AI — Cổng và ngân sách'}).waitFor();
}

export const inDays = (days: number) => new Date(Date.now() + days*DAY).toISOString();
