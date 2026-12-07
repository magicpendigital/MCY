import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { ACTOR, harness, request } from "./fixtures/practice-harness.mjs";
import { chutHarness, chutRequest } from "./fixtures/chut-intent-harness.mjs";
import { earlyAccessAiMember, EARLY_ACCESS_AI_SOURCE_ENV } from "../supabase/functions/_shared/earlyAccessGate.ts";

// Early access 1a, step E2: the second source of the AI pilot cohort, next to the existing gate tests (practice-assistant,
// chut-layer3-safety). The env list MCY_AI_PILOT_ACTORS is unchanged; the second source is off unless MCY_AI_EARLY_ACCESS_SOURCE is
// "true"; it asks the database only when the env list did not match and the spend gate is open, and fails closed. Fictional ids.
const OTHER = "22222222-2222-4222-8222-222222222222";
const MEMBER_RPC = "mcy_program_feature_member";
const outsider = { id: OTHER, email_confirmed_at: "2026-01-01T00:00:00Z" };
const SOURCE_ON = { [EARLY_ACCESS_AI_SOURCE_ENV]: "true" };
const member = answer => async name => name === MEMBER_RPC ? (typeof answer === "function" ? answer() : answer) : undefined;
const names = h => h.calls.map(c => c.name);
const capability = async h => (await (await h.handler(request({ action: "capability" }))).json());

test("helper: off by default and for any value other than exactly \"true\"; one RPC with the actor and the closed feature key", async () => {
  const calls = [];
  const server = { rpc: async (name, args) => { calls.push({ name, args }); return { data: true, error: null }; } };
  for (const value of [undefined, "", "1", "TRUE", "yes"]) assert.equal(await earlyAccessAiMember(() => value, server, ACTOR), false, String(value));
  assert.equal(calls.length, 0);
  assert.equal(await earlyAccessAiMember(name => name === EARLY_ACCESS_AI_SOURCE_ENV ? "true" : undefined, server, ACTOR), true);
  assert.deepEqual(calls, [{ name: MEMBER_RPC, args: { p_actor: ACTOR, p_feature: "chut_assistant" } }]);
  const on = () => "true";
  for (const answer of [{ data: false, error: null }, { data: null, error: null }, { data: "true", error: null }, { data: 1, error: null },
    { data: true, error: { code: "42883", message: "function does not exist" } }, { data: [true], error: null }]) {
    assert.equal(await earlyAccessAiMember(on, { rpc: async () => answer }, ACTOR), false, JSON.stringify(answer));
  }
  assert.equal(await earlyAccessAiMember(on, { rpc: async () => { throw new Error("network"); } }, ACTOR), false);
});

test("practice route: an account in MCY_AI_PILOT_ACTORS is admitted without asking the membership RPC", async () => {
  const h = harness({ env: SOURCE_ON, rpc: member({ data: false, error: null }) });
  assert.equal((await capability(h)).available, true);
  assert.equal(names(h).includes(MEMBER_RPC), false);
});

test("practice route: outside the env list, an active early access member is admitted; a non-member, an error or a throw is not", async () => {
  const admitted = harness({ env: SOURCE_ON, user: outsider, rpc: member({ data: true, error: null }) });
  assert.equal((await capability(admitted)).available, true);
  assert.deepEqual(admitted.calls.find(c => c.name === MEMBER_RPC).args, { p_actor: OTHER, p_feature: "chut_assistant" });
  assert.equal(names(admitted).filter(n => n === MEMBER_RPC).length, 1, "one membership read per request");
  for (const [label, answer] of [["not a member", { data: false, error: null }], ["rpc error", { data: null, error: { code: "42883", message: "missing" } }],
    ["throws", () => { throw new Error("network"); }]]) {
    const h = harness({ env: SOURCE_ON, user: outsider, rpc: member(answer) });
    assert.deepEqual(await capability(h), { available: false, reason: "disabled", contractVersion: "reviewed-practice-1" }, label);
    assert.deepEqual(names(h), [MEMBER_RPC], `${label}: nothing after the refused membership read`);
    const turn = harness({ env: SOURCE_ON, user: outsider, rpc: member(answer) });
    assert.equal((await turn.handler(request())).status, 404, label);
    assert.equal(turn.providerCalls.length, 0, label);
  }
});

test("practice route: the source switch off, or the spend gate closed, makes no membership call at all", async () => {
  for (const env of [{}, { [EARLY_ACCESS_AI_SOURCE_ENV]: "false" }, { ...SOURCE_ON, MCY_AI_ENABLE_STAGING: "false" }, { ...SOURCE_ON, MCY_AI_SPEND_CONTROL_APPROVED: "false" }, { ...SOURCE_ON, OPENROUTER_API_KEY: "" }]) {
    const h = harness({ env, user: outsider, rpc: member({ data: true, error: null }) });
    assert.equal((await capability(h)).available, false, JSON.stringify(env));
    assert.deepEqual(h.calls, [], JSON.stringify(env));
  }
});

test("Chút text route: the same two sources, the same fail-closed rule", async () => {
  const cap = { action: "capability", text: undefined, requestId: undefined };
  const admitted = chutHarness({ env: SOURCE_ON, user: outsider, rpc: member({ data: true, error: null }) });
  assert.equal((await (await admitted.handler(chutRequest(cap))).json()).available, true);
  const envMember = chutHarness({ env: SOURCE_ON, rpc: member({ data: false, error: null }) });
  assert.equal((await (await envMember.handler(chutRequest(cap))).json()).available, true);
  assert.equal(envMember.calls.some(c => c.name === MEMBER_RPC), false);
  for (const answer of [{ data: false, error: null }, { data: null, error: { message: "x" } }]) {
    const h = chutHarness({ env: SOURCE_ON, user: outsider, rpc: member(answer) });
    assert.deepEqual(await (await h.handler(chutRequest(cap))).json(), { contract: "chut-intent-1", available: false, reason: "disabled" });
    assert.deepEqual(h.calls.map(c => c.name), [MEMBER_RPC]);
    const turn = chutHarness({ env: SOURCE_ON, user: outsider, rpc: member(answer) });
    assert.equal((await turn.handler(chutRequest())).status, 404);
    assert.equal(turn.providerCalls.length, 0);
  }
  const off = chutHarness({ user: outsider, rpc: member({ data: true, error: null }) });
  assert.equal((await (await off.handler(chutRequest(cap))).json()).available, false);
  assert.deepEqual(off.calls, []);
});

test("static: the gate helper calls exactly one RPC, logs nothing, writes nothing; both AI routes use it", () => {
  const source = readFileSync(new URL("../supabase/functions/_shared/earlyAccessGate.ts", import.meta.url), "utf8");
  assert.deepEqual([...source.matchAll(/rpc\(\s*["'`]([a-z_]+)["'`]/g)].map(m => m[1]), [MEMBER_RPC]);
  assert.equal(/\bconsole\s*\.|\bfetch\s*\(|\.from\(/.test(source), false);
  for (const file of ["practiceAssistant.ts", "chutIntentAssistant.ts"]) {
    const route = readFileSync(new URL(`../supabase/functions/_shared/${file}`, import.meta.url), "utf8");
    assert.match(route, /cohortContains\(d\.env\("MCY_AI_PILOT_ACTORS"\), actor\)/, `${file} keeps the env list`);
    assert.match(route, /earlyAccessAiMember\(d\.env, clients\.server, actor\)/, `${file} asks the second source`);
  }
});
