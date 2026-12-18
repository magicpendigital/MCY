import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_PROJECT_URLS_ENV, DEFAULT_ALLOWED_PROJECT_URL, WORKSPACE_PROJECT_URLS_ENV,
  parseAllowedProjectUrls, projectGateOpen, projectUrlInAllowlist, projectUrlsVariable,
} from "../supabase/functions/_shared/projectGate.ts";
import { aiSpendGateOpen, aiSpendGateStatus } from "../supabase/functions/_shared/aiGates.ts";
import { liveClassesOpen } from "../supabase/functions/_shared/liveClasses.ts";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { createPracticeAssistantHandler } from "../supabase/functions/_shared/practiceAssistant.ts";
import { createChutIntentHandler } from "../supabase/functions/_shared/chutIntentAssistant.ts";
import { createTeacherCollaborationHandler } from "../supabase/functions/_shared/teacherCollaboration.ts";
import { createTeacherControlPlaneHandler } from "../supabase/functions/_shared/teacherControlPlane.ts";

// Project allowlist for Edge gates (plan 2026-12-18-backend-b1-cutover, Owner approved 19/12). Offline fixtures only:
// fictional project refs, fake clients, no network. Not evidence of a deployed function or of Supabase secrets.
const CURRENT = "https://mhumbczqrzutdnraafhs.supabase.co";
const NEW_STAGING = "https://abcdefghij0123456789.supabase.co";
const OTHER = "https://zzzzzzzzzzzzzzzzzzzz.supabase.co";
const ACTOR = "11111111-1111-4111-8111-111111111111";

const envOf = values => name => values[name];

test("default allowlist is exactly the previous hard-coded staging URL", () => {
  assert.equal(DEFAULT_ALLOWED_PROJECT_URL, CURRENT);
  assert.deepEqual(parseAllowedProjectUrls(undefined), [CURRENT]);
  assert.equal(projectUrlsVariable("workspace"), "MCY_ALLOWED_PROJECT_URLS");
  assert.equal(projectUrlsVariable("ai"), "MCY_AI_ALLOWED_PROJECT_URLS");
  assert.equal(WORKSPACE_PROJECT_URLS_ENV, "MCY_ALLOWED_PROJECT_URLS");
  assert.equal(AI_PROJECT_URLS_ENV, "MCY_AI_ALLOWED_PROJECT_URLS");
  // Unset variable: same comparison the gates made before (one trailing slash removed unless exact).
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: CURRENT })), true);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: `${CURRENT}/` })), true);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: `${CURRENT}/` }), "workspace", { exact: true }), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: `${CURRENT}//` })), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: CURRENT.toUpperCase() })), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: undefined })), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: "" })), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: OTHER })), false);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: CURRENT }), "ai"), true);
  assert.equal(projectGateOpen(envOf({ SUPABASE_URL: OTHER }), "ai"), false);
});

test("an override is accepted only as canonical https *.supabase.co origins", () => {
  assert.deepEqual(parseAllowedProjectUrls(NEW_STAGING), [NEW_STAGING]);
  assert.deepEqual(parseAllowedProjectUrls(`${CURRENT},${NEW_STAGING}`), [CURRENT, NEW_STAGING]);
  assert.deepEqual(parseAllowedProjectUrls(`${NEW_STAGING},${NEW_STAGING}`), [NEW_STAGING]);
  assert.equal(projectUrlInAllowlist(NEW_STAGING, NEW_STAGING), true);
  assert.equal(projectUrlInAllowlist(NEW_STAGING, `${NEW_STAGING}/`), true);
  assert.equal(projectUrlInAllowlist(NEW_STAGING, CURRENT), false, "an override replaces the default, it does not add to it");
  assert.equal(projectUrlInAllowlist(`${CURRENT},${NEW_STAGING}`, CURRENT), true);
  assert.equal(projectUrlInAllowlist(`${CURRENT},${NEW_STAGING}`, NEW_STAGING), true);
  assert.equal(projectUrlInAllowlist(`${CURRENT},${NEW_STAGING}`, OTHER), false);
  assert.equal(Object.isFrozen(parseAllowedProjectUrls(NEW_STAGING)), true);
});

