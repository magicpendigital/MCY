// X2 (plan 2026-11-29-x2-invite-links): renders public/share/og-<slug>.png (1200x630), the link-preview image of
// each /tap/<slug> page, from the Owner-approved mock (29/11). Uses the bundled fonts from @fontsource (embedded as
// data URLs, no network). The image says "Vài phút" rather than a minute count, so it never goes stale when the
// catalog changes. Run: node scripts/make-invite-previews.mjs (Windows: MCY_PLAYWRIGHT_CHANNEL=msedge).
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const TOPICS = [
  { slug: "co-vai", label: "Cổ và vai" },
  { slug: "lung", label: "Lưng" },
  { slug: "hong-chan", label: "Hông và chân" },
  { slug: "toan-than", label: "Toàn thân" },
];

function fontCss(pkg, weight) {
  const dir = new URL(`../node_modules/@fontsource/${pkg}/`, import.meta.url);
  const css = readFileSync(new URL(`${weight}.css`, dir), "utf8");
  return css.replace(/url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\)(, url\([^)]+\) format\('woff'\))?/g, (_, file) => {
    const data = readFileSync(new URL(`files/${file}`, dir)).toString("base64");
    return `url(data:font/woff2;base64,${data}) format('woff2')`;
  });
}

const FONTS = [fontCss("source-serif-4", 400), fontCss("source-serif-4", 600), fontCss("roboto", 400), fontCss("roboto", 500)].join("\n");

function html({ label }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${FONTS}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
.card{width:1200px;height:630px;display:flex;background:#fffcf7;color:#27382e}
.left{flex:1;padding:72px 80px;display:flex;flex-direction:column;box-sizing:border-box}
.brand{display:flex;align-items:center;gap:18px;font-family:'Source Serif 4',serif;font-size:36px;color:#2f4a3a}
.topic{margin-top:auto;font-family:'Source Serif 4',serif;font-weight:400;font-size:104px;line-height:1.05;letter-spacing:-1px}
.sub{margin-top:24px;font-family:Roboto,sans-serif;font-size:36px;color:#59655d}
.cta{margin-top:18px;font-family:Roboto,sans-serif;font-weight:500;font-size:34px;color:#8e4b35}
.right{width:420px;background:#2f4a3a;display:flex;align-items:center;justify-content:center}
</style></head><body><div class="card">
<div class="left">
<div class="brand"><svg width="64" height="64" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28 A14 14 0 1 1 32 28" fill="none" stroke="#2f4a3a" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="30" r="3.4" fill="#b5603f"/></svg>Một chút yoga</div>
<div class="topic">${label}</div>
<div class="sub">Vài phút tập nhẹ · mở là tập</div>
<div class="cta">Không cần cài app</div>
</div>
<div class="right"><svg width="300" height="300" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 28 A14 14 0 1 1 32 28" fill="none" stroke="#f4efe6" stroke-width="2.2" stroke-linecap="round"/><circle cx="20" cy="30" r="2.6" fill="#e0a58f"/></svg></div>
</div></body></html>`;
}

const outDir = new URL("../public/share/", import.meta.url);
mkdirSync(outDir, { recursive: true });
const channel = process.env.MCY_PLAYWRIGHT_CHANNEL || undefined;
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const topic of TOPICS) {
    await page.setContent(html(topic), { waitUntil: "load" });
    await page.evaluate(async () => { await document.fonts.ready; });
    const ok = await page.evaluate(() => document.fonts.check("104px 'Source Serif 4'", "Cổ") && document.fonts.check("36px Roboto", "Vài"));
    if (!ok) throw new Error("bundled fonts did not load");
    await page.screenshot({ path: fileURLToPath(new URL(`og-${topic.slug}.png`, outDir)), type: "png" });
  }
} finally {
  await browser.close();
}
console.log(`wrote ${TOPICS.length} preview images`);
