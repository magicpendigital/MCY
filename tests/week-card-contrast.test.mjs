import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// K0 HV-13 / bug re-check 3/12: the "Tuần này" card keeps readable text on both of its surfaces. Colours are read from the
// real CSS (design-system tokens + chut.css), never typed here, and checked against WCAG 2.x AA (4.5:1 for text).
const tokens = readFileSync(new URL("../design-system/tokens.css", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/screens/chut/styles/chut.css", import.meta.url), "utf8");

const rule = selector => {
  const match = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `rule ${selector} exists`);
  return match[1];
};
const declaration = (body, property) => {
  const match = body.match(new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`));
  return match ? match[1].trim() : null;
};
const token = name => {
  const match = tokens.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  assert.ok(match, `token ${name} exists`);
  return resolve(match[1].trim());
};
function resolve(value) {
  const variable = value.match(/^var\((--[\w-]+)\)$/);
  return variable ? token(variable[1]) : value;
}
const hex = value => {
  const color = resolve(value);
  assert.match(color, /^#[0-9a-f]{6}$/i, `${value} resolves to a hex colour`);
  return [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
};
const luminance = rgb => {
  const [r, g, b] = rgb.map(channel => { const value = channel / 255; return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (foreground, background) => {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};
const over = (foreground, background, alpha) => foreground.map((channel, index) => Math.round(channel * alpha + background[index] * (1 - alpha)));

test("the dark week card (end screen) shows ivory text on forest green at AA contrast", () => {
  const card = rule(".mcy-week");
  const background = hex(declaration(card, "background"));
  const foreground = hex(declaration(card, "color"));
  assert.ok(luminance(foreground) > luminance(background), "light text on a dark card");
  assert.ok(ratio(foreground, background) >= 4.5, `line ${ratio(foreground, background).toFixed(2)}`);
  // The paragraph rule must inherit the card colour (the global dark p colour once made the line dark on dark).
  assert.equal(declaration(rule(".mcy-week p"), "color"), "inherit");
  // "Hay tập" at its opacity is still text.
  const opacity = Number(declaration(rule(".mcy-week-top"), "opacity"));
  assert.ok(opacity > 0 && opacity <= 1);
  assert.ok(ratio(over(foreground, background, opacity), background) >= 4.5, "Hay tập line");
  // The empty-day ring is a non-text mark: 3:1 against the card.
  const ring = declaration(rule(".mcy-week-dots i"), "border").match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  assert.ok(ring, "ring colour");
  assert.ok(ratio(over([Number(ring[1]), Number(ring[2]), Number(ring[3])], background, Number(ring[4])), background) >= 3, "ring");
});

test("the light week card (Journey, Hôm nay, after 'Khó chịu hơn') shows ink text on pale sage at AA contrast", () => {
  const card = rule(".mcy-week-light");
  const background = hex(declaration(card, "background"));
  const foreground = hex(declaration(card, "color"));
  assert.ok(luminance(background) > luminance(foreground), "dark text on a light card");
  assert.ok(ratio(foreground, background) >= 4.5, `line ${ratio(foreground, background).toFixed(2)}`);
});
