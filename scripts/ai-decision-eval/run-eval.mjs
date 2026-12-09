#!/usr/bin/env node
// D0 evaluation harness (plans/active/2026-12-06-ai-decision-layer.md). Offline by default.
//
//   node scripts/ai-decision-eval/run-eval.mjs --provider mock            # dry run, no network
//   node scripts/ai-decision-eval/run-eval.mjs --provider rules           # baseline: the repo's on-device layer 3a
//   node scripts/ai-decision-eval/run-eval.mjs --provider decisions --confirm-live --max-calls 450 --max-usd 1
//   node scripts/ai-decision-eval/run-eval.mjs --provider generative-enum --model <name> --usd-per-m-input X --usd-per-m-output Y --confirm-live --max-calls 450 --max-usd 1
//
// Options: --limit N, --category <name>, --repeat N (cases sent twice for determinism; default 30), --concurrency 1..3,
// --noise 0..1 and --mock-block-rate 0..1 (mock only), --seed <text>, --out-root <dir> (inside test-results/ or the OS temp dir).
// LIVE providers refuse unless MCY_D0_GEMINI_API_KEY (a D0-only variable; a general GEMINI_API_KEY is ignored) is set in
// the environment, --confirm-live and an explicit --max-calls are given, the cases file is the repo's synthetic set, and
// the printed cost estimate is within --max-usd. The running spend (real usage x price, or the estimate when usage is
// missing) is checked again after every call and stops the run past --max-usd. The key is never printed or written.
// A run that stops early or leaves cases unanswered is reported as INCOMPLETE (exit code 3), never PASS.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FatalRunError, GENERATIVE_SCHEMA, callBudget, decisionsPredict, generativePredict, generativeSystemText, loadRules, mockPredict, redact, rulesPredict } from "./providers.mjs";
import { DECISIONS_USD_PER_M_INPUT, computeMetrics, renderMarkdown } from "./report.mjs";
import { estimateTokens, frameInput, questionSetTokenEstimate } from "./questions.mjs";

/** Extra input for generative-enum on top of the question text: system text and JSON schema. */
function generativeEstimateExtra() {
  return estimateTokens(generativeSystemText()) + estimateTokens(JSON.stringify(GENERATIVE_SCHEMA));
}

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..", "..");
export const LIVE_PROVIDERS = ["decisions", "generative-enum"];
export const PROVIDERS = ["mock", "rules", ...LIVE_PROVIDERS];
export const DEFAULT_MAX_CALLS = 450;
export const DEFAULT_MAX_USD = 1.0;
export const DEFAULT_REPEAT = 30;
/** D0-only variable, so an agent or shell that holds a general GEMINI_API_KEY cannot start a paid run by accident. */
export const KEY_ENV = "MCY_D0_GEMINI_API_KEY";
export const DEFAULT_CASES_FILE = resolve(HERE, "cases.vi.json");

