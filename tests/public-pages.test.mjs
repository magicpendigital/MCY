// The four introduction pages (plan plans/active/2026-12-29-trang-gioi-thieu-web.md, boards TB-1…TB-3). Offline: the pages are
// built from the files in the repository; the catalogue is a fictional snapshot.
import assert from "node:assert/strict";
import test from "node:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build, draftsAllowed, main, plan, readManifest, readPages } from "../scripts/build-public-pages.mjs";
import { MIN_WORDS, SLUGS, appMinutes, approvalOf, fill, minuteMismatches, pageHash, problems, renderBody, renderPage, wordCount } from "../scripts/lib/publicPages.mjs";
import { PROGRAMME_DAY_DEFS } from "../src/chut/programme.ts";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const source = readPages(root);
const bySlug = Object.fromEntries(source.pages.map(item => [item.slug, item]));
const approve = (...slugs) => ({ ...source, approvals: Object.fromEntries(slugs.map(slug => [slug, { sha256: bySlug[slug].hash, date: "2027-01-02" }])) });

// A catalogue whose seven days last what the pages say: 60 s is shown as "1", 90 s as "1,5", 120 s as "2".
const seconds = { 1: 120, 2: 60, 3: 90, 4: 90, 5: 60, 6: 90, 7: 120 };
function manifest(change = {}) {
  const groups = new Map(), lessons = [];
  for (const def of PROGRAMME_DAY_DEFS) {
    def.clips.forEach(ref => {
      const id = ref.lessonId.startsWith("video-") ? ref.lessonId : `video-${ref.courseId}-${ref.lessonId}`;
      const total = change[def.day] ?? seconds[def.day];
      lessons.push({ id, title: id, youtube_id: `yt_${def.day}_${lessons.length}`, duration: `0:${total / 2}`.replace("0:60", "1:00"), visibility: "unlisted", orientation: "portrait" });
      const group = `group-${ref.courseId}`;
      groups.set(group, [...(groups.get(group) ?? []), id]);
    });
  }
  return { groups: [...groups].map(([id, lesson_ids]) => ({ id, title: id, lesson_ids })), lessons };
}

test("every approval entry is for one of the four pages and for the words it shows today", () => {
  const approvals = JSON.parse(read("content/public-pages/approvals.json"));
  for (const [slug, entry] of Object.entries(approvals)) {
    assert.ok(SLUGS.includes(slug), `unknown page ${slug}`);
    assert.ok(approvalOf(approvals, slug, bySlug[slug].hash), `${slug}: the text changed after it was approved (current code ${bySlug[slug].hash}) or the entry is malformed: ${JSON.stringify(entry)}`);
  }
});

test("the four pages pass every check: one heading, long enough, nothing forbidden, the app's day names", () => {
  for (const { slug, page } of source.pages) {
    assert.deepEqual(problems(page, { email: source.email, slug }), [], slug);
    const html = renderPage(page, { published: new Set(source.pages.map(item => item.page.path)) });
    assert.equal((html.match(/<h1>/g) ?? []).length, 1, slug);
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1, slug);
    assert.ok(wordCount(renderBody(page)) >= MIN_WORDS, slug);
    assert.equal((html.match(/<script/g) ?? []).length, 1, slug);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(data["@graph"].map(item => item["@type"]), ["Organization", "WebSite", "WebApplication", "WebPage", "BreadcrumbList"]);
    assert.doesNotMatch(html, /giảm đau|chữa|trị liệu|chuyên gia|youtube\.com|youtu\.be|ytimg|Medical|FAQPage|aggregateRating|ratingValue|\{email\}|\{approved\}|undefined/i, slug);
  }
});

