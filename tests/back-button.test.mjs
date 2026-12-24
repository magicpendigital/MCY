import assert from "node:assert/strict";
import test from "node:test";
import { decideBack, registerPasswordStep, registerSequence, sequenceHasFinishedClip, activeSequence, activePasswordStep } from "../src/app/backButton.ts";

// D1-2 (Owner approved 24/12/2026): the one order for Android's Back button or edge gesture. The first matching row wins.
// This proves the decision only; the button itself on Android 13 and 16 needs a real phone.
const at = (screen, extra = {}) => decideBack({ screen, canGoBack: true, fullscreen: false, sheet: "none", sequence: null, passwordSaving: false, ...extra });
const everything = { fullscreen: true, sheet: "open", sequence: { countingDown: true, clipsDone: 2 } };

test("a full-screen video closes first, then an open sheet, then the countdown, then the sequence", () => {
  assert.equal(at("chut-sequence", everything), "exit-fullscreen");
  assert.equal(at("chut-sequence", { ...everything, fullscreen: false }), "close-sheet");
  assert.equal(at("chut-sequence", { ...everything, fullscreen: false, sheet: "none" }), "stop-countdown");
  assert.equal(at("chut-sequence", { sequence: { countingDown: false, clipsDone: 2 } }), "stop-sequence");
});

test("a sheet that is deleting something ignores Back, on every screen", () => {
  for (const screen of ["journey", "security", "home", "chut-end"]) assert.equal(at(screen, { sheet: "busy" }), "none");
});

test("a sequence with no finished clip is left like the arrow, with nothing recorded", () => {
  assert.equal(at("chut-sequence", { sequence: { countingDown: false, clipsDone: 0 } }), "pop");
  assert.equal(at("chut-sequence"), "pop");
});

test("a sequence that is no longer on screen decides nothing", () => {
  assert.equal(at("chut-pain", { sequence: { countingDown: true, clipsDone: 3 } }), "pop");
  assert.equal(at("chut-end", { sequence: { countingDown: false, clipsDone: 3 } }), "home");
});

test("Hôm nay and the welcome screen send the app to the background, whatever lies under them", () => {
  for (const screen of ["home", "welcome"]) for (const canGoBack of [true, false]) assert.equal(at(screen, { canGoBack }), "background");
  assert.equal(at("home", { sheet: "open" }), "close-sheet");
});

test("the other tabs and Buổi vừa rồi go to Hôm nay", () => {
  for (const screen of ["journey", "discover", "profile", "chut-end"]) for (const canGoBack of [true, false]) assert.equal(at(screen, { canGoBack }), "home");
});

test("Đặt mật khẩu? is skipped like Để sau, and never while a password is being saved", () => {
  assert.equal(at("auth-password"), "skip-password");
  assert.equal(at("auth-password", { passwordSaving: true }), "none");
});

test("every other screen goes back one, and the app leaves only when there is nothing behind", () => {
  for (const screen of ["checkin", "reflection", "sync", "course-detail", "programme", "consent", "onboarding", "chut-pain", "auth-email", "auth-code", "privacy"]) {
    assert.equal(at(screen), "pop");
    assert.equal(at(screen, { canGoBack: false }), "background");
  }
});

test("only the newest sequence is active, and a late clean-up of an older one does not remove it", () => {
  const make = clipsDone => ({ countingDown: () => false, clipsDone: () => clipsDone, stopCountdown() {}, stop() {} });
  assert.equal(sequenceHasFinishedClip(), false);
  const older = registerSequence(make(0));
  assert.equal(sequenceHasFinishedClip(), false);
  const newer = registerSequence(make(1));
  older();
  assert.equal(sequenceHasFinishedClip(), true);
  assert.equal(activeSequence().clipsDone(), 1);
  newer();
  assert.equal(activeSequence(), null);
  const leave = registerPasswordStep({ saving: () => true, skip() {} });
  assert.equal(activePasswordStep().saving(), true);
  leave();
  assert.equal(activePasswordStep(), null);
});
