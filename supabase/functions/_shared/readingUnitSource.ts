import { validReadingUnit } from "./contentWorkspaceContract.ts";
import { readingUnitCandidates, type ReadingUnitContent } from "./readingUnitCandidates.ts";
import type { PublishableUnit } from "./readingPublication.ts";

// Where the reading units come from (E2, Owner 2026-11-30): the database is the source of truth. A unit the Owner has approved in the
// content workspace (every version a teacher or the Owner saved, after review) is published from its database copy. The static
// registry only fills in units that have no approved database version yet, so nothing disappears while the import is pending.
const sha = /^[a-f0-9]{64}$/;
const itemId = /^[a-z0-9_-]{1,80}$/;
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

// Approved database versions in the shape the publication code expects. Rows that are malformed or fail the strict payload check are
// skipped (that version simply is not published); they never reach a learner.
export function databaseReadingUnits(rows: unknown): PublishableUnit[] {
  if (!Array.isArray(rows)) return [];
  const out: PublishableUnit[] = [];
  for (const row of rows) {
    if (!plain(row) || typeof row.item_id !== "string" || !itemId.test(row.item_id) || !Number.isInteger(row.seq) || Number(row.seq) < 1
      || typeof row.content_hash !== "string" || !sha.test(row.content_hash) || typeof row.title !== "string" || !row.title.trim() || row.title.length > 200
      || !plain(row.payload) || !validReadingUnit(row.payload)) continue;
    out.push({ id: row.item_id, scope: "learning_reading", version: row.content_hash, title: row.title.trim(), unit: row.payload as unknown as ReadingUnitContent, seq: Number(row.seq) });
  }
  return out;
}

// Database versions first; a registry unit is kept only when no database version carries the same id and hash.
export function mergeReadingUnits(database: readonly PublishableUnit[], registry: readonly PublishableUnit[] = readingUnitCandidates): PublishableUnit[] {
  const covered = new Set(database.map(c => `${c.id}\n${c.version}`));
  return [...registry.filter(c => !covered.has(`${c.id}\n${c.version}`)).map(c => ({ ...c, seq: 0 })), ...database];
}

// If the database read fails (for example the function is not there yet) the registry alone keeps today's behaviour.
export async function loadReadingUnits(actor: string, rpc: Rpc): Promise<PublishableUnit[]> {
  try {
    const { data, error } = await rpc("mcy_reading_unit_versions", { p_actor_id: actor });
    return mergeReadingUnits(error ? [] : databaseReadingUnits(data));
  } catch { return mergeReadingUnits([]); }
}

// The newest version of each unit, by seq (registry-only units have seq 0).
export function newestPerUnit<T extends { id: string; seq?: number }>(units: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const unit of units) { const current = best.get(unit.id); if (!current || (unit.seq ?? 0) > (current.seq ?? 0)) best.set(unit.id, unit); }
  return [...best.values()];
}
