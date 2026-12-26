// Renders the iOS app icon and launch image from the masters in brand/assets.
// Run after a brand change: node scripts/generate-brand-ios-assets.mjs
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const assets = resolve(root, "ios/App/App/Assets.xcassets");
const master = await readFile(resolve(root, "brand/assets/app-icon-master.svg"), "utf8");
const mark = await readFile(resolve(root, "brand/assets/mark-forest.svg"), "utf8");

const markGroup = mark.match(/<g[^>]*>[\s\S]*?<\/g>/)?.[0];
if (!markGroup) throw new Error("Could not find the master mark artwork.");

// The launch image is square and shown with aspect fill, so an iPhone only sees its
// middle ~46%. A 330 px box stays about 100 pt wide on screen.
const splashSize = 2732;
const markSize = 330;
const markOffset = (splashSize - markSize) / 2;
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${splashSize} ${splashSize}"><rect width="100%" height="100%" fill="#FFFCF7"/><svg x="${markOffset}" y="${markOffset}" width="${markSize}" height="${markSize}" viewBox="0 0 100 100">${markGroup}</svg></svg>`;

const edgePath = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ headless: true, ...(existsSync(edgePath) ? { executablePath: edgePath } : {}) });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });

async function renderSvg(svg, path, size) {
  const sizedSvg = svg.replace("<svg ", `<svg width="${size}" height="${size}" `);
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(sizedSvg).toString("base64")}`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0"><img src="${dataUrl}" width="${size}" height="${size}" style="display:block" /></body></html>`);
  await page.locator("img").waitFor({ state: "visible" });
  // Opaque screenshot: App Store icons must not carry an alpha channel.
  await page.screenshot({ path, omitBackground: false, animations: "disabled" });
}

// iOS applies its own corner mask, so the icon stays a full square.
await renderSvg(master, resolve(assets, "AppIcon.appiconset/AppIcon-512@2x.png"), 1024);
const splashFiles = ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"];
for (const file of splashFiles) await renderSvg(splash, resolve(assets, "Splash.imageset", file), splashSize);

await browser.close();
console.log(`Generated ${1 + splashFiles.length} iOS brand assets from brand/assets masters.`);
