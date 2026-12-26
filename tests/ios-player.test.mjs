// Videos in the installed iOS app go through public/player.html (YouTube refuses capacitor://localhost: error 153).
// The page is public on MCY's domain, so what it accepts and who it talks to is locked here.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { IOS_PLAYER_PAGE, PLAYER_PAGE_ANSWER, PLAYER_PAGE_ASK, whenPlayerFrameLoads, youtubeEmbedSrc } from "../src/courses/youtubeEmbed.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const app = "capacitor://localhost";
const youtube = "https://www.youtube-nocookie.com";

test("only the iOS app goes through the player page; web and Android embed YouTube as before", () => {
  for (const platform of ["web", "android"]) assert.equal(youtubeEmbedSrc("abcdefghijk", "autoplay=1", platform), `${youtube}/embed/abcdefghijk?autoplay=1`);
  assert.equal(youtubeEmbedSrc("abcdefghijk", "autoplay=1"), `${youtube}/embed/abcdefghijk?autoplay=1`);
  const ios = new URL(youtubeEmbedSrc("abcdefghijk", "autoplay=1", "ios"));
  assert.equal(`${ios.origin}${ios.pathname}`, IOS_PLAYER_PAGE);
  assert.equal(ios.origin, "https://motchutyoga.magicpendigital.com", "the IFrame API only accepts an https frame address");
  assert.equal(ios.hash, "#v=abcdefghijk", "the video id stays in the fragment, out of server logs");
  assert.equal(ios.search, "?enablejsapi=1", "without it the IFrame API rewrites the frame address");
});

test("no learner screen builds a YouTube embed address of its own", () => {
  const offenders = readdirSync(new URL("../src", import.meta.url), { recursive: true })
    .map(file => String(file).replaceAll("\\", "/"))
    .filter(file => /\.tsx?$/.test(file) && !file.startsWith("staff/") && file !== "courses/youtubeEmbed.ts")
    .filter(file => read(`src/${file}`).includes("/embed/"));
  assert.deepEqual(offenders, []);
});

/** Runs player.js against a small fake window and returns what it did. */
function page({ hash, framed = true }) {
  const listeners = {}, toApp = [], toYoutube = [], frames = [];
  let reloads = 0;
  const window = {
    location: { hash, origin: "https://motchutyoga.magicpendigital.com", reload: () => { reloads += 1; } },
    addEventListener: (type, handler) => { listeners[type] = handler; },
  };
  window.parent = framed ? { postMessage: (data, origin) => toApp.push([data, origin]) } : window;
  const contentWindow = { postMessage: (data, origin) => toYoutube.push([data, origin]) };
  const document = { createElement: () => ({ contentWindow }), body: { appendChild: frame => frames.push(frame) } };
  vm.runInNewContext(read("public/player.js"), { window, document, encodeURIComponent });
  return { frames, toApp, toYoutube, parent: window.parent, youtubeWindow: contentWindow, send: event => listeners.message?.(event), rehash: () => listeners.hashchange?.(), reloads: () => reloads };
}

test("the player page embeds one video id on youtube-nocookie, and only when the app frames it", () => {
  const framed = page({ hash: "#v=abcdefghijk" });
  assert.equal(framed.frames.length, 1);
  assert.ok(framed.frames[0].src.startsWith(`${youtube}/embed/abcdefghijk?`));
  assert.match(framed.frames[0].src, /enablejsapi=1&origin=https%3A%2F%2Fmotchutyoga\.magicpendigital\.com$/);
  assert.equal(page({ hash: "#v=abcdefghijk", framed: false }).frames.length, 0, "opened on its own it shows nothing");
  for (const hash of ["", "#v=short", "#v=abcdefghijk/../x", "#v=abcdefghijk&list=PL1", "#https://example.com"]) assert.equal(page({ hash }).frames.length, 0, hash);
  framed.rehash();
  assert.equal(framed.reloads(), 1);
});

test("the player page relays messages only between the app and the YouTube frame", () => {
  const { send, toApp, toYoutube, parent, youtubeWindow } = page({ hash: "#v=abcdefghijk" });
  send({ source: youtubeWindow, origin: youtube, data: "from-youtube" });
  send({ source: parent, origin: app, data: "from-app" });
  send({ source: parent, origin: "https://example.com", data: "stranger-parent" });
  send({ source: {}, origin: youtube, data: "stranger-window" });
  send({ source: youtubeWindow, origin: "https://example.com", data: "frame-navigated-away" });
  assert.deepEqual(toApp, [["from-youtube", app]]);
  assert.deepEqual(toYoutube, [["from-app", youtube]]);
});

test("the app treats the player page as loaded only when the page answers, so a 404 ends in the fallback", () => {
  const origin = new URL(IOS_PLAYER_PAGE).origin;
  const asked = [], listeners = new Set();
  let loads = 0;
  const contentWindow = { postMessage: (data, target) => asked.push([data, target]) };
  globalThis.window = { addEventListener: (_, handler) => listeners.add(handler), removeEventListener: (_, handler) => listeners.delete(handler), setTimeout: () => 0 };
  try {
    whenPlayerFrameLoads({ src: `${youtube}/embed/abcdefghijk?autoplay=1`, contentWindow }, () => { loads += 1; });
    assert.deepEqual([loads, asked.length, listeners.size], [1, 0, 0], "a YouTube frame is loaded at its load event, as before");
    whenPlayerFrameLoads({ src: youtubeEmbedSrc("abcdefghijk", "", "ios"), contentWindow }, () => { loads += 1; });
    assert.deepEqual(asked, [[PLAYER_PAGE_ASK, origin]]);
    assert.equal(loads, 1, "the load event alone is not enough");
    const [listen] = listeners;
    listen({ source: contentWindow, origin: "https://example.com", data: PLAYER_PAGE_ANSWER });
    listen({ source: {}, origin, data: PLAYER_PAGE_ANSWER });
    assert.equal(loads, 1);
    listen({ source: contentWindow, origin, data: PLAYER_PAGE_ANSWER });
    assert.deepEqual([loads, listeners.size], [2, 0]);
  } finally {
    delete globalThis.window;
  }
});

test("the player page answers the app's question itself and does not pass it to YouTube", () => {
  const { send, toApp, toYoutube, parent } = page({ hash: "#v=abcdefghijk" });
  send({ source: parent, origin: app, data: PLAYER_PAGE_ASK });
  assert.deepEqual(toApp, [[PLAYER_PAGE_ANSWER, app]]);
  assert.deepEqual(toYoutube, []);
});

test("the web server lets only the app frame the player page, and the page only YouTube", () => {
  const rule = JSON.parse(read("vercel.json")).headers.find(entry => entry.source === "/player.html");
  const csp = rule.headers.find(header => header.key === "Content-Security-Policy").value;
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com;/);
  assert.match(csp, /frame-ancestors capacitor:\/\/localhost;/);
  assert.doesNotMatch(read("public/player.html"), /<script(?![^>]*src="\/player\.js")/, "an inline script would be blocked");
});