test("malformed, empty, wildcard or injected values close the gate everywhere (no fallback to the default)", () => {
  const bad = [
    "", " ", ",", `${CURRENT},`, `,${CURRENT}`, `${CURRENT},,${NEW_STAGING}`,
    ` ${CURRENT}`, `${CURRENT} `, `${CURRENT}, ${NEW_STAGING}`, `${CURRENT}\n`, `${CURRENT}\t`, `\u00a0${CURRENT}`,
    `${CURRENT}/`, `${CURRENT}/rest/v1`, `${CURRENT}?x=1`, `${CURRENT}#x`, `${CURRENT}:443`, `${CURRENT}:8443`,
    CURRENT.toUpperCase(), "https://MHUMBCZQRZUTDNRAAFHS.supabase.co", "HTTPS://mhumbczqrzutdnraafhs.supabase.co",
    "http://mhumbczqrzutdnraafhs.supabase.co", "mhumbczqrzutdnraafhs.supabase.co", "//mhumbczqrzutdnraafhs.supabase.co",
    "*", "https://*.supabase.co", "https://*", "https://mhumbczqrzutdnraafh*.supabase.co", ".*", "https://.+\\.supabase\\.co",
    "https://mhumbczqrzutdnraafhs.supabase.co.evil.test", "https://evil.test/https://mhumbczqrzutdnraafhs.supabase.co",
    "https://user@mhumbczqrzutdnraafhs.supabase.co", "https://mhumbczqrzutdnraafhs.supabase.com",
    "https://mhumbczqrzutdnraafhs.supabase.in", "https://short.supabase.co", "https://mhumbczqrzutdnraafhsx.supabase.co",
    "https://mhumbczq-zutdnraafhs.supabase.co", "https://mhumbczqrzutdnraafhs.functions.supabase.co",
    "https://mhumbczqrzutdnraafhs.supabase.co\u0000", "https://mhumbczqrzutdnraafhs\u200b.supabase.co",
    "true", "null", "undefined", "[]", JSON.stringify([CURRENT]), `"${CURRENT}"`, `'${CURRENT}'`,
    [CURRENT, NEW_STAGING, OTHER, "https://aaaaaaaaaaaaaaaaaaaa.supabase.co", "https://bbbbbbbbbbbbbbbbbbbb.supabase.co"].join(","),
    `${CURRENT},${"x".repeat(300)}`,
  ];
  for (const raw of bad) {
    assert.deepEqual(parseAllowedProjectUrls(raw), [], JSON.stringify(raw));
    for (const url of [CURRENT, `${CURRENT}/`, NEW_STAGING, raw]) {
      assert.equal(projectUrlInAllowlist(raw, url), false, `${JSON.stringify(raw)} vs ${JSON.stringify(url)}`);
      for (const scope of ["workspace", "ai"]) {
        const env = envOf({ SUPABASE_URL: url, [projectUrlsVariable(scope)]: raw });
        assert.equal(projectGateOpen(env, scope), false);
        assert.equal(projectGateOpen(env, scope, { exact: true }), false);
      }
    }
  }
  // Non-string values from an unexpected env reader are treated as closed, never as unset.
  assert.deepEqual(parseAllowedProjectUrls(null), []);
  assert.deepEqual(parseAllowedProjectUrls(42), []);
  assert.deepEqual(parseAllowedProjectUrls([CURRENT]), []);
});

