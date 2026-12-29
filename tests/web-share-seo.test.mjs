// S1 and S2 (plan 2026-12-24-uiux-dot1-code, board D1-9, Owner 24/12): what a link preview, a browser tab, a crawler and a mistyped
// address get from the static files, and the header rules in vercel.json. Static checks only: how Vercel applies vercel.json is
// proven on the Preview URL, never here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = (...parts) => path.join(repo, ...parts);
const read = (...parts) => readFileSync(file(...parts), "utf8");
const ORIGIN = "https://motchutyoga.magicpendigital.com";
const DESCRIPTION = "Vạn chút an yên. Vài phút yoga nhẹ, miễn phí, không cần tài khoản.";
const SEARCH_TITLE = "Một chút yoga: bài yoga ngắn, miễn phí, tập tại nhà";
const MARK_ARC = "M67 19C53 12 36 15 25 26C13 38 12 56 21 70C29 82 44 87 58 82";

const index = read("index.html");
const metas = (html, attribute, key) => [...html.matchAll(/<meta\b[^>]*>/g)].map(m => m[0])
  .filter(tag => tag.includes(`${attribute}="${key}"`)).map(tag => tag.match(/content="([^"]*)"/)?.[1]);

function png(...parts) {
  const data = readFileSync(file(...parts));
  assert.equal(data.subarray(1, 4).toString("latin1"), "PNG", `${parts.join("/")} is a PNG`);
  return { bytes: data.length, width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

test("the root page carries the approved search title, description and one canonical address in static HTML", () => {
  assert.deepEqual([...index.matchAll(/<title>([^<]*)<\/title>/g)].map(m => m[1]), [SEARCH_TITLE]);
  assert.deepEqual(metas(index, "name", "description"), [DESCRIPTION]);
  assert.deepEqual([...index.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map(m => m[1]), [`${ORIGIN}/`]);
  assert.doesNotMatch(index, /noindex/, "the root page must stay indexable");
});

test("the app keeps the search title after it draws, so a crawler that runs JavaScript sees the same one", () => {
  assert.ok(read("src", "Prototype.tsx").includes(`"${SEARCH_TITLE}"`));
});

test("the root link card has the short name, the same description and a 1200x630 image under 100 KB", () => {
  assert.deepEqual(metas(index, "property", "og:title"), ["Một chút yoga"]);
  assert.deepEqual(metas(index, "property", "og:description"), [DESCRIPTION]);
  assert.deepEqual(metas(index, "property", "og:url"), [`${ORIGIN}/`]);
  assert.deepEqual(metas(index, "property", "og:type"), ["website"]);
  assert.deepEqual(metas(index, "property", "og:locale"), ["vi_VN"]);
  assert.deepEqual(metas(index, "name", "twitter:card"), ["summary_large_image"]);
  assert.deepEqual(metas(index, "property", "og:image"), [`${ORIGIN}/share/og-home.png`]);
  const image = png("public", "share", "og-home.png");
  assert.deepEqual([image.width, image.height], [1200, 630]);
  assert.deepEqual([metas(index, "property", "og:image:width")[0], metas(index, "property", "og:image:height")[0]], ["1200", "630"]);
  assert.ok(image.bytes < 100_000, `og-home.png is ${image.bytes} bytes`);
});

test("tab and home-screen icons exist and show the ivory mark on forest", () => {
  const svg = read("public", "favicon.svg");
  assert.match(svg, /<rect[^>]*fill="#283D31"/);
  assert.match(svg, /stroke="#FFFCF7"/);
  assert.ok(svg.includes(MARK_ARC), "the tab icon keeps the brand geometry");
  assert.match(index, /<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"/);
  assert.match(index, /<link rel="icon" href="\/favicon\.ico" sizes="32x32"/);
  assert.match(index, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"/);
  assert.deepEqual(metas(index, "name", "apple-mobile-web-app-title"), ["Một chút yoga"]);
  const touch = png("public", "apple-touch-icon.png");
  assert.deepEqual([touch.width, touch.height], [180, 180]);
  const ico = readFileSync(file("public", "favicon.ico"));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4), ico[6], ico[7]], [0, 1, 1, 32, 32]);
  assert.equal(ico.readUInt32LE(14) + ico.readUInt32LE(18), ico.length, "the icon directory points at the whole image");
});

test("the web app manifest lets a phone add the site to its home screen, with the same name, words and icon", () => {
  assert.match(index, /<link rel="manifest" href="\/site\.webmanifest"/);
  const manifest = JSON.parse(read("public", "site.webmanifest"));
  assert.equal(manifest.name, "Một chút yoga");
  assert.equal(manifest.short_name, "Một chút yoga");
  assert.equal(manifest.description, DESCRIPTION);
  assert.deepEqual([manifest.lang, manifest.id, manifest.start_url, manifest.scope, manifest.display], ["vi", "/", "/", "/", "standalone"]);
  assert.deepEqual(manifest.icons.map(icon => [icon.src, icon.sizes, icon.purpose]), [
    ["/icon-192.png", "192x192", "any"],
    ["/icon-512.png", "512x512", "any"],
    ["/icon-512.png", "512x512", "maskable"],
  ]);
  for (const icon of manifest.icons) {
    const image = png("public", icon.src.slice(1));
    assert.equal(`${image.width}x${image.height}`, icon.sizes);
  }
});

test("the loading placeholder keeps the thin forest mark on ivory (approved K0), not the tab icon", () => {
  const boot = index.match(/<div class="mcy-boot"[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.doesNotMatch(boot, /favicon/);
  assert.ok(boot.includes(MARK_ARC));
  assert.match(boot, /stroke="#283D31" stroke-width="5\.2"/);
});

test("robots.txt lets crawlers read everything and names the sitemap", () => {
  const robots = read("public", "robots.txt");
  assert.match(robots, /^User-agent: \*$/m);
  // A blocked page could still be listed, because the crawler would never see its noindex header.
  assert.doesNotMatch(robots, /^Disallow: *\S/m);
  assert.match(robots, new RegExp(`^Sitemap: ${ORIGIN.replaceAll(".", "\\.")}/sitemap\\.xml$`, "m"));
});

test("sitemap.xml lists only existing pages that may be indexed", () => {
  const urls = [...read("public", "sitemap.xml").matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls, ["/", "/privacy.html", "/terms.html", "/delete-account.html"].map(page => ORIGIN + page));
  for (const url of urls.slice(1)) {
    const page = url.slice(ORIGIN.length + 1);
    assert.ok(existsSync(file("public", page)), page);
    assert.doesNotMatch(read("public", page), /noindex/);
  }
});

test("404.html is one self-contained Vietnamese page with a way back", () => {
  const html = read("public", "404.html");
  assert.match(html, /<html lang="vi">/);
  assert.match(html, /<h1>Không tìm thấy trang<\/h1>/);
  assert.match(html, /Đường dẫn này không có hoặc đã đổi\./);
  assert.match(html, /<a class="go" href="\/">Mở Một chút yoga/);
  for (const [href, label] of [["/terms.html", "Điều khoản sử dụng"], ["/privacy.html", "Chính sách quyền riêng tư"], ["/delete-account.html", "Yêu cầu xóa tài khoản"]]) {
    assert.ok(html.includes(`<a href="${href}">${label}</a>`), label);
    assert.ok(existsSync(file("public", href.slice(1))));
  }
  assert.match(html, /prefers-color-scheme:\s*dark/);
  // It answers at any depth (/a/b/c), so no address may be relative, and it must not depend on the app bundle.
  for (const [, target] of html.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(target, /^\//, target);
  assert.doesNotMatch(html, /<script/);
});

const vercel = JSON.parse(read("vercel.json"));
const rule = source => vercel.headers.find(entry => entry.source === source && !entry.has);
const headerOf = (entry, key) => entry?.headers.find(header => header.key.toLowerCase() === key.toLowerCase())?.value;

test("vercel.json keeps the public addresses: the sign-in, tap and reading-page rewrites, no cleanUrls, no redirects", () => {
  assert.deepEqual(vercel.rewrites, [
    { source: "/auth/callback", destination: "/" },
    { source: "/tap/:topic", destination: "/tap/:topic.html" },
    // Reading lessons on the web (plans/active/2026-12-25-bai-doc-web.md): rendered by api/bai-doc.js, checked in tests/reading-web.test.mjs.
    { source: "/bai-doc", destination: "/api/bai-doc" },
    { source: "/bai-doc/:id", destination: "/api/bai-doc?id=:id" },
    { source: "/sitemap-bai-doc.xml", destination: "/api/bai-doc?view=sitemap" },
    // Introduction pages, written by scripts/build-public-pages.mjs only once the Owner approves them (tests/public-pages.test.mjs).
    { source: "/gioi-thieu", destination: "/gioi-thieu.html" },
    { source: "/7-ngay-lam-quen", destination: "/7-ngay-lam-quen.html" },
    { source: "/an-toan-khi-tap", destination: "/an-toan-khi-tap.html" },
    { source: "/tro-giup", destination: "/tro-giup.html" },
  ]);
  for (const key of ["cleanUrls", "trailingSlash", "redirects", "routes"]) assert.equal(vercel[key], undefined, key);
});

test("the staff workspace and the sign-in callback are noindex; nothing else is", () => {
  const noindex = vercel.headers.filter(entry => headerOf(entry, "X-Robots-Tag"));
  assert.deepEqual(noindex.map(entry => [entry.source, entry.has ?? null, headerOf(entry, "X-Robots-Tag")]), [
    ["/(.*)", [{ type: "query", key: "workspace" }], "noindex"],
    ["/staff.html", null, "noindex"],
    ["/auth/callback", null, "noindex"],
  ]);
});

// PL-24 (plan 2026-12-24-pl22-pl24-staff-link-headers): the header policy, value by value. The content policy is report-only on purpose:
// it can only write to the browser console, so it cannot break sign-in, the YouTube player or Supabase calls.
const REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com https://*.supabase.co",
  "media-src 'self' blob: https://*.supabase.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.youtube.com",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// The one enforced content policy: /player.html, the video frame of the installed iOS app (not a learner page, never indexed by
// its own meta tag). Only the app may frame it and it may load nothing but its script and the YouTube player.
const PLAYER_PAGE = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'unsafe-inline'",
  "frame-src https://www.youtube-nocookie.com",
  "frame-ancestors capacitor://localhost",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

test("the header set is exactly the reviewed one, with the reviewed values", () => {
  const keys = new Set(vercel.headers.flatMap(entry => entry.headers.map(header => header.key)));
  assert.deepEqual([...keys].sort(), ["Cache-Control", "Content-Security-Policy", "Content-Security-Policy-Report-Only", "Referrer-Policy", "X-Content-Type-Options", "X-Frame-Options", "X-Robots-Tag"]);
  const all = rule("/(.*)");
  assert.equal(headerOf(all, "X-Content-Type-Options"), "nosniff");
  assert.equal(headerOf(all, "Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(headerOf(all, "Content-Security-Policy-Report-Only"), REPORT_ONLY);
});

test("no enforcing content policy and no framing rule on the learner pages", () => {
  const enforced = vercel.headers.filter(entry => headerOf(entry, "Content-Security-Policy"));
  assert.deepEqual(enforced.map(entry => [entry.source, entry.has ?? null, headerOf(entry, "Content-Security-Policy")]), [["/player.html", null, PLAYER_PAGE]]);
  assert.match(read("public", "player.html"), /<meta name="robots" content="noindex"/);
  assert.equal(headerOf(rule("/(.*)"), "X-Frame-Options"), undefined);
});

test("the staff workspace, its old address and the sign-in callback refuse to be framed", () => {
  const framed = vercel.headers.filter(entry => headerOf(entry, "X-Frame-Options"));
  assert.deepEqual(framed.map(entry => [entry.source, entry.has ?? null, headerOf(entry, "X-Frame-Options")]), [
    ["/(.*)", [{ type: "query", key: "workspace" }], "DENY"],
    ["/staff.html", null, "DENY"],
    ["/auth/callback", null, "DENY"],
  ]);
});

test("every address that must not be indexed also refuses framing, and the reverse", () => {
  const norm = entry => `${entry.source}|${JSON.stringify(entry.has ?? null)}`;
  const noindex = vercel.headers.filter(entry => headerOf(entry, "X-Robots-Tag")).map(norm).sort();
  const framed = vercel.headers.filter(entry => headerOf(entry, "X-Frame-Options")).map(norm).sort();
  assert.deepEqual(framed, noindex);
});

test("no learner screen sends people to /staff.html, which the web build does not serve (PL-22)", () => {
  const offenders = [];
  const walk = dir => { for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(tsx?|css)$/.test(name) && /(?:href|to|url)\s*[=:(]\s*["'`]\/staff\.html/.test(readFileSync(full, "utf8"))) offenders.push(path.relative(repo, full));
  } };
  walk(file("src"));
  assert.deepEqual(offenders, []);
});

test("the delete-account mail subject keeps its Vietnamese marks, encoded as UTF-8 (PL-24)", () => {
  const html = read("public", "delete-account.html");
  const subject = html.match(/mailto:[^"?]+\?subject=([^"&]+)/)?.[1];
  assert.ok(subject, "the page has a pre-filled subject");
  assert.equal(decodeURIComponent(subject), "Yêu cầu xóa tài khoản Một chút yoga");
});

// The capture group is a plain regular expression, so the same text can be tried on real file names.
const immutable = vercel.headers.filter(entry => headerOf(entry, "Cache-Control"));
const matches = name => new RegExp(`^${immutable[0].source.replace(/:file(?=\()/, "")}$`).test(name);
const files = (dir, base = dir) => readdirSync(dir).flatMap(name => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? files(full, base) : ["/" + path.relative(base, full).split(path.sep).join("/")];
});

test("immutable caching covers only content-hashed names, never a file from public/", () => {
  assert.equal(immutable.length, 1);
  assert.equal(headerOf(immutable[0], "Cache-Control"), "public, max-age=31536000, immutable");
  assert.ok(matches("/assets/index-BiFV46G2.js"));
  assert.ok(matches("/assets/teacher--FAJU8EG.js"));
  assert.ok(matches("/assets/roboto-vietnamese-400-normal-D2PTxGxD.woff2"));
  // "full-512" is eight characters after a hyphen: a looser rule would freeze this unhashed picture for a year.
  assert.ok(!matches("/assets/body-map-neutral-full-512.webp"));
  for (const page of ["/", "/index.html", "/favicon.svg", "/share/og-home.png"]) assert.ok(!matches(page), page);
  assert.deepEqual(files(file("public")).filter(matches), []);
});

test("every file the build writes with a hash is covered", { skip: !existsSync(file("dist/client/assets")) && "dist not built" }, () => {
  const fromPublic = new Set(files(file("public")));
  const built = files(file("dist", "client", "assets"), file("dist", "client")).filter(name => !fromPublic.has(name));
  assert.ok(built.length > 0);
  assert.deepEqual(built.filter(name => !matches(name)), []);
});
