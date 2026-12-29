// Reading lessons on the public web (plan plans/active/2026-12-25-bai-doc-web.md): the public list (Edge reading-web), the Vercel
// function and the pages it renders. Offline with fictional data; the database side is tests/reading-web-rehearsal.cjs (PGlite).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createReadingWebHandler } from "../supabase/functions/_shared/readingWeb.ts";
import { createReadingPages } from "../api/bai-doc.js";
import { lessonPage, viDate } from "../api/_lib/readingWebPage.js";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const A = "a".repeat(64), B = "b".repeat(64), IMG = "c".repeat(64);
const manifest = { v: 1, generatedAt: "2026-12-25T00:00:00.000Z", units: [
  { id: "reading-one", version: A, title: "Bài một", steps: 2, images: "complete", imageHashes: [IMG], path: `units/reading-one/${A}.json` },
  { id: "reading-two", version: B, title: "Bài hai", steps: 1, images: "none", imageHashes: [], path: `units/reading-two/${B}.json` },
] };
const allowedRow = { candidate_id: "reading-one", content_version: A, author_name: "Giảng viên Mẫu", reviewed_at: "2026-12-24T20:30:00+00:00" };
const unit = {
  v: 1, id: "reading-one", version: A, title: "Bài <một> & \"hai\"", locale: "vi-VN", intro: "Lời mở đầu mẫu.", audience: "Người mới.",
  prerequisites: [], preparation: ["Một chiếc ghế vững"], learningObjectives: ["Nhận ra nhịp thở"], stopGuidance: ["Đau thì dừng lại."],
  steps: [
    { id: "s1", order: 1, title: "Ngồi </script><script>alert(1)</script>", body: "Đặt chân chạm sàn.", alternative: "Kê gối.", stopCue: "Choáng thì mở mắt.",
      images: [{ sha256: IMG, width: 900, height: 600, alt: "Người ngồi trên ghế, hình minh hoạ" }] },
    { id: "s2", order: 2, title: "Thở", body: "Thở bình thường.", images: [{ sha256: IMG, width: 900, height: 600, alt: "Người ngồi trên ghế, hình minh hoạ" }] },
  ],
};

function edge({ rows = [allowedRow], file = { data: { text: async () => JSON.stringify(manifest) }, error: null }, rpcError = null } = {}) {
  const calls = [];
  const server = { rpc: async name => { calls.push(name); return { data: rows, error: rpcError }; },
    storage: { from: bucket => ({ download: async path => { calls.push(`${bucket}/${path}`); return file; } }) } };
  return { calls, server: () => server };
}
const get = (handler, url = "https://x.test/functions/v1/reading-web", method = "GET") => handler(new Request(url, { method }));

test("the public list is the published lessons the database allows, at that exact version", async () => {
  const e = edge(), response = await get(createReadingWebHandler(e));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { v: 1, units: [{ id: "reading-one", version: A, title: "Bài một", author: "Giảng viên Mẫu",
    updatedAt: allowedRow.reviewed_at, steps: 2, images: "complete", image: IMG, path: `units/reading-one/${A}.json` }] });
  assert.deepEqual(e.calls, ["mcy_reading_web_allowed", "reading-published/manifest.json"]);
  for (const rows of [[], [{ ...allowedRow, content_version: B }], [{ ...allowedRow, author_name: "  " }]]) {
    assert.deepEqual((await (await get(createReadingWebHandler(edge({ rows })))).json()).units, []);
  }
});

