// @font-face rules of a bundled @fontsource weight with the woff2 files embedded as data URLs, so a picture script can draw
// Vietnamese text in the brand fonts without a network or fonts installed on the machine.
import { readFileSync } from "node:fs";

/** `face` is the stylesheet name inside the package without .css, for example "400" or "400-italic". */
export function fontCss(pkg, face) {
  const dir = new URL(`../node_modules/@fontsource/${pkg}/`, import.meta.url);
  const css = readFileSync(new URL(`${face}.css`, dir), "utf8");
  return css.replace(/url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\)(, url\([^)]+\) format\('woff'\))?/g, (_, file) => {
    const data = readFileSync(new URL(`files/${file}`, dir)).toString("base64");
    return `url(data:font/woff2;base64,${data}) format('woff2')`;
  });
}
