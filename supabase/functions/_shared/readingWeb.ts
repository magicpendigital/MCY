import { MANIFEST_PATH, PUBLISHED_BUCKET, unitPath, type Manifest } from "./readingPublication.ts";

// The public list behind the reading web pages (plan plans/active/2026-12-25-bai-doc-web.md). A lesson is listed only when it is both in
// the app's published manifest and allowed on the web by the database, evaluated on every read: switching it off, a new review, the
// author withdrawing consent or losing the teacher role all take it off without any copy to clean up. Public data only.
export type ReadingWebServer = {
  rpc(name: string): PromiseLike<{ data: unknown; error: unknown }>;
  storage: { from(bucket: string): { download(path: string): PromiseLike<{ data: { text(): Promise<string> } | null; error: { message?: string; statusCode?: string | number; status?: number } | null }> } };
};
export type ReadingWebUnit = { id: string; version: string; title: string; author: string; updatedAt: string | null; steps: number; images: string; image: string | null; upload?: { sha256: string; ai: boolean }; path: string };

const MEMO_MS = 30_000;
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const missing = (error: { message?: string; statusCode?: string | number; status?: number }) => String(error.statusCode ?? error.status) === "404" || /not found|does not exist/i.test(error.message ?? "");

export async function readingWebUnits(server: ReadingWebServer): Promise<ReadingWebUnit[]> {
  const { data, error } = await server.rpc("mcy_reading_web_allowed");
  if (error || !Array.isArray(data)) throw new Error("unavailable");
  if (!data.length) return [];
  const file = await server.storage.from(PUBLISHED_BUCKET).download(MANIFEST_PATH);
  if (file.error && missing(file.error)) return [];
  if (file.error || !file.data) throw new Error("unavailable");
  const manifest = JSON.parse(await file.data.text()) as Manifest;
  if (!Array.isArray(manifest?.units)) throw new Error("unavailable");
  const allowed = data.filter(plain);
  return manifest.units.flatMap(unit => {
    const row = allowed.find(r => r.candidate_id === unit.id && r.content_version === unit.version);
    if (!row || typeof row.author_name !== "string" || !row.author_name.trim() || unit.path !== unitPath(unit.id, unit.version)) return [];
    const cover = unit.uploadCover && /^[a-f0-9]{64}$/.test(unit.uploadCover.sha256) ? { sha256: unit.uploadCover.sha256, ai: unit.uploadCover.ai === true } : null;
    return [{ id: unit.id, version: unit.version, title: unit.title, author: row.author_name.trim(), updatedAt: typeof row.reviewed_at === "string" ? row.reviewed_at : null, steps: unit.steps, images: unit.coverage ?? unit.images, image: unit.imageHashes?.find(hash => /^[a-f0-9]{64}$/.test(hash)) ?? null, ...(cover ? { upload: cover } : {}), path: unit.path }];
  });
}

export function createReadingWebHandler(deps: { server: () => ReadingWebServer; now?: () => number }) {
  const now = deps.now ?? Date.now;
  let memo: { at: number; body: string } | null = null;
  let loading: Promise<void> | null = null; // one read at a time, however many requests arrive when the memo expires
  const reply = (status: number, body: string, cache: string) => new Response(body, { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff" } });
  return async (request: Request): Promise<Response> => {
    if (request.method !== "GET") return reply(405, '{"error":"method_not_allowed"}', "no-store");
    if (!memo || now() - memo.at >= MEMO_MS) {
      loading ??= (async () => {
        try { memo = { at: now(), body: JSON.stringify({ v: 1, units: await readingWebUnits(deps.server()) }) }; }
        catch { memo = null; }
        finally { loading = null; }
      })();
      await loading;
    }
    if (!memo) return reply(503, '{"error":"reading_web_unavailable"}', "no-store");
    return reply(200, memo.body, "public, max-age=30");
  };
}
