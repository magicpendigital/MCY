// Vercel build only (vercel.json), after `npm run build`: writes the introduction pages into dist/client and adds the public ones
// to its sitemap. Not part of `npm run build`, so the Android and iOS apps do not carry them.
// On the branches that serve the public site only pages the Owner approved are written; on other branches every page is written
// as a marked, noindex draft so the Owner can read it and copy its code. A page that fails a check is left out and reported; it
// never stops the build of the app.
//   node scripts/build-public-pages.mjs            build (strict unless this is a Vercel preview of another branch)
//   node scripts/build-public-pages.mjs --hashes   print each page's current approval code
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ORIGIN } from "../api/_lib/readingWebPage.js";
import { PROGRAMME_ENABLED } from "../src/chut/programme.ts";
import { PROGRAMME_SLUG, SLUGS, appMinutes, approvalOf, fill, minuteMismatches, pageHash, problems, renderPage, supportEmail } from "./lib/publicPages.mjs";

const PUBLIC_BRANCHES = new Set(["main", "production"]);

export const draftsAllowed = env => Boolean(env.VERCEL && env.VERCEL_GIT_COMMIT_REF && env.VERCEL_ENV !== "production" && !PUBLIC_BRANCHES.has(env.VERCEL_GIT_COMMIT_REF));

export function readPages(root) {
  const email = supportEmail(readFileSync(new URL("public/delete-account.html", root), "utf8"));
  const approvals = JSON.parse(readFileSync(new URL("content/public-pages/approvals.json", root), "utf8"));
  const pages = SLUGS.map(slug => {
    const page = fill(JSON.parse(readFileSync(new URL(`content/public-pages/${slug}.json`, root), "utf8")), email);
    return { slug, page, hash: pageHash(page) };
  });
  return { email, approvals, pages };
}

export async function readManifest(env, fetcher = fetch) {
  const base = String(env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  if (!base.startsWith("https://")) return null;
  try {
    const response = await fetcher(`${base}/storage/v1/object/public/content-published/manifest.json`, { signal: AbortSignal.timeout(10000), headers: { accept: "application/json" } });
    if (!response.ok) return null;
    const manifest = await response.json();
    return Array.isArray(manifest?.lessons) && Array.isArray(manifest?.groups) ? manifest : null;
  } catch {
    return null;
  }
}

// The live catalogue is only used to hide minutes that differ and to keep teacher names and video ids out. A catalogue of an
// unexpected shape counts as unreadable.
function catalogue(manifest) {
  try {
    return {
      names: (manifest?.teachers ?? []).map(teacher => teacher?.name).filter(Boolean),
      videoIds: (manifest?.lessons ?? []).map(lesson => lesson?.youtube_id).filter(Boolean),
      minutes: appMinutes(manifest),
    };
  } catch {
    return { names: [], videoIds: [], minutes: appMinutes(null) };
  }
}

/** Decides what is written. Pure: the files come in, `{ outputs, sitemap, notes }` comes out. */
export function plan({ email, approvals, pages }, { manifest = null, drafts = false, programme = PROGRAMME_ENABLED } = {}) {
  const notes = [];
  const { names, videoIds, minutes } = catalogue(manifest);
  const chosen = pages.flatMap(({ slug, page, hash }) => {
    if (slug === PROGRAMME_SLUG && !programme) { notes.push(`${slug}: the programme is switched off, not built`); return []; }
    const approval = approvalOf(approvals, slug, hash);
    const found = problems(page, { email, slug, names, videoIds });
    if (found.length) { notes.push(`${approval ? "WARNING, approved page " : ""}${slug}: not built (${found.join(", ")})`); return []; }
    if (!approval && !drafts) { notes.push(`${slug}: not approved (current code ${hash}), not built`); return []; }
    return [{ slug, page, hash, approval }];
  });
  const published = new Set(chosen.map(item => item.page.path));
  const outputs = chosen.map(({ slug, page, hash, approval }) => {
    let wrong = [];
    if (slug === PROGRAMME_SLUG) {
      wrong = minuteMismatches(page, minutes);
      if (wrong.length) notes.push(`${slug}: minutes of day ${wrong.join(", ")} do not match the app (or cannot be read); shown as "2 bài"`);
    }
    return { slug, file: `${slug}.html`, html: renderPage(page, { date: approval?.date ?? "", draft: approval ? "" : hash, published, wrong }) };
  });
  const sitemap = chosen.filter(item => item.approval).map(({ page, approval }) => `  <url><loc>${ORIGIN}${page.path}</loc><lastmod>${approval.date}</lastmod></url>\n`).join("");
  return { outputs, sitemap, notes };
}

/** Writes the pages into `dist/client` under `root` and lists the public ones in its sitemap. */
export async function build(root, env, { drafts = draftsAllowed(env), fetcher } = {}) {
  const source = readPages(root);
  const out = new URL("dist/client/", root);
  if (!existsSync(out)) throw new Error("dist/client is missing: run `npm run build` first");
  const result = plan(source, { manifest: await readManifest(env, fetcher), drafts });
  for (const { file, html } of result.outputs) writeFileSync(new URL(file, out), html);
  if (result.sitemap) {
    const file = new URL("sitemap.xml", out);
    writeFileSync(file, readFileSync(file, "utf8").replace("</urlset>", `${result.sitemap}</urlset>`));
  }
  return result;
}

export async function main(root, env, argv = []) {
  if (argv.includes("--hashes")) {
    const source = readPages(root);
    for (const { slug, hash } of source.pages) console.log(`${slug}  ${hash}  ${approvalOf(source.approvals, slug, hash) ? "approved" : "not approved"}`);
    return;
  }
  // These pages must never stop the app itself from being deployed.
  try {
    const result = await build(root, env, argv.includes("--drafts") ? { drafts: true } : {});
    for (const note of result.notes) console.log(`public pages: ${note}`);
    console.log(`public pages: ${result.outputs.length} written`);
  } catch (error) {
    console.log(`public pages: skipped, nothing more written (${error.message})`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(new URL("../", import.meta.url), process.env, process.argv.slice(2));