test("the public list: GET only, a short memory, no details when something fails", async () => {
  let at = 0;
  const e = edge(), handler = createReadingWebHandler({ ...e, now: () => at });
  await get(handler); at = 29_000; await get(handler);
  assert.equal(e.calls.filter(c => c === "mcy_reading_web_allowed").length, 1);
  at = 30_000; await get(handler);
  assert.equal(e.calls.filter(c => c === "mcy_reading_web_allowed").length, 2);
  assert.equal((await get(handler, undefined, "POST")).status, 405);
  at = 60_000;
  const together = await Promise.all([get(handler), get(handler), get(handler)]);
  assert.deepEqual(together.map(r => r.status), [200, 200, 200]);
  assert.equal(e.calls.filter(c => c === "mcy_reading_web_allowed").length, 3, "requests that arrive together share one read");
  const missing = await get(createReadingWebHandler(edge({ file: { data: null, error: { statusCode: "404", message: "Object not found" } } })));
  assert.deepEqual((await missing.json()).units, []);
  for (const broken of [edge({ rpcError: { message: "secret detail" } }), edge({ file: { data: null, error: { statusCode: "500", message: "boom" } } })]) {
    const response = await get(createReadingWebHandler(broken));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "reading_web_unavailable" });
  }
});

const BASE = "https://project.supabase.test";
const listed = { id: "reading-one", version: A, title: "Bài một", author: "Giảng viên <Mẫu>", updatedAt: allowedRow.reviewed_at, steps: 2, images: "complete", image: IMG, path: `units/reading-one/${A}.json` };
function pages({ list = [listed], listStatus = 200, unitStatus = 200, env = { VITE_SUPABASE_URL: `${BASE}/` } } = {}) {
  const calls = [];
  const handler = createReadingPages({ env: () => env, fetcher: async url => {
    calls.push(url);
    if (url.endsWith("/functions/v1/reading-web")) return Response.json({ v: 1, units: list }, { status: listStatus });
    return Response.json(unit, { status: unitStatus });
  } });
  const open = async (path, method = "GET") => { const response = await handler(new Request(`https://site.test${path}`, { method })); return { response, text: await response.text() }; };
  return { calls, open };
}

test("a lesson page carries the whole lesson, the author, the safety line and the AI label, with everything escaped", async () => {
  const site = pages(), { response, text } = await site.open("/bai-doc/reading-one");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "public, max-age=0, s-maxage=270");
  assert.deepEqual(site.calls, [`${BASE}/functions/v1/reading-web`, `${BASE}/storage/v1/object/public/reading-published/units/reading-one/${A}.json`]);
  assert.match(text, /<html lang="vi">/);
  assert.equal(text.match(/<h1[\s>]/g).length, 1);
  assert.match(text, /<h1>Bài &lt;một&gt; &amp; &quot;hai&quot;<\/h1>/);
  assert.match(text, /Người soạn: <b>Giảng viên &lt;Mẫu&gt;<\/b> · cập nhật 25\/12\/2026 · 2 bước/);
  for (const line of ["Dừng khi cần", "Đau thì dừng lại.", "Bài đọc để tham khảo khi tự tập, không phải tư vấn y khoa.", "Dành cho ai", "Một chiếc ghế vững",
    "Lựa chọn nhẹ hơn", "Riêng bước này, dừng khi", "Mở ứng dụng Một chút yoga", "Tập cùng video trong ứng dụng, không cần tài khoản.", "Các bài đọc khác"]) assert.ok(text.includes(line), line);
  assert.ok(text.indexOf("Dừng khi cần") < text.indexOf("<figure>"), "stop guidance comes before images and steps");
  assert.match(text, /<span class="badge">CÓ HÌNH<\/span>/);
  assert.match(text, /<a class="app top" href="\/">Mở ứng dụng<\/a>/);
  assert.match(lessonPage({ ...listed, images: "partial" }, unit, sha => sha), /<span class="badge">MỘT PHẦN CÓ HÌNH<\/span>/);
  assert.equal(text.match(/HÌNH AI/g).length, text.match(/<figure>/g).length);
  assert.ok(text.includes(`${BASE}/storage/v1/object/public/reading-published/${IMG}.webp`));
  assert.ok(text.includes(`<link rel="canonical" href="https://motchutyoga.magicpendigital.com/bai-doc/reading-one">`));
  // The only scripts are the two data blocks, and lesson text cannot close them or open another.
  assert.deepEqual([...text.matchAll(/<script([^>]*)>/g)].map(m => m[1].trim()), ['type="application/ld+json"', 'type="application/ld+json"']);
  assert.ok(!text.includes("<script>alert(1)</script>"));
  const data = JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data["@type"], "Article");
  assert.match(data.image[0].digitalSourceType, /trainedAlgorithmicMedia$/);
  assert.doesNotMatch(text, /youtube|onerror=|onload=|:has\(|@container|dvh/i);
});

