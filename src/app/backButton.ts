// D1-2 (board approved by the Owner 24/12/2026): one order for Android's Back button or edge gesture. Pure decision, so the whole
// table is tested without a phone (tests/back-button.test.mjs); AndroidBackButton.tsx reads the screen and carries it out.
// The on-screen keyboard is not here: Android hides it itself before the app hears of the press.

export type BackAction = "exit-fullscreen" | "close-sheet" | "stop-countdown" | "stop-sequence" | "skip-password" | "background" | "home" | "pop" | "none";
export type BackContext = {
  /** Id of the screen on top. */
  screen: string;
  canGoBack: boolean;
  fullscreen: boolean;
  /** "busy": the sheet is deleting something and must not be left half-way. */
  sheet: "none" | "open" | "busy";
  sequence: { countingDown: boolean; clipsDone: number } | null;
  passwordSaving: boolean;
};

export function decideBack(context: BackContext): BackAction {
  const { screen, sequence } = context;
  if (context.fullscreen) return "exit-fullscreen";
  if (context.sheet !== "none") return context.sheet === "busy" ? "none" : "close-sheet";
  if (screen === "chut-sequence" && sequence) {
    if (sequence.countingDown) return "stop-countdown";
    // B3: with a finished clip, leaving is "Dừng chuỗi", so the session is kept. Without one there is nothing to keep.
    if (sequence.clipsDone > 0) return "stop-sequence";
  }
  if (screen === "home" || screen === "welcome") return "background";
  if (screen === "journey" || screen === "discover" || screen === "profile" || screen === "chut-end") return "home";
  if (screen === "auth-password") return context.passwordSaving ? "none" : "skip-password";
  // The first screen of the flow has no screen behind it, so its arrow does nothing; Back then leaves the app as Android does.
  return context.canGoBack ? "pop" : "background";
}

// What the screen on top lets Back (and the sequence's header arrow) do. A screen registers while it is mounted; a leaving
// screen stays mounted during its animation, so a clean-up removes only its own entry.
export type SequenceControls = { countingDown: () => boolean; clipsDone: () => number; stopCountdown: () => void; stop: () => void };
export type PasswordStepControls = { saving: () => boolean; skip: () => void };

let sequenceControls: SequenceControls | null = null;
let passwordControls: PasswordStepControls | null = null;

export function registerSequence(controls: SequenceControls): () => void {
  sequenceControls = controls;
  return () => { if (sequenceControls === controls) sequenceControls = null; };
}
export function registerPasswordStep(controls: PasswordStepControls): () => void {
  passwordControls = controls;
  return () => { if (passwordControls === controls) passwordControls = null; };
}
export const activeSequence = () => sequenceControls;
export const activePasswordStep = () => passwordControls;
export const sequenceHasFinishedClip = () => (sequenceControls?.clipsDone() ?? 0) > 0;
