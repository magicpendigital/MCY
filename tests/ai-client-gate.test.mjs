// B12 (plan 2026-12-19-completion-plan-m1, N4; Owner 19/12 freeze exception): Release 1.0 has no AI, so the learner client
// makes no call to the mcy-ai-assistant Edge function and shows no AI-only surface while AI_CLIENT_ENABLED is false.
// Static: every call site of the assistant (and every way into the AI screens) sits behind the switch, and a new call site
// fails this test until it is gated and listed here. Behavioural: the pure rules the gated screens use never send with the
// box absent. The rendered proof (no request leaves the page) is tests/chut-text-box.spec.ts "AI client off".
import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { AI_CLIENT_ENABLED } from "../src/app/aiClientGate.ts";
import { chutTextDeviceStep } from "../src/chut/chutTextAssist.ts";
import { parseChutIntent } from "../src/chut/intentParser.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = path => readFileSync(join(root, path), "utf8");
function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}
// Learner client code only: the staff workspace is a separate bundle and is not part of this release switch.
const learnerFiles = walk("src").filter(path => !path.startsWith("src/staff/"));

/** Every learner file that invokes the assistant. A new one must be gated and added here. */
const ASSISTANT_CALL_SITES = {
  "src/app/PracticeCapabilityObserver.tsx": 'functions.invoke("mcy-ai-assistant"',
  "src/app/ChutTextCapabilityObserver.tsx": "functions.invoke(CHUT_TEXT_FUNCTION",
  "src/practice/PracticeFlowScreen.tsx": 'functions.invoke("mcy-ai-assistant"',
  "src/screens/chut/ChutTextBox.tsx": "functions.invoke(CHUT_TEXT_FUNCTION",
};

test("the switch is off for Release 1.0 and lives in one pure module", () => {
  assert.equal(AI_CLIENT_ENABLED, false);
  const source = read("src/app/aiClientGate.ts");
  assert.match(source, /Owner 19\/12: 1\.0 has no AI; flip at M3/);
  assert.doesNotMatch(source, /^import /m);
  const declarations = learnerFiles.filter(path => /export const AI_CLIENT_ENABLED\b/.test(read(path)));
  assert.deepEqual(declarations, ["src/app/aiClientGate.ts"]);
});

test("every learner call to the assistant is listed here and is preceded by an early return on the switch", () => {
  const found = learnerFiles.filter(path => {
    const s = read(path);
    return /functions\.invoke\(\s*("mcy-ai-assistant"|CHUT_TEXT_FUNCTION)/.test(s);
  });
  assert.deepEqual(found.sort(), Object.keys(ASSISTANT_CALL_SITES).sort());
  for (const [path, call] of Object.entries(ASSISTANT_CALL_SITES)) {
    const s = read(path);
    assert.match(s, /import \{ AI_CLIENT_ENABLED \} from "[./]+(app\/)?aiClientGate"/, `${path} imports the switch`);
    const at = s.indexOf(call);
    assert.ok(at > 0, `${path} still has its call`);
    // The guard is an early return in the same effect/function, before the call.
    const guard = s.lastIndexOf("if (!AI_CLIENT_ENABLED", at);
    assert.ok(guard > 0, `${path} has an early return on the switch before the call`);
    const guardLine = s.slice(guard, s.indexOf("\n", guard));
    assert.match(guardLine, /return/, `${path}: the guard returns`);
    const between = s.slice(guard, at);
    assert.doesNotMatch(between, /\n(export )?(default )?function |\n {2}const \w+ = (async )?\([^)]*\) =>/, `${path}: guard and call are in the same function`);
  }
});