test("the two scopes read their own variable only", () => {
  // Production after B1: workspace stays open on the current project, AI closed there by address.
  const production = envOf({ SUPABASE_URL: CURRENT, MCY_ALLOWED_PROJECT_URLS: `${CURRENT},${NEW_STAGING}`, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(projectGateOpen(production, "workspace"), true);
  assert.equal(projectGateOpen(production, "ai"), false);
  const staging = envOf({ SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: `${CURRENT},${NEW_STAGING}`, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(projectGateOpen(staging, "workspace"), true);
  assert.equal(projectGateOpen(staging, "ai"), true);
  // Setting only the workspace variable leaves the AI gate on its default.
  const onlyWorkspace = envOf({ SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(projectGateOpen(onlyWorkspace, "workspace"), true);
  assert.equal(projectGateOpen(onlyWorkspace, "ai"), false);
});

test("the helper never reads a request: only SUPABASE_URL and the scope variable", () => {
  const read = [];
  projectGateOpen(name => { read.push(name); return undefined; }, "workspace");
  projectGateOpen(name => { read.push(name); return undefined; }, "ai");
  assert.deepEqual(read.sort(), ["MCY_AI_ALLOWED_PROJECT_URLS", "MCY_ALLOWED_PROJECT_URLS", "SUPABASE_URL", "SUPABASE_URL"]);
});

// ---- the call sites -------------------------------------------------------------------------------------------------

/** Fake clients: records that the gate was passed; the user lookup finds nobody, so every handler stops at 401. */
function clientsProbe() {
  const probe = { called: 0 };
  probe.clients = () => {
    probe.called += 1;
    return {
      user: { auth: { getUser: async () => ({ data: { user: null }, error: null }) } },
      server: { rpc: async () => ({ data: null, error: { message: "unexpected" } }) },
    };
  };
  return probe;
}
const post = (body = {}) => new Request("https://edge.invalid", {
  method: "POST", headers: { "content-type": "application/json", authorization: "Bearer fictional-only" }, body: JSON.stringify(body),
});
const common = { readJson: r => r.json(), isBodyTooLarge: () => false, isBodyTimeout: () => false };
const aiFlags = { MCY_AI_ENABLE_STAGING: "true", MCY_AI_SPEND_CONTROL_APPROVED: "true", OPENROUTER_API_KEY: "fictional-provider-key" };

const handlers = [
  { name: "ownerControlPlane", scope: "workspace", closed: "workspace_not_available",
    make: (env, clients) => createOwnerControlPlaneHandler({ env, clients, readModels: async () => [], ...common }) },
  { name: "teacherControlPlane", scope: "workspace", closed: "teacher_workspace_unavailable", flags: { MCY_TEACHER_API_ENABLED: "true" },
    make: (env, clients) => createTeacherControlPlaneHandler({ env, clients, ...common, hashInviteEmail: async () => "x" }) },
  { name: "teacherCollaboration", scope: "workspace", closed: "collaboration_unavailable", flags: { MCY_TEACHER_COLLABORATION_ENABLED: "true" },
    make: (env, clients) => createTeacherCollaborationHandler({ env, clients, ...common }) },
  { name: "practiceAssistant", scope: "ai", closed: "ai_temporarily_unavailable", flags: aiFlags,
    make: (env, clients) => createPracticeAssistantHandler({ env, clients, ...common, readModels: async () => [], fetchProvider: async () => { throw new Error("no provider"); },
      newRequestId: () => ACTOR, catalog: () => [], now: () => 0 }) },
  { name: "chutIntentAssistant", scope: "ai", closed: "ai_temporarily_unavailable", flags: aiFlags,
    body: { contract: "chut-intent-1", action: "interpret", requestId: "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee", text: "hôm nay mình hơi mỏi vai" },
    make: (env, clients) => createChutIntentHandler({ env, clients, ...common, readModels: async () => [], fetchProvider: async () => { throw new Error("no provider"); },
      newRequestId: () => ACTOR, catalog: () => [], now: () => 0 }) },
];

for (const site of handlers) {
  test(`${site.name}: closed on a wrong project, open on an allowed one, unchanged by default`, async () => {
    const variable = projectUrlsVariable(site.scope);
    const cases = [
      // [env, open?]
      [{ SUPABASE_URL: CURRENT }, true],
      [{ SUPABASE_URL: OTHER }, false],
      [{ SUPABASE_URL: NEW_STAGING }, false],
      [{ SUPABASE_URL: undefined }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: NEW_STAGING }, true],
      [{ SUPABASE_URL: CURRENT, [variable]: NEW_STAGING }, false],
      [{ SUPABASE_URL: OTHER, [variable]: `${CURRENT},${NEW_STAGING}` }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: `${NEW_STAGING}/` }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: NEW_STAGING.toUpperCase() }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: NEW_STAGING.replace("https:", "http:") }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: `${NEW_STAGING}:443` }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: ` ${NEW_STAGING}` }, false],
      [{ SUPABASE_URL: NEW_STAGING, [variable]: "https://*.supabase.co" }, false],
      [{ SUPABASE_URL: CURRENT, [variable]: "" }, false],
    ];
    for (const [values, open] of cases) {
      const probe = clientsProbe();
      const handler = site.make(envOf({ ...site.flags, ...values }), probe.clients);
      const response = await handler(post(site.body));
      const body = await response.json();
      const label = `${site.name} ${JSON.stringify(values)}`;
      if (open) {
        assert.equal(probe.called > 0, true, `${label}: gate should pass`);
        assert.notEqual(body.error, site.closed, label);
      } else {
        assert.equal(response.status, 404, label);
        assert.equal(body.error, site.closed, label);
        assert.equal(probe.called, 0, `${label}: no client before the gate`);
      }
    }
  });
}

