// Reading offline (board docs/design/2026-12-25-g2-g3-de-xuat.html, section 2; Owner 28/12/2026): the last five lessons opened
// stay on this device, text only (pictures are never stored), with the last list of switched-on lessons so they can be reached.
// Online the app always takes the new copy; a lesson that was switched off or replaced loses its saved copy as soon as a list
// says so. readingLibraryApi.ts checks everything read back here before it is shown.

export const OFFLINE_KEY = "mcy.readingOffline.v1";
export const OFFLINE_LIMIT = 5;

export type KeptEntry = { id: string; version: string; title: string; steps: number; images: string; path: string };
type KeptLesson = { id: string; version: string; savedAt: string; unit: unknown };
type Shelf = { units: KeptEntry[]; lessons: KeptLesson[] };

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));

function read(): Shelf {
  try {
    const data = JSON.parse(window.localStorage.getItem(OFFLINE_KEY) ?? "null") as unknown;
    if (!isObject(data) || !Array.isArray(data.units) || !Array.isArray(data.lessons)) return { units: [], lessons: [] };
    const lessons = data.lessons.filter((item): item is KeptLesson =>
      isObject(item) && typeof item.id === "string" && typeof item.version === "string" && typeof item.savedAt === "string");
    return { units: data.units as KeptEntry[], lessons: lessons.slice(0, OFFLINE_LIMIT) };
  } catch {
    return { units: [], lessons: [] };
  }
}

// A full store drops the oldest lessons first; the list is small and goes last.
function write(shelf: Shelf) {
  for (let keep = shelf.lessons.length; keep >= 0; keep -= 1) {
    try {
      window.localStorage.setItem(OFFLINE_KEY, JSON.stringify({ units: shelf.units, lessons: shelf.lessons.slice(0, keep) }));
      return;
    } catch { /* try again with one lesson fewer */ }
  }
}

/** A list the server answered with: kept, and saved lessons it no longer names at that version are removed. */
export function keepList(units: KeptEntry[]) {
  const shelf = read();
  write({
    units: units.map(({ id, version, title, steps, images, path }) => ({ id, version, title, steps, images, path })),
    lessons: shelf.lessons.filter(lesson => units.some(unit => unit.id === lesson.id && unit.version === lesson.version)),
  });
}

export const keptList = (): KeptEntry[] => read().units;
export const hasKeptLessons = () => read().lessons.length > 0;

export function keepLesson(unit: { id: string; version: string }, now: Date = new Date()) {
  const shelf = read();
  const lessons = [{ id: unit.id, version: unit.version, savedAt: now.toISOString(), unit }, ...shelf.lessons.filter(item => item.id !== unit.id)];
  write({ units: shelf.units, lessons: lessons.slice(0, OFFLINE_LIMIT) });
}

export function keptLesson(id: string, version: string): { unit: unknown; savedAt: string } | null {
  const found = read().lessons.find(item => item.id === id && item.version === version);
  return found ? { unit: found.unit, savedAt: found.savedAt } : null;
}

export function dropLesson(id: string) {
  const shelf = read();
  if (shelf.lessons.some(item => item.id === id)) write({ units: shelf.units, lessons: shelf.lessons.filter(item => item.id !== id) });
}

/** "24/12", in the device's own time. */
export function savedDay(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
}