test("no other learner path names the assistant function or its URL", () => {
  for (const path of learnerFiles) {
    if (path in ASSISTANT_CALL_SITES || path === "src/chut/chutTextAssist.ts") continue;
    // Comments may name the function; code may not.
    const s = read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
    assert.doesNotMatch(s, /mcy-ai-assistant/, `${path} must not reach mcy-ai-assistant`);
    assert.doesNotMatch(s, /CHUT_TEXT_FUNCTION/, `${path} must not reach the chut-intent function`);
  }
  // chutTextAssist.ts only declares the name (pure helpers, no I/O).
  assert.doesNotMatch(read("src/chut/chutTextAssist.ts"), /fetch\(|functions\.invoke/);
});

test("ways into the AI screens are gated: free-tier invite, its card, the AI practice route, the Chút text box", () => {
  const route = read("src/screens/practice/PracticeRoute.tsx");
  assert.match(route, /const invite = AI_CLIENT_ENABLED && /);
  const pushes = learnerFiles.filter(path => /flow\.push\(routes\.aiFreeTierInvite\)/.test(read(path)));
  assert.deepEqual(pushes.sort(), ["src/screens/account/FreeTierConsentScreens.tsx", "src/screens/practice/PracticeRoute.tsx"]);
  assert.match(read("src/screens/account/FreeTierConsentScreens.tsx"), /if \(!AI_CLIENT_ENABLED \|\| !freeTier/);
  // The daily-practice (AI) route is entered only from the check-in footer, behind aiPracticeOffered.
  const practicePushes = learnerFiles.filter(path => /routes\.dailyPractice\)/.test(read(path)));
  assert.deepEqual(practicePushes, ["src/screens/checkin/CheckinFooter.tsx"]);
  assert.match(read("src/screens/checkin/CheckinFooter.tsx"), /state\.signedIn && aiPracticeOffered\(state\)/);
  assert.match(read("src/app/predicates.ts"), /return AI_CLIENT_ENABLED && state\.aiCapability === "ready"/);
  // The box renders only for a mode other than "absent", and the mode is "absent" while the switch is off.
  const box = read("src/screens/chut/ChutTextBox.tsx");
  assert.match(box, /export function useChutTextMode\(\): ChutTextBoxMode \{\n\s+const \{ state \} = useDemo\(\);\n(\s+\/\/.*\n)?\s+if \(!AI_CLIENT_ENABLED\) return "absent";/);
  const renders = learnerFiles.filter(path => /<ChutTextBox\b/.test(read(path)));
  assert.deepEqual(renders, ["src/screens/chut/ChutCard.tsx"]);
  assert.match(read("src/screens/chut/ChutCard.tsx"), /const textMode = useChutTextMode\(\);\n\s+const withBox = textMode === "ready" \|\| textMode === "ask" \|\| textMode === "stale";/);
  assert.match(box, /const title = msg\(locale, stale \? "chut\.consent\.titleStale" : "chut\.consent\.title"\);\n\s+if \(!AI_CLIENT_ENABLED\) return null;/);
});

test("the TODO-Owner provider placeholders can never reach a learner while the switch is off", () => {
  const users = learnerFiles.filter(path => path !== "src/chut/chutTextAssist.ts" && /CHUT_TEXT_PROVIDER|TODO-Owner/.test(read(path)));
  assert.deepEqual(users, ["src/screens/chut/ChutTextBox.tsx"]);
  const box = read("src/screens/chut/ChutTextBox.tsx");
  // The only place the placeholders render is ChutTextInfoCard, whose first statement returns null with the switch off.
  const start = box.indexOf("export function ChutTextInfoCard(");
  const end = box.indexOf("\n}\n", start);
  const card = box.slice(start, end);
  assert.match(card, /^export function ChutTextInfoCard\([^\n]*\{\n(\s+\/\/.*\n)?\s+if \(!AI_CLIENT_ENABLED\) return null;/);
  const outside = box.slice(0, start) + box.slice(end);
  assert.doesNotMatch(outside, /CHUT_TEXT_PROVIDER\.|CHUT_TEXT_PROVIDER_POLICY_PLACEHOLDER\}/);
  // The privacy row shows the info card only with the switch on; the consent sheet only when the box is offered.
  const row = read("src/screens/chut/ChutTextPrivacyRow.tsx");
  assert.match(row, /\{AI_CLIENT_ENABLED && <InfoButton /);
  assert.match(row, /const offered = AI_CLIENT_ENABLED && /);
});

test("behaviour: with the box absent (the only mode while the switch is off) no sentence is ever sent or asks for consent", () => {
  const sentences = ["hôm nay thế nào", "10 phút cho lưng", "đau ngực khó thở", "tôi muốn tự tử", "x".repeat(1001), "", "cổ vai gáy mỏi quá"];
  for (const online of [true, false]) {
    for (const sentence of sentences) {
      const step = chutTextDeviceStep(parseChutIntent(sentence), { mode: "absent", online });
      assert.notEqual(step.kind, "send", sentence);
      assert.notEqual(step.kind, "consent", sentence);
    }
  }
});