test("on a public branch nothing is written without an approval, and only the approved page with it", () => {
  const nothing = plan({ ...source, approvals: {} }, { manifest: manifest() });
  assert.deepEqual(nothing.outputs, []);
  assert.equal(nothing.sitemap, "");

  const one = plan(approve("tro-giup"), { manifest: manifest() });
  assert.deepEqual(one.outputs.map(item => item.file), ["tro-giup.html"]);
  assert.match(one.sitemap, /<loc>https:\/\/motchutyoga\.magicpendigital\.com\/tro-giup<\/loc><lastmod>2027-01-02<\/lastmod>/);
  assert.doesNotMatch(one.outputs[0].html, /noindex|BẢN NHÁP/);
});

test("changed words or a changed link take the approval away", () => {
  const item = bySlug["gioi-thieu"];
  const changed = { ...item.page, h1: `${item.page.h1}!` };
  assert.notEqual(pageHash(changed), item.hash);
  const result = plan({ ...approve("gioi-thieu"), pages: [{ slug: "gioi-thieu", page: changed, hash: pageHash(changed) }] });
  assert.deepEqual(result.outputs, []);
  assert.notEqual(pageHash(fill(JSON.parse(read("content/public-pages/tro-giup.json")), "other@example.org")), bySlug["tro-giup"].hash);
  for (const entry of [{ sha256: item.hash }, { sha256: item.hash, date: "hôm nay" }, { sha256: item.hash, date: "2027-13-45" }, { sha256: item.hash, date: "2027-02-30" }, { date: "2027-01-02" }]) assert.equal(approvalOf({ x: entry }, "x", item.hash), null);
});

test("a preview shows every page as a marked draft with its code; the draft is in no sitemap and no index", () => {
  const result = plan({ ...source, approvals: {} }, { drafts: true, manifest: manifest() });
  assert.deepEqual(result.outputs.map(item => item.slug), SLUGS);
  assert.equal(result.sitemap, "");
  for (const { slug, html } of result.outputs) {
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, /BẢN NHÁP/);
    assert.ok(html.includes(bySlug[slug].hash), slug);
  }
});

test("drafts are written only on a Vercel preview of another branch", () => {
  const preview = { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "claude/some-branch" };
  assert.equal(draftsAllowed(preview), true);
  for (const env of [{}, { ...preview, VERCEL_GIT_COMMIT_REF: "main" }, { ...preview, VERCEL_GIT_COMMIT_REF: "production" }, { ...preview, VERCEL_ENV: "production" }, { ...preview, VERCEL_GIT_COMMIT_REF: "" }, { ...preview, VERCEL: "" }]) {
    assert.equal(draftsAllowed(env), false, JSON.stringify(env));
  }
});

test("a page links only to pages that are written, and every other link is a file or address that exists", () => {
  const two = plan(approve("gioi-thieu", "tro-giup"), { manifest: manifest() });
  const about = two.outputs.find(item => item.slug === "gioi-thieu").html;
  assert.match(about, /href="\/tro-giup"/);
  assert.doesNotMatch(about, /href="\/7-ngay-lam-quen"|href="\/an-toan-khi-tap"/);
  const all = plan(approve(...SLUGS), { manifest: manifest() });
  const known = new Set(["/", "/privacy.html", "/terms.html", "/delete-account.html", "/favicon.ico", "/favicon.svg", ...source.pages.map(item => item.page.path)]);
  for (const { html } of all.outputs) {
    for (const [, href] of html.matchAll(/href="(\/[^"]*)"/g)) assert.ok(known.has(href), href);
  }
});

