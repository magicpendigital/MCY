// Board AI11 client guard: the learner app never gives up before the Edge turn deadline (120 s) and, past it, stops
// waiting on its own. Fake timers, no network.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CLIENT_TURN_TIMEOUT_MS, startTurnGuard } from "../src/practice/turnGuard.ts";

test("client turn timeout is at least the 120 s Edge turn deadline", () => {
  assert.ok(CLIENT_TURN_TIMEOUT_MS >= 120_000, `got ${CLIENT_TURN_TIMEOUT_MS}`);
});

test("the guard fires once after the timeout and not before", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let fired = 0;
  startTurnGuard(() => { fired++; });
  t.mock.timers.tick(CLIENT_TURN_TIMEOUT_MS - 1);
  assert.equal(fired, 0);
  t.mock.timers.tick(1);
  assert.equal(fired, 1);
  t.mock.timers.tick(CLIENT_TURN_TIMEOUT_MS);
  assert.equal(fired, 1);
});

test("stopping the guard when the turn ends prevents it from firing", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let fired = 0;
  const stop = startTurnGuard(() => { fired++; });
  t.mock.timers.tick(60_000);
  stop();
  t.mock.timers.tick(CLIENT_TURN_TIMEOUT_MS);
  assert.equal(fired, 0);
});

test("the practice screen uses this guard and no AbortSignal.timeout (iOS 15)", () => {
  const source = readFileSync(new URL("../src/practice/PracticeFlowScreen.tsx", import.meta.url), "utf8");
  assert.match(source, /startTurnGuard\(/);
  assert.doesNotMatch(source, /AbortSignal\.timeout/);
});
