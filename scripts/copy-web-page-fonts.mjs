// Vercel build only (vercel.json): puts the four Source Serif 4 files the server-rendered reading pages ask for at stable addresses
// under /fonts/. Not part of `npm run build`, so the Android and iOS apps do not carry a second copy.
import { copyFileSync, mkdirSync } from "node:fs";

const from = new URL("../node_modules/@fontsource/source-serif-4/files/", import.meta.url);
const to = new URL("../dist/client/fonts/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const subset of ["latin", "vietnamese"]) for (const weight of [400, 600]) {
  const file = `source-serif-4-${subset}-${weight}-normal.woff2`;
  copyFileSync(new URL(file, from), new URL(file, to));
}