test("the seven days show the app's minutes, and a day that differs shows no minutes at all", () => {
  const page = bySlug["7-ngay-lam-quen"].page;
  assert.deepEqual(appMinutes(manifest()), ["2", "1", "1,5", "1,5", "1", "1,5", "2"]);
  assert.deepEqual(minuteMismatches(page, appMinutes(manifest())), []);

  const approved = approve("7-ngay-lam-quen");
  const same = plan(approved, { manifest: manifest() }).outputs[0].html;
  assert.match(same, /khoảng 1,5 phút/);
  assert.match(same, /cộng lại khoảng 1 đến 2 phút/);

  const differs = plan(approved, { manifest: manifest({ 3: 120 }) });
  assert.match(differs.notes.join("\n"), /minutes of day 3 /);
  const html = differs.outputs[0].html;
  assert.doesNotMatch(html, /cộng lại khoảng|khoảng 1–2 phút/);
  assert.equal((html.match(/<td>2 bài<\/td>/g) ?? []).length, 1);
  assert.match(html, /khoảng 2 phút/);

  const offline = plan(approved, { manifest: null }).outputs[0].html;
  assert.equal((offline.match(/<td>2 bài<\/td>/g) ?? []).length, 7);
  assert.doesNotMatch(offline, /khoảng [\d,]+ phút|khoảng 1–2 phút/);
});

test("the 7-day page is not written while the programme is switched off", () => {
  const result = plan(approve(...SLUGS), { manifest: manifest(), programme: false });
  assert.deepEqual(result.outputs.map(item => item.slug), SLUGS.filter(slug => slug !== "7-ngay-lam-quen"));
  assert.doesNotMatch(result.sitemap, /7-ngay/);
});

test("forbidden words, video links, other email addresses and teacher names keep a page out", () => {
  const page = bySlug["tro-giup"].page;
  const with_ = text => ({ ...page, blocks: [...page.blocks, { p: text }] });
  const reasons = text => problems(with_(text), { email: source.email, names: ["Cô Lan Anh"], videoIds: ["abc123XYZ"] });
  assert.deepEqual(reasons("Bài tập giảm đau lưng"), ["blocked_word"]);
  assert.deepEqual(reasons("Xem tại https://youtu.be/abc"), ["youtube_link"]);
  assert.deepEqual(reasons("Gửi tới ai.do@example.org."), ["unknown_email"]);
  assert.deepEqual(reasons("Cùng cô LAN ANH"), ["teacher_name"]);
  assert.deepEqual(reasons("Video abc123XYZ"), ["youtube_id"]);
  assert.deepEqual(problems(page, { email: source.email, names: ["Tr", "Trợ", "Một chút yoga"] }), []);
  assert.deepEqual(problems(page, { email: source.email, slug: "gioi-thieu" }), ["wrong_path"]);
  assert.deepEqual(problems({ ...page, blocks: [{ p: "Ngắn." }] }, { email: source.email }), ["too_short"]);
  const bad = plan({ ...approve("tro-giup"), pages: [{ slug: "tro-giup", page: with_("chữa bệnh"), hash: bySlug["tro-giup"].hash }] });
  assert.deepEqual(bad.outputs, []);
  assert.match(bad.notes.join(), /blocked_word/);
});

test("page text cannot break out of the HTML or the JSON-LD", () => {
  const page = { ...bySlug["tro-giup"].page, title: `</title><script>x</script>"`, crumb: "</script><img src=x>", blocks: [{ p: "<img onerror=1>" }] };
  const html = renderPage(page, {});
  assert.doesNotMatch(html, /<img|<script>x/);
});

test("an unreadable catalogue never stops the build", async () => {
  assert.equal(await readManifest({}), null);
  const env = { VITE_SUPABASE_URL: "https://example.invalid" };
  assert.equal(await readManifest(env, async () => { throw new Error("offline"); }), null);
  assert.equal(await readManifest(env, async () => ({ ok: false })), null);
  assert.equal(await readManifest(env, async () => ({ ok: true, json: async () => ({ nope: 1 }) })), null);
  const good = { groups: [], lessons: [] };
  assert.deepEqual(await readManifest(env, async url => { assert.equal(url, "https://example.invalid/storage/v1/object/public/content-published/manifest.json"); return { ok: true, json: async () => good }; }), good);
});

test("the pages are built by the web build only, so the phone apps do not carry them", () => {
  assert.equal(JSON.parse(read("vercel.json")).buildCommand, "npm run build && node scripts/copy-web-page-fonts.mjs && node scripts/build-public-pages.mjs");
  assert.doesNotMatch(JSON.parse(read("package.json")).scripts.build, /public-pages/);
});