test("rewritten addresses, the list and the sitemap", async () => {
  const site = pages();
  assert.equal((await site.open("/api/bai-doc?id=reading-one")).response.status, 200);
  const index = await site.open("/bai-doc");
  assert.equal(index.response.status, 200);
  assert.match(index.text, /href="\/bai-doc\/reading-one"/);
  assert.match(index.text, /Giảng viên &lt;Mẫu&gt; · 2 bước/);
  for (const path of ["/sitemap-bai-doc.xml", "/api/bai-doc?view=sitemap"]) {
    const map = await site.open(path);
    assert.match(map.response.headers.get("content-type"), /application\/xml/);
    assert.deepEqual([...map.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].replace("https://motchutyoga.magicpendigital.com", "")), ["/", "/bai-doc", "/bai-doc/reading-one"]);
  }
});

test("switched off, never there, or not deployed: 404 and not indexed; upstream trouble: 503, not cached", async () => {
  const site = pages();
  const gone = await site.open("/bai-doc/reading-two");
  assert.equal(gone.response.status, 404);
  assert.match(gone.text, /<meta name="robots" content="noindex">/);
  assert.match(gone.text, /Bài này tạm thời không còn hiển thị\./);
  assert.equal((await site.open("/bai-doc/..%2F..%2Fsecret")).response.status, 404);
  for (const none of [pages({ list: [] }), pages({ listStatus: 404 })]) {
    assert.equal((await none.open("/bai-doc")).response.status, 404);
    assert.equal((await none.open("/bai-doc/reading-one")).response.status, 404);
    const map = await none.open("/sitemap-bai-doc.xml");
    assert.equal(map.response.status, 200);
    assert.equal(map.text.match(/<loc>/g).length, 1);
  }
  for (const broken of [pages({ listStatus: 500 }), pages({ unitStatus: 500 }), pages({ env: {} })]) {
    const down = await broken.open("/bai-doc/reading-one");
    assert.equal(down.response.status, 503);
    assert.equal(down.response.headers.get("cache-control"), "no-store");
  }
  assert.equal((await site.open("/bai-doc", "POST")).response.status, 405);
});

test("a text-only lesson says so; dates are Vietnam time", () => {
  const textOnly = lessonPage(listed, { ...unit, steps: unit.steps.map(step => ({ ...step, images: [] })) }, sha => sha);
  assert.match(textOnly, /CHỈ CHỮ/);
  assert.doesNotMatch(textOnly, /<figure>|HÌNH AI/);
  assert.equal(viDate("2026-12-31T17:00:00Z"), "01/01/2027");
  assert.equal(viDate("không phải ngày"), "");
});

test("configuration: the function is public on purpose, robots names the sitemap, the fonts are copied on the web build only", () => {
  assert.match(read("supabase/config.toml"), /^\[functions\.reading-web\]\s*\nverify_jwt = false$/m);
  assert.match(read("public/robots.txt"), /^Sitemap: https:\/\/motchutyoga\.magicpendigital\.com\/sitemap-bai-doc\.xml$/m);
  assert.equal(JSON.parse(read("vercel.json")).buildCommand, "npm run build && node scripts/copy-web-page-fonts.mjs && node scripts/build-public-pages.mjs");
  assert.doesNotMatch(JSON.parse(read("package.json")).scripts.build, /copy-web-page-fonts/);
  // The function reads only public data: no service key, no session, no cookie.
  assert.doesNotMatch(read("api/bai-doc.js") + read("api/_lib/readingWebPage.js"), /SERVICE_ROLE|service_role|authorization|cookie:|localStorage/i);
});
