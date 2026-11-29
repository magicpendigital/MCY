import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  INVITE_PUBLIC_ORIGIN, inviteMessage, inviteOrigin, inviteSlug, inviteUrl, newInviteCode, readInviteParams,
  regionFromSlug, withoutInviteParams,
} from "../src/share/inviteLink.ts";

const SLUGS = { "co-vai": "neck-shoulders", lung: "back", "hong-chan": "hips-legs", "toan-than": "whole-body" };

test("the four approved slugs map both ways and nothing else does", () => {
  for (const [slug, region] of Object.entries(SLUGS)) {
    assert.equal(regionFromSlug(slug), region);
    assert.equal(inviteSlug(region), slug);
  }
  for (const odd of ["abc", "", null, undefined, "Co-Vai", "co-vai/", "../co-vai"]) assert.equal(regionFromSlug(odd), null);
  assert.equal(inviteSlug("elsewhere"), null);
});

test("codes are 8 characters of [a-z0-9]", () => {
  for (let round = 0; round < 50; round++) assert.match(newInviteCode(), /^[a-z0-9]{8}$/);
  assert.equal(newInviteCode(bytes => bytes.fill(0)), "aaaaaaaa");
  assert.equal(newInviteCode(bytes => bytes.fill(35)), "99999999");
});

test("links carry only the topic, the entry kind and the code", () => {
  assert.equal(inviteUrl("https://x.example/", "neck-shoulders", "s4", "ab12cd34"), "https://x.example/tap/co-vai?k=s4&m=ab12cd34");
  assert.equal(inviteUrl("https://x.example", "whole-body", "s1", "bad"), "https://x.example/tap/toan-than");
  assert.equal(inviteUrl("https://x.example", null, "s1", "ab12cd34"), null);
});

test("the Android app and local hosts link to the public site", () => {
  assert.equal(inviteOrigin("https://localhost", true), INVITE_PUBLIC_ORIGIN);
  assert.equal(inviteOrigin("http://127.0.0.1:5173", false), INVITE_PUBLIC_ORIGIN);
  assert.equal(inviteOrigin("https://localhost:5173", false), INVITE_PUBLIC_ORIGIN);
  assert.equal(inviteOrigin("capacitor://localhost", false), INVITE_PUBLIC_ORIGIN);
  assert.equal(inviteOrigin("https://preview.example.app", false), "https://preview.example.app");
  assert.equal(INVITE_PUBLIC_ORIGIN, "https://motchutyoga.magicpendigital.com");
});

test("invite message uses the approved copy", () => {
  assert.equal(inviteMessage("6", "Cổ và vai"), "Tập cùng mình 6 phút cổ và vai không? Không cần cài app.");
  assert.equal(inviteMessage("2,5", "Hông và chân"), "Tập cùng mình 2,5 phút hông và chân không? Không cần cài app.");
  assert.equal(inviteMessage("", "Lưng"), "Tập cùng mình lưng không? Không cần cài app.");
});

test("reading the opened link ignores anything unexpected", () => {
  assert.deepEqual(readInviteParams("?chuoi=lung&k=s4&m=ab12cd34"), { regionId: "back", kind: "s4", code: "ab12cd34" });
  assert.deepEqual(readInviteParams("?chuoi=lung"), { regionId: "back", kind: null, code: null });
  assert.deepEqual(readInviteParams("?chuoi=lung&k=s9&m=ab12cd34"), { regionId: "back", kind: null, code: null });
  assert.deepEqual(readInviteParams("?chuoi=lung&k=s1&m=AB12CD34"), { regionId: "back", kind: null, code: null });
  assert.deepEqual(readInviteParams("?chuoi=lung&k=s1&m=<script>"), { regionId: "back", kind: null, code: null });
  assert.equal(readInviteParams("?chuoi=abc"), null);
  assert.equal(readInviteParams(""), null);
  assert.equal(readInviteParams("?workspace=owner"), null);
});

test("invite parameters are removed and others kept", () => {
  assert.equal(withoutInviteParams("?chuoi=lung&k=s4&m=ab12cd34"), "");
  assert.equal(withoutInviteParams("?mode=review&chuoi=lung&device=iphone"), "?mode=review&device=iphone");
});

test("each /tap page sends only to its own fixed sequence and has its preview tags", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.ok(vercel.rewrites.some(rule => rule.source === "/tap/:topic" && rule.destination === "/tap/:topic.html"));
  assert.ok(vercel.rewrites.some(rule => rule.source === "/auth/callback" && rule.destination === "/"));
  const labels = { "co-vai": "Cổ và vai", lung: "Lưng", "hong-chan": "Hông và chân", "toan-than": "Toàn thân" };
  for (const [slug, label] of Object.entries(labels)) {
    const html = readFileSync(new URL(`../public/tap/${slug}.html`, import.meta.url), "utf8");
    assert.match(html, new RegExp(`<meta property="og:title" content="Một chút yoga · ${label}"`));
    assert.match(html, /<meta property="og:description" content="Vài phút tập nhẹ, mở là tập\. Không cần cài app\."/);
    assert.match(html, new RegExp(`<meta property="og:image" content="https://motchutyoga\\.magicpendigital\\.com/share/og-${slug}\\.png"`));
    assert.match(html, new RegExp(`url=/\\?chuoi=${slug}"`));
    assert.doesNotMatch(html, /<script[^>]+src=/);
    const png = readFileSync(new URL(`../public/share/og-${slug}.png`, import.meta.url));
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
  }
});