// The real build, on a throwaway copy of the files it reads: what lands in dist/client is what would be served.
function site({ approvals = {}, deleteAccount } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "mcy-pages-"));
  for (const path of ["content/public-pages", "public", "dist/client"]) mkdirSync(join(dir, path), { recursive: true });
  cpSync(new URL("content/public-pages/", root), join(dir, "content/public-pages"), { recursive: true });
  writeFileSync(join(dir, "content/public-pages/approvals.json"), typeof approvals === "string" ? approvals : JSON.stringify(approvals));
  writeFileSync(join(dir, "public/delete-account.html"), deleteAccount ?? read("public/delete-account.html"));
  writeFileSync(join(dir, "dist/client/sitemap.xml"), read("public/sitemap.xml"));
  return { dir, url: pathToFileURL(`${dir}/`), written: () => SLUGS.filter(slug => existsSync(join(dir, `dist/client/${slug}.html`))), sitemap: () => readFileSync(join(dir, "dist/client/sitemap.xml"), "utf8") };
}
const onMain = { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "main" };
const quietly = async run => { const log = console.log, lines = []; console.log = line => lines.push(line); try { await run(); } finally { console.log = log; } return lines.join("\n"); };

test("the build of `main` writes only approved pages into the site and its sitemap", async () => {
  const none = site();
  await quietly(() => main(none.url, onMain));
  assert.deepEqual(none.written(), []);
  assert.equal(none.sitemap(), read("public/sitemap.xml"));

  const one = site({ approvals: { "tro-giup": { sha256: bySlug["tro-giup"].hash, date: "2027-01-02" } } });
  await quietly(() => main(one.url, onMain));
  assert.deepEqual(one.written(), ["tro-giup"]);
  assert.match(one.sitemap(), /\/tro-giup<\/loc><lastmod>2027-01-02</);
  assert.equal((one.sitemap().match(/<loc>/g) ?? []).length, (read("public/sitemap.xml").match(/<loc>/g) ?? []).length + 1);

  const branch = site();
  const result = await build(branch.url, { ...onMain, VERCEL_GIT_COMMIT_REF: "claude/x" });
  assert.equal(result.outputs.length, SLUGS.length);
  assert.deepEqual(branch.written(), SLUGS);
  assert.equal(branch.sitemap(), read("public/sitemap.xml"));
});

test("another support address changes every code that shows it", () => {
  const other = readPages(site({ deleteAccount: '<a href="mailto:other@example.org">x</a>' }).url);
  assert.notEqual(other.pages.find(item => item.slug === "tro-giup").hash, bySlug["tro-giup"].hash);
});

test("a typing mistake in the approval file or a strange catalogue never fails the app's build", async () => {
  const typo = site({ approvals: '{ "tro-giup": { }, }' });
  assert.match(await quietly(() => main(typo.url, onMain)), /skipped/);
  assert.deepEqual(typo.written(), []);

  const approved = approve("7-ngay-lam-quen");
  for (const strange of [{ groups: [{}], lessons: [null] }, { groups: [], lessons: [], teachers: {} }, { groups: "x", lessons: 1 }]) {
    const result = plan(approved, { manifest: strange });
    assert.equal(result.outputs.length, 1);
    assert.equal((result.outputs[0].html.match(/<td>2 bài<\/td>/g) ?? []).length, 7);
  }
});

test("nothing reaches these addresses except the build: no file of that name in public/, no text added by styles", () => {
  for (const slug of SLUGS) assert.equal(existsSync(new URL(`public/${slug}.html`, root)), false, slug);
  for (const { page } of source.pages) assert.doesNotMatch(renderPage(page, {}).match(/<style>([\s\S]*?)<\/style>/)[1], /(^|[;{\s])content\s*:/);
});
