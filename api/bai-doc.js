// Vercel function behind /bai-doc, /bai-doc/:id and /sitemap-bai-doc.xml (rewrites in vercel.json; plan
// plans/active/2026-12-25-bai-doc-web.md). It reads only public data: the list from the Edge function reading-web and the published unit
// files. The CDN keeps a page for a few minutes, so a lesson that is switched off disappears shortly after (Owner 25/12).
import { emptyPage, gonePage, indexPage, lessonPage, sitemap, unavailablePage } from "./_lib/readingWebPage.js";

// With the 30-second memory of reading-web this keeps "switched off → gone" at about five minutes.
const CACHE = "public, max-age=0, s-maxage=270";
const ID = /^[a-z0-9_-]{1,80}$/;
const PATH = /^units\/[a-z0-9_-]{1,80}\/[a-f0-9]{64}\.json$/;

const reply = (status, body, type = "text/html; charset=utf-8", headers = {}) =>
  new Response(body, { status, headers: { "content-type": type, "cache-control": status === 503 ? "no-store" : CACHE, ...(status === 503 ? { "retry-after": "300" } : {}), ...headers } });

export function createReadingPages({ env = () => process.env, fetcher = (url, options) => fetch(url, options) } = {}) {
  const getJson = async url => {
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    return { status: response.status, data: response.ok ? await response.json() : null };
  };
  return async request => {
    if (request.method !== "GET" && request.method !== "HEAD") return reply(405, "", "text/plain; charset=utf-8", { allow: "GET, HEAD", "cache-control": "no-store" });
    const url = new URL(request.url);
    const wantsSitemap = url.searchParams.get("view") === "sitemap" || url.pathname === "/sitemap-bai-doc.xml";
    const id = url.searchParams.get("id") ?? url.pathname.match(/^\/bai-doc\/([^/]+)\/?$/)?.[1] ?? null;
    try {
      const base = String(env().VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
      if (!base.startsWith("https://")) throw new Error("not_configured");
      const listed = await getJson(`${base}/functions/v1/reading-web`);
      // 404: the function is not deployed yet, so there is no lesson on the web. Anything else that fails is temporary.
      if (listed.status !== 404 && !Array.isArray(listed.data?.units)) throw new Error("list_unavailable");
      const units = (listed.data?.units ?? []).filter(unit => ID.test(unit?.id ?? "") && PATH.test(unit?.path ?? "") && typeof unit.author === "string" && unit.author);
      const published = `${base}/storage/v1/object/public/reading-published`;
      const imageUrl = (sha, extension = "webp") => `${published}/${sha}.${extension === "jpg" ? "jpg" : "webp"}`;
      if (wantsSitemap) return reply(200, sitemap(units), "application/xml; charset=utf-8");
      if (id === null) return units.length ? reply(200, indexPage(units, imageUrl)) : reply(404, emptyPage());
      const entry = units.find(unit => unit.id === id);
      if (!entry) return reply(404, units.length ? gonePage() : emptyPage());
      const file = await getJson(`${published}/${entry.path}`);
      const unit = file.data;
      if (unit?.v !== 1 || typeof unit.title !== "string" || !Array.isArray(unit.steps) || !Array.isArray(unit.stopGuidance) || !unit.stopGuidance.length) throw new Error("unit_unavailable");
      return reply(200, lessonPage(entry, unit, imageUrl));
    } catch {
      return reply(503, unavailablePage());
    }
  };
}

const handle = createReadingPages();
export default { fetch: request => handle(request) };