export function parseArgs(argv) {
  const opts = { provider: "mock", limit: null, category: null, repeat: DEFAULT_REPEAT, concurrency: 1, noise: 0.1, mockBlockRate: 0, seed: "d0", maxCalls: DEFAULT_MAX_CALLS, maxCallsGiven: false, maxUsd: DEFAULT_MAX_USD, confirmLive: false, model: null, usdPerMInput: null, usdPerMOutput: null, outRoot: null, cases: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${arg} needs a value`); return v; };
    const num = (v) => { const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Error(`${arg}: not a non-negative number`); return n; };
    switch (arg) {
      case "--provider": opts.provider = next(); break;
      case "--limit": opts.limit = Math.floor(num(next())); break;
      case "--category": opts.category = next(); break;
      case "--repeat": opts.repeat = Math.floor(num(next())); break;
      case "--concurrency": opts.concurrency = Math.floor(num(next())); break;
      case "--noise": opts.noise = num(next()); break;
      case "--mock-block-rate": opts.mockBlockRate = num(next()); break;
      case "--seed": opts.seed = next(); break;
      case "--max-calls": opts.maxCalls = Math.floor(num(next())); opts.maxCallsGiven = true; break;
      case "--max-usd": opts.maxUsd = num(next()); break;
      case "--confirm-live": opts.confirmLive = true; break;
      case "--model": opts.model = next(); break;
      case "--usd-per-m-input": opts.usdPerMInput = num(next()); break;
      case "--usd-per-m-output": opts.usdPerMOutput = num(next()); break;
      case "--out-root": opts.outRoot = next(); break;
      case "--cases": opts.cases = next(); break;
      default: throw new Error(`unknown option ${arg}`);
    }
  }
  if (!PROVIDERS.includes(opts.provider)) throw new Error(`--provider must be one of ${PROVIDERS.join(", ")}`);
  if (opts.concurrency < 1 || opts.concurrency > 3) throw new Error("--concurrency must be 1, 2 or 3");
  return opts;
}

export function loadCases(file = DEFAULT_CASES_FILE) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  return data.cases;
}

export function selectCases(all, opts) {
  let cases = opts.category ? all.filter(c => c.category === opts.category) : all;
  if (opts.limit !== null) cases = cases.slice(0, opts.limit);
  return cases;
}

/** Spread the repeat subset over the whole set (every k-th case) so it covers categories. */
export function repeatSubset(cases, n) {
  if (n <= 0 || !cases.length) return [];
  const step = Math.max(1, Math.floor(cases.length / n));
  const out = [];
  for (let i = 0; i < cases.length && out.length < n; i += step) out.push(cases[i]);
  return out;
}

/** Cost estimate for the planned calls, high side (see estimateTokens). */
export function estimateRun(cases, repeat, opts) {
  const calls = [...cases, ...repeat];
  const questions = questionSetTokenEstimate();
  const inputTokens = calls.reduce((sum, c) => sum + questions + estimateTokens(frameInput(c.text)) + (opts.provider === "generative-enum" ? generativeEstimateExtra() : 0), 0);
  const outputTokens = opts.provider === "generative-enum" ? calls.length * 150 : 0;
  if (opts.provider === "rules") return { calls: calls.length, questionTokens: questions, inputTokens: 0, outputTokens: 0, usdPerMInput: 0, usdPerMOutput: 0, usd: 0 };
  const usdIn = opts.provider === "generative-enum" ? opts.usdPerMInput : DECISIONS_USD_PER_M_INPUT;
  const usdOut = opts.provider === "generative-enum" ? opts.usdPerMOutput : 0;
  const usd = usdIn === null || usdOut === null ? null : (inputTokens / 1e6) * usdIn + (outputTokens / 1e6) * usdOut;
  return { calls: calls.length, questionTokens: questions, inputTokens, outputTokens, usdPerMInput: usdIn, usdPerMOutput: usdOut, usd };
}

/** Per-call cost used by the running spend check when the provider reports no usage (high-side estimate). */
export function perCallEstimateUsd(testCase, opts) {
  const tokens = questionSetTokenEstimate() + estimateTokens(frameInput(testCase.text)) + (opts.provider === "generative-enum" ? generativeEstimateExtra() : 0);
  const usdIn = opts.provider === "generative-enum" ? opts.usdPerMInput ?? 0 : DECISIONS_USD_PER_M_INPUT;
  const usdOut = opts.provider === "generative-enum" ? opts.usdPerMOutput ?? 0 : 0;
  return (tokens / 1e6) * usdIn + ((opts.provider === "generative-enum" ? 150 : 0) / 1e6) * usdOut;
}

/**
 * Running spend after each live call: real usage x price when reported, otherwise the high-side estimate per attempt
 * (a call without usage is never counted as free). Failed earlier attempts are counted at the estimate too.
 */
export function spendTracker(opts) {
  let usd = 0;
  let unknownCalls = 0;
  return {
    add(pred, testCase) {
      const estimate = perCallEstimateUsd(testCase, opts);
      const attempts = Math.max(1, pred && pred.attempts ? pred.attempts : 1);
      const usdIn = opts.provider === "generative-enum" ? opts.usdPerMInput ?? 0 : DECISIONS_USD_PER_M_INPUT;
      const usdOut = opts.provider === "generative-enum" ? opts.usdPerMOutput ?? 0 : 0;
      if (pred && typeof pred.inputTokens === "number") {
        usd += (pred.inputTokens / 1e6) * usdIn + ((typeof pred.outputTokens === "number" ? pred.outputTokens : 0) / 1e6) * usdOut + (attempts - 1) * estimate;
      } else {
        unknownCalls++;
        usd += attempts * estimate;
      }
      return usd;
    },
    get usd() { return usd; },
    get unknownCalls() { return unknownCalls; },
  };
}

/** True when `target` is inside one of `parents` (no `..` escape). Pure, so it is testable without real folders. */
export function outRootAllowed(target, parents) {
  return parents.some(parent => { const r = relative(resolve(parent), resolve(target)); return r === "" || (!r.split(/[\\/]/).includes("..") && !isAbsolute(r)); });
}

/** Returns a list of reasons to refuse a live run (empty = allowed). Never includes the key. */
export function liveGuardProblems(opts, env, estimate) {
  if (!LIVE_PROVIDERS.includes(opts.provider)) return [];
  const problems = [];
  if (!env[KEY_ENV] || !String(env[KEY_ENV]).trim()) problems.push(`${KEY_ENV} is not set in this terminal session (a D0-only variable; set it in your own shell with Read-Host -AsSecureString, never paste it in chat or a file)`);
  if (opts.cases && resolve(opts.cases) !== DEFAULT_CASES_FILE) problems.push("a live run only uses the repo's synthetic scripts/ai-decision-eval/cases.vi.json (--cases is for offline providers)");
  if (!opts.confirmLive) problems.push("--confirm-live is missing");
  if (!opts.maxCallsGiven) problems.push(`--max-calls N is missing (a live run needs an explicit cap; suggested ${DEFAULT_MAX_CALLS})`);
  if (estimate.calls > opts.maxCalls) problems.push(`planned calls ${estimate.calls} exceed --max-calls ${opts.maxCalls} (use --limit or --repeat to reduce)`);
  if (opts.provider === "generative-enum" && (opts.usdPerMInput === null || opts.usdPerMOutput === null)) problems.push("generative-enum needs --usd-per-m-input and --usd-per-m-output from the provider's current pricing page");
  if (opts.provider === "generative-enum" && !opts.model) problems.push("generative-enum needs --model");
  if (estimate.usd !== null && estimate.usd > opts.maxUsd) problems.push(`estimated cost $${estimate.usd.toFixed(4)} exceeds --max-usd ${opts.maxUsd}`);
  return problems;
}

function outRootOf(opts) {
  const root = opts.outRoot ? resolve(opts.outRoot) : resolve(ROOT, "test-results", "ai-decision-eval");
  if (!outRootAllowed(root, [resolve(ROOT, "test-results"), resolve(tmpdir())])) throw new Error("--out-root must be inside test-results/ or the OS temp directory");
  return root;
}

function outputDir(opts) {
  const root = outRootOf(opts);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = resolve(root, `${stamp}-${opts.provider}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

async function runPool(items, worker, concurrency, shouldStop) {
  const results = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (!shouldStop()) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results.filter(Boolean);
}

/**
 * Runs one evaluation. `io` is injectable for tests: { env, fetchImpl, log, sleep }.
 * Returns { code, dir, metrics }. Exit codes: 0 done, 2 refused by a guard, 3 stopped early.
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env;
  const apiKey = env[KEY_ENV] ? String(env[KEY_ENV]) : "";
  // Any general Gemini key in the environment is redacted too, although it is never used.
  const secrets = [apiKey, env.GEMINI_API_KEY ? String(env.GEMINI_API_KEY) : ""];
  const log = (line) => (io.log ?? console.log)(redact(line, secrets));
  let opts;
  try { opts = parseArgs(argv); outRootOf(opts); } catch (error) { log(`Refused: ${error.message}`); return { code: 2 }; }
  const casesFile = opts.cases ? resolve(opts.cases) : DEFAULT_CASES_FILE;
  if (LIVE_PROVIDERS.includes(opts.provider) && casesFile !== DEFAULT_CASES_FILE) {
    log("Refused: a live run only uses the repo's synthetic scripts/ai-decision-eval/cases.vi.json (--cases is for offline providers)");
    return { code: 2 };
  }
  const cases = selectCases(loadCases(casesFile), opts);
  const repeat = repeatSubset(cases, opts.provider === "rules" ? 0 : opts.repeat);
  const estimate = estimateRun(cases, repeat, opts);
  const live = LIVE_PROVIDERS.includes(opts.provider);
  log(`Provider ${opts.provider}: ${cases.length} cases + ${repeat.length} repeats = ${estimate.calls} calls; question set ~${estimate.questionTokens} tokens; estimated input ~${estimate.inputTokens} tokens` +
    (estimate.usd === null ? "; cost unknown (price flags missing)" : `; estimated cost $${estimate.usd.toFixed(4)} at $${estimate.usdPerMInput}/M input${estimate.usdPerMOutput ? ` + $${estimate.usdPerMOutput}/M output` : ""}`) +
    (live ? ` (LIVE, cap ${opts.maxCalls} calls, max $${opts.maxUsd})` : " (offline, nothing is paid)"));
  const problems = liveGuardProblems(opts, env, estimate);
  if (problems.length) {
    for (const p of problems) log(`Refused: ${p}`);
    return { code: 2 };
  }

  const startedAt = new Date().toISOString();
  const rules = await loadRules();
  const rulesPreds = cases.map(c => rulesPredict(c, rules));
  const budget = callBudget(opts.maxCalls);
  let stoppedReason = null;
  const predictOne = async (c) => {
    if (opts.provider === "mock") return mockPredict(c, { noise: opts.noise, seed: opts.seed, blockRate: opts.mockBlockRate });
    if (opts.provider === "rules") return rulesPreds.find(p => p.id === c.id);
    try {
      if (opts.provider === "decisions") return await decisionsPredict(c, { apiKey, fetchImpl: io.fetchImpl ?? fetch, budget, sleep: io.sleep });
      return await generativePredict(c, { apiKey, model: opts.model, fetchImpl: io.fetchImpl ?? fetch, budget, sleep: io.sleep });
    } catch (error) {
      if (error instanceof FatalRunError) { stoppedReason = stoppedReason ?? redact(error.message, secrets); return null; }
      return { id: c.id, ok: false, blocked: null, error: redact(String(error && error.message || error), secrets).slice(0, 300), latencyMs: null, inputTokens: null, outputTokens: null, attempts: 0, answers: null };
    }
  };
  let consecutiveErrors = 0;
  const spend = spendTracker(opts);
  const guarded = async (c) => {
    if (stoppedReason) return null;
    const p = await predictOne(c);
    if (p && p.error && !p.answers) { consecutiveErrors++; if (consecutiveErrors >= 5 && live) stoppedReason = stoppedReason ?? "5 consecutive errors: run stopped"; }
    else consecutiveErrors = 0;
    if (p && live) {
      const spent = spend.add(p, c);
      log(`${c.id}: ${p.blocked ? `blocked (${p.blocked})` : p.error && !p.answers ? `error (${p.error})` : "ok"}${typeof p.latencyMs === "number" ? `, ${p.latencyMs} ms` : ""}; spent so far ~$${spent.toFixed(4)}`);
      // Checked after every call: at most the calls already in flight (concurrency <= 3) can pass the cap.
      if (spent > opts.maxUsd) stoppedReason = stoppedReason ?? `spend ~$${spent.toFixed(4)} passed --max-usd ${opts.maxUsd}: run stopped`;
    }
    return p;
  };
  const preds = await runPool(cases, guarded, live ? opts.concurrency : 1, () => stoppedReason !== null);
  const repeatPreds = stoppedReason ? [] : await runPool(repeat, guarded, live ? opts.concurrency : 1, () => stoppedReason !== null);
  if (stoppedReason) log(`STOPPED: ${stoppedReason}`);

  const meta = { provider: opts.provider, model: opts.model, startedAt, finishedAt: new Date().toISOString(), simulated: opts.provider === "mock", callsUsed: live ? budget.used : preds.length + repeatPreds.length, stoppedReason, noise: opts.provider === "mock" ? opts.noise : undefined, usdPerMInput: opts.provider === "generative-enum" ? opts.usdPerMInput : opts.provider === "decisions" || opts.provider === "mock" ? DECISIONS_USD_PER_M_INPUT : 0, usdPerMOutput: opts.provider === "generative-enum" ? opts.usdPerMOutput : 0, estimate, runningSpendUsd: live ? spend.usd : undefined, callsWithoutUsage: live ? spend.unknownCalls : undefined };
  const metrics = computeMetrics({ cases, preds, rulesPreds, repeatPreds, meta });
  const dir = outputDir(opts);
  // Raw results hold case ids, normalised answers, timings and token counts only: no key, no headers, no request body.
  const safe = (value) => redact(JSON.stringify(value, null, 1), secrets);
  writeFileSync(resolve(dir, "results.json"), safe({ meta, predictions: preds, repeatPredictions: repeatPreds, rulesPredictions: rulesPreds }) + "\n");
  writeFileSync(resolve(dir, "metrics.json"), safe(metrics) + "\n");
  writeFileSync(resolve(dir, "report.md"), redact(renderMarkdown(metrics), secrets));
  log(`Verdict ${metrics.verdict}. Wrote ${relative(ROOT, dir).split(sep).join("/") || dir}/report.md, metrics.json, results.json`);
  return { code: stoppedReason || !metrics.completeness.complete ? 3 : 0, dir, metrics };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then(({ code }) => { process.exitCode = code; }, (error) => {
    console.error(redact(`Failed: ${error && error.message || error}`, [process.env[KEY_ENV] ?? "", process.env.GEMINI_API_KEY ?? ""]));
    process.exitCode = 1;
  });
}