test("teacherCollaboration keeps its exact comparison (a trailing slash never matched there)", async () => {
  for (const [values, open] of [
    [{ SUPABASE_URL: `${CURRENT}/` }, false],
    [{ SUPABASE_URL: `${NEW_STAGING}/`, MCY_ALLOWED_PROJECT_URLS: NEW_STAGING }, false],
    [{ SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: NEW_STAGING }, true],
  ]) {
    const probe = clientsProbe();
    const handler = createTeacherCollaborationHandler({ env: envOf({ MCY_TEACHER_COLLABORATION_ENABLED: "true", ...values }), clients: probe.clients, ...common });
    const response = await handler(post());
    assert.equal(probe.called > 0, open, JSON.stringify(values));
    if (!open) assert.equal(response.status, 404);
  }
});

test("liveClasses: switch plus workspace allowlist (trailing slash removed as before)", () => {
  const on = { MCY_LIVE_CLASSES_ENABLED: "true" };
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: CURRENT })), true);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: `${CURRENT}/` })), true);
  assert.equal(liveClassesOpen(envOf({ SUPABASE_URL: CURRENT })), false);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: OTHER })), false);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: NEW_STAGING })), false);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: NEW_STAGING })), true);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: CURRENT, MCY_ALLOWED_PROJECT_URLS: NEW_STAGING })), false);
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: `${NEW_STAGING}/` })), false);
  // The AI variable does not open live classes.
  assert.equal(liveClassesOpen(envOf({ ...on, SUPABASE_URL: NEW_STAGING, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING })), false);
});

test("aiGates: stagingUrl follows the AI allowlist; default unchanged", () => {
  const complete = { supabaseUrl: `${CURRENT}/`, allowedProjectUrls: undefined, stagingEnabled: "true", spendControlApproved: "true", providerApiKey: "fictional" };
  assert.equal(aiSpendGateOpen(complete), true);
  assert.equal(aiSpendGateOpen({ ...complete, allowedProjectUrls: undefined, supabaseUrl: undefined }), false);
  // A caller that omits the field (older shape) still gets exactly the old behaviour.
  const { allowedProjectUrls: _omit, ...legacy } = complete;
  assert.equal(aiSpendGateOpen(legacy), true);
  assert.equal(aiSpendGateOpen({ ...complete, supabaseUrl: OTHER }), false);
  assert.equal(aiSpendGateOpen({ ...complete, supabaseUrl: NEW_STAGING }), false);
  assert.equal(aiSpendGateOpen({ ...complete, supabaseUrl: NEW_STAGING, allowedProjectUrls: NEW_STAGING }), true);
  assert.equal(aiSpendGateOpen({ ...complete, supabaseUrl: CURRENT, allowedProjectUrls: NEW_STAGING }), false);
  for (const bad of ["", "*", `${NEW_STAGING}/`, NEW_STAGING.toUpperCase(), `http://abcdefghij0123456789.supabase.co`, `${NEW_STAGING}:443`, ` ${NEW_STAGING}`]) {
    assert.equal(aiSpendGateOpen({ ...complete, supabaseUrl: NEW_STAGING, allowedProjectUrls: bad }), false, bad);
    assert.deepEqual(aiSpendGateStatus({ ...complete, supabaseUrl: NEW_STAGING, allowedProjectUrls: bad }),
      { stagingUrl: false, stagingFlag: true, spendControlFlag: true, providerKey: true });
  }
});

