// S1 (board D1-9, Owner 24/12): draws the pictures the web page points at, from the approved board and the brand masters.
//   public/share/og-home.png     1200x630 link preview of the home page
//   public/apple-touch-icon.png  180x180 home-screen icon, square: the phone rounds the corners
//   public/icon-192.png, icon-512.png  the same icon at the sizes public/site.webmanifest names (add to home screen)
//   public/favicon.ico           32x32 tab icon for browsers without SVG icons (iOS 15 Safari), drawn from public/favicon.svg
// Uses the bundled fonts, no network. Run: npm run assets:web (Windows: MCY_PLAYWRIGHT_CHANNEL=msedge), then look at the result.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { fontCss } from "./bundled-fonts.mjs";

const at = file => fileURLToPath(new URL(`../${file}`, import.meta.url));
const svg = (file, size) => readFileSync(at(file), "utf8").replace("<svg ", `<svg width="${size}" height="${size}" `);
const FONTS = [fontCss("source-serif-4", "400"), fontCss("source-serif-4", "400-italic"), fontCss("roboto", "500")].join("\n");

// Every word sits inside the middle 630x630 square, so an app that crops the picture to a square still shows all of it.
const preview = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${FONTS}
body{margin:0}
.og{position:relative;overflow:hidden;width:1200px;height:630px;background:#fffcf7;color:#283d31}
.blob{position:absolute;border-radius:50%}
.b1{width:520px;height:520px;left:-300px;bottom:-290px;background:#e8eee4}
.b2{width:420px;height:420px;right:-230px;top:-240px;background:#f5e8dd}
.mid{position:absolute;left:285px;top:0;width:630px;height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.name{margin-top:8px;font:400 80px/1.2 "Source Serif 4";white-space:nowrap}
.slogan{margin-top:2px;font:italic 400 34px/1.35 "Source Serif 4";color:#425d48}
.rule{width:64px;height:3px;margin:26px 0 22px;border-radius:2px;background:#8e4b35}
.line{font:500 33px/1.45 Roboto}
</style></head><body><div class="og"><span class="blob b1"></span><span class="blob b2"></span><div class="mid">
${svg("brand/assets/mark-forest.svg", 150)}
<span class="name">Một chút yoga</span><span class="slogan">Vạn chút an yên</span><span class="rule"></span>
<span class="line">Vài phút yoga nhẹ, miễn phí,<br>không cần tài khoản.</span>
</div></div></body></html>`;
const icon = (file, size) => `<!doctype html><style>body{margin:0}svg{display:block}</style>${svg(file, size)}`;

/** One PNG inside an .ico container: a 6-byte header, one 16-byte directory entry, then the picture. */
function ico(png, size) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head[6] = head[7] = size;
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

const channel = process.env.MCY_PLAYWRIGHT_CHANNEL || undefined;
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const draw = async (html, width, height, omitBackground = false) => {
    await page.setViewportSize({ width, height });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot({ type: "png", omitBackground });
  };
  const home = await draw(preview, 1200, 630);
  const missing = await page.evaluate(() => [["400 80px 'Source Serif 4'", "ộ"], ["italic 400 34px 'Source Serif 4'", "ạ"], ["500 33px Roboto", "ễ"]]
    .filter(([font, letter]) => ![...document.fonts].some(face => face.status === "loaded") || !document.fonts.check(font, letter)).map(([font]) => font));
  if (missing.length) throw new Error(`bundled fonts did not load: ${missing.join(", ")}`);
  if (home.length >= 100_000) throw new Error(`og-home.png is ${home.length} bytes; the limit is 100 KB`);
  writeFileSync(at("public/share/og-home.png"), home);
  writeFileSync(at("public/apple-touch-icon.png"), await draw(icon("brand/assets/app-icon-master.svg", 180), 180, 180));
  for (const size of [192, 512]) writeFileSync(at(`public/icon-${size}.png`), await draw(icon("brand/assets/app-icon-master.svg", size), size, size));
  writeFileSync(at("public/favicon.ico"), ico(await draw(icon("public/favicon.svg", 32), 32, 32, true), 32));
  console.log(`wrote og-home.png (${home.length} bytes), apple-touch-icon.png, icon-192.png, icon-512.png and favicon.ico`);
} finally {
  await browser.close();
}
