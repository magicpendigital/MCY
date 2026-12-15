import { useSyncExternalStore } from "react";
import { localDay } from "./practiceLog";
import { markDayDone, parseProgramme, PROGRAMME_KEY, serializeProgramme, type ProgrammeState } from "./programme";

// The device store of the 7-day programme (see programme.ts). The in-memory copy is the source of truth for this run; storage is
// a best-effort mirror (blocked storage keeps the progress until the app is closed). Nothing is sent anywhere.
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

let current: ProgrammeState | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

export function loadProgramme(storage: StorageLike | null = defaultStorage()): ProgrammeState | null {
  if (current !== undefined) return current;
  let raw: string | null = null;
  try { raw = storage ? storage.getItem(PROGRAMME_KEY) : null; } catch { raw = null; }
  current = parseProgramme(raw);
  return current;
}

function save(next: ProgrammeState | null, storage: StorageLike | null = defaultStorage()) {
  current = next;
  emit();
  if (!storage) return;
  try {
    if (next) storage.setItem(PROGRAMME_KEY, serializeProgramme(next));
    else storage.removeItem(PROGRAMME_KEY);
  } catch {
    // Storage is full or blocked: the progress stays in memory for this run.
  }
}

/** Records one day as watched to the end (today's local date). Returns true when this was the first time that day was done. */
export function recordProgrammeDay(day: number): boolean {
  const before = loadProgramme();
  const after = markDayDone(before, day, localDay());
  if (after === before) return false;
  save(after);
  return true;
}

/** "Bắt đầu lại từ ngày 1": forgets all progress on this device. */
export function restartProgramme() {
  save(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The device progress, re-rendering when a day is recorded or the programme is restarted. */
export function useProgramme(): ProgrammeState | null {
  return useSyncExternalStore(subscribe, () => loadProgramme(), () => loadProgramme());
}