test("ownerControlPlane read_ai: model catalogue follows the AI scope, not the workspace scope", async () => {
  const run = async values => {
    const modelReads = [];
    const handler = createOwnerControlPlaneHandler({
      env: envOf({ OPENROUTER_API_KEY: "fictional-provider-key", MCY_AI_ENABLE_STAGING: "true", MCY_AI_SPEND_CONTROL_APPROVED: "true", ...values }),
      clients: () => ({
        user: { auth: { getUser: async () => ({ data: { user: { id: ACTOR, email_confirmed_at: "2026-10-01" } }, error: null }) } },
        server: { rpc: async name => name === "mcy_ai_get_owner_config" ? { data: { enabled: false, version_no: 1 }, error: null } : { data: null, error: null } },
      }),
      readModels: async key => { modelReads.push(key); return [{ id: "provider/model" }]; },
      ...common,
    });
    const response = await handler(post({ action: "read_ai" }));
    return { status: response.status, body: await response.json(), modelReads };
  };
  const byDefault = await run({ SUPABASE_URL: CURRENT });
  assert.equal(byDefault.status, 200);
  assert.equal(byDefault.modelReads.length, 1);
  assert.equal(byDefault.body.enableGateOpen, true);

  // Production after B1: workspace open, AI closed by address (no provider list read, spend gate closed).
  const production = await run({ SUPABASE_URL: CURRENT, MCY_ALLOWED_PROJECT_URLS: `${CURRENT},${NEW_STAGING}`, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(production.status, 200);
  assert.equal(production.modelReads.length, 0);
  assert.equal(production.body.models, null);
  assert.equal(production.body.enableGateOpen, false);

  const newStaging = await run({ SUPABASE_URL: NEW_STAGING, MCY_ALLOWED_PROJECT_URLS: `${CURRENT},${NEW_STAGING}`, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(newStaging.status, 200);
  assert.equal(newStaging.modelReads.length, 1);
  assert.equal(newStaging.body.enableGateOpen, true);

  const wrong = await run({ SUPABASE_URL: OTHER, MCY_ALLOWED_PROJECT_URLS: `${CURRENT},${NEW_STAGING}`, MCY_AI_ALLOWED_PROJECT_URLS: NEW_STAGING });
  assert.equal(wrong.status, 404);
  assert.equal(wrong.body.error, "workspace_not_available");
  assert.equal(wrong.modelReads.length, 0);
});

test("no Edge source outside projectGate.ts still names the project URL", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const dir = new URL("../supabase/functions/", import.meta.url);
  const offenders = [];
  for (const entry of await readdir(dir, { recursive: true })) {
    if (!/\.ts$/.test(entry) || /index\.previous\.ts$/.test(entry)) continue;
    const text = await readFile(new URL(entry.replaceAll("\\", "/"), dir), "utf8");
    if (text.includes("mhumbczqrzutdnraafhs") && !/[\\/]?_shared[\\/]projectGate\.ts$/.test(entry)) offenders.push(entry);
  }
  assert.deepEqual(offenders, []);
});
