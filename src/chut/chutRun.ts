import { useSyncExternalStore } from "react";
import type { ChutRegionId } from "./sequences";

// The Chút sequence in progress, shared by the sequence screen, its header and the end screen. In memory only.
export type ChutResult = { total: number; watched: number; endedEarly: boolean; seconds: number };
/** `invited`: opened from an invite link (X2), so the sequence screen greets the friend. `totalSeconds`: the whole sequence.
 * `short` (CL1 rule R2): the 2-clip short version of the area. `programmeDay` (7-day programme): the run plays that day's two
 * clips (day 1–7) instead of the area's sequence; null for every other run. */
export type ChutRun = { id: number; regionId: ChutRegionId; clipCount: number; totalSeconds: number; result: ChutResult | null; counted: boolean; invited: boolean; short: boolean; programmeDay: number | null };

let run: ChutRun | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

export function startChutRun(regionId: ChutRegionId, options: { invited?: boolean; short?: boolean; programmeDay?: number } = {}) {
  const programmeDay = typeof options.programmeDay === "number" && Number.isInteger(options.programmeDay) && options.programmeDay >= 1 && options.programmeDay <= 7 ? options.programmeDay : null;
  run = { id: nextId++, regionId, clipCount: 0, totalSeconds: 0, result: null, counted: false, invited: Boolean(options.invited), short: Boolean(options.short), programmeDay };
  clearZeroStopNotice();
  emit();
}
/** The short version could not be built (fallback clips): the run is an ordinary one. */
export function setChutRunShort(short: boolean) {
  if (!run || run.short === short) return;
  run = { ...run, short };
  emit();
}
export function setChutClipCount(clipCount: number, totalSeconds = 0) {
  if (!run || run.clipCount === clipCount && run.totalSeconds === totalSeconds) return;
  run = { ...run, clipCount, totalSeconds };
  emit();
}
export function finishChutRun(result: ChutResult) {
  if (!run) return;
  run = { ...run, result };
  emit();
}
/** True once per run: the end screen counts a session only the first time it is shown for this run. */
export function claimChutSessionCount(): boolean {
  if (!run || run.counted || !run.result) return false;
  run = { ...run, counted: true };
  return true;
}
export function getChutRun() { return run; }

// CL1 screen 8 (Owner 3/12): after a stop with no clip finished, Hôm nay shows one status line once; any next tap or a
// new run clears it. In memory only, nothing is recorded.
let zeroStopNotice = false;
let stopWatching: (() => void) | null = null;
export function clearZeroStopNotice() {
  stopWatching?.();
  stopWatching = null;
  if (!zeroStopNotice) return;
  zeroStopNotice = false;
  emit();
}
/** Called from the "Dừng chuỗi" tap itself, so the next touch or key press anywhere is "something else". */
export function showZeroStopNotice() {
  zeroStopNotice = true;
  emit();
  stopWatching?.();
  if (typeof document === "undefined") return;
  const clear = () => clearZeroStopNotice();
  document.addEventListener("pointerdown", clear, true);
  document.addEventListener("keydown", clear, true);
  stopWatching = () => { document.removeEventListener("pointerdown", clear, true); document.removeEventListener("keydown", clear, true); };
}
export function useZeroStopNotice(): boolean {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => zeroStopNotice, () => zeroStopNotice);
}

export function useChutRun(): ChutRun | null {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => run, () => run);
}
