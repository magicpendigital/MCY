// Vietnamese headings on the public pages (plans/active/2027-01-02-phong-tieu-de-trang-cong-khai.md). A page that names
// Source Serif 4 must also load it, or Windows draws the heading in a fallback that splits the tone marks ("quyề" as "quyê`").
// Georgia was that fallback: it lacks many Vietnamese letters, so no page may fall back to it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { STYLE } from "../api/_lib/readingWebPage.js";

const url = path => new URL(`../${path}`, import.meta.url);
const read = path => readFileSync(url(path), "utf8");
const faces = css => css.match(/@font-face\{[^}]*\}/g) ?? [];
const pages = readdirSync(url("public/")).filter(name => name.endsWith(".html"));
const serifPages = pages.filter(name => read(`public/${name}`).includes('"Source Serif 4"'));

test("the static pages with serif headings are the ones expected", () => {
  assert.deepEqual(serifPages.sort(), ["404.html", "delete-account.html", "privacy.html", "terms.html"]);
});

test("each of them loads the Vietnamese and Latin faces of every weight its headings ask for", () => {
  const shared = new Set(faces(STYLE));
  for (const name of serifPages) {
    const html = read(`public/${name}`);
    const own = faces(html);
    for (const face of own) assert.ok(shared.has(face), `${name}: a face differs from the reading pages: ${face}`);
    const weights = new Set([...html.matchAll(/font:(\d{3}) [^;{}]*"Source Serif 4"/g)].map(match => match[1]));
    assert.ok(weights.size, `${name}: no serif heading weight found`);
    for (const weight of weights) for (const subset of ["vietnamese", "latin"]) {
      const file = `source-serif-4-${subset}-${weight}-normal.woff2`;
      assert.ok(own.some(face => face.includes(`url(/fonts/${file})`)), `${name}: ${file} is not loaded`);
    }
  }
});

test("every face the pages ask for is copied to /fonts/ by the web build", () => {
  const copy = read("scripts/copy-web-page-fonts.mjs");
  assert.match(copy, /\["latin", "vietnamese"\]/);
  assert.match(copy, /\[400, 600\]/);
  for (const face of faces(STYLE)) {
    const file = face.match(/url\(\/fonts\/([^)]+)\)/)[1];
    assert.match(file, /^source-serif-4-(latin|vietnamese)-(400|600)-normal\.woff2$/);
    assert.ok(existsSync(url(`node_modules/@fontsource/source-serif-4/files/${file}`)), file);
  }
});

test("no public page falls back to Georgia when the font cannot load", () => {
  for (const [name, css] of [...pages.map(page => [page, read(`public/${page}`)]), ["reading and introduction pages", STYLE]]) {
    assert.doesNotMatch(css, /Georgia/, name);
  }
});
