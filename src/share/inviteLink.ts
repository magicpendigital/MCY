// X2 (plan 2026-11-29-x2-invite-links, Owner 29/11): a link that opens one Chút sequence straight away on the web.
// The link holds only the topic slug and, for counting later, the entry kind and a random 8-character code. It never
// holds a name, email, user id or anything else about the sender. Type-only imports so Node unit tests can load it.

import type { ChutRegionId } from "../chut/sequences";

/** Kill switch for "Rủ bạn tập cùng" and the share-sheet link switch. /tap/* pages keep opening the sequence. */
export const INVITE_LINKS_ENABLED = true;

/** The public web address used for links made inside the Android app (its own origin is not reachable by others). */
export const INVITE_PUBLIC_ORIGIN = "https://motchutyoga.magicpendigital.com";

export type InviteKind = "s1" | "s4";

const TOPICS: readonly (readonly [string, ChutRegionId])[] = [
  ["co-vai", "neck-shoulders"],
  ["lung", "back"],
  ["hong-chan", "hips-legs"],
  ["toan-than", "whole-body"],
];

const CODE_PATTERN = /^[a-z0-9]{8}$/;
const CODE_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function inviteSlug(regionId: ChutRegionId | null | undefined): string | null {
  return TOPICS.find(([, id]) => id === regionId)?.[0] ?? null;
}

export function regionFromSlug(slug: string | null | undefined): ChutRegionId | null {
  return TOPICS.find(([value]) => value === slug)?.[1] ?? null;
}

/** 8 random characters from [a-z0-9]. `fill` is for tests; the app uses crypto.getRandomValues when present. */
export function newInviteCode(fill?: (bytes: Uint8Array) => void): string {
  const bytes = new Uint8Array(8);
  const source = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (fill) fill(bytes);
  else if (source && typeof source.getRandomValues === "function") source.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  let code = "";
  for (let index = 0; index < bytes.length; index++) code += CODE_ALPHABET[bytes[index] % CODE_ALPHABET.length];
  return code;
}

/** Web pages use their own origin (so Preview links stay on Preview); the native app and local hosts use the public one. */
export function inviteOrigin(locationOrigin: string | null | undefined, native: boolean): string {
  if (native || !locationOrigin) return INVITE_PUBLIC_ORIGIN;
  if (!/^https:\/\//.test(locationOrigin)) return INVITE_PUBLIC_ORIGIN;
  if (/^https:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(locationOrigin)) return INVITE_PUBLIC_ORIGIN;
  return locationOrigin.replace(/\/+$/, "");
}

/** "https://…/tap/co-vai?k=s4&m=ab12cd34", or null for an unknown area. */
export function inviteUrl(origin: string, regionId: ChutRegionId | null | undefined, kind: InviteKind, code: string): string | null {
  const slug = inviteSlug(regionId);
  if (!slug) return null;
  const tail = CODE_PATTERN.test(code) ? `?k=${kind}&m=${code}` : "";
  return `${origin.replace(/\/+$/, "")}/tap/${slug}${tail}`;
}

/** "Tập cùng mình 6 phút cổ và vai không? Không cần cài app." (copy approved by the Owner 29/11). */
export function inviteMessage(minutes: string, topicLabel: string): string {
  const time = minutes ? `${minutes} phút ` : "";
  return `Tập cùng mình ${time}${topicLabel.toLowerCase()} không? Không cần cài app.`;
}

export type InviteParams = { regionId: ChutRegionId; kind: InviteKind | null; code: string | null };

/** Reads `?chuoi=<slug>[&k=s1|s4&m=<code>]`. Anything else (unknown slug, odd code) is ignored. */
export function readInviteParams(search: string): InviteParams | null {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  const regionId = regionFromSlug(params.get("chuoi"));
  if (!regionId) return null;
  const kindValue = params.get("k");
  const kind: InviteKind | null = kindValue === "s1" || kindValue === "s4" ? kindValue : null;
  const codeValue = params.get("m");
  const code = kind && codeValue && CODE_PATTERN.test(codeValue) ? codeValue : null;
  return { regionId, kind: code ? kind : null, code };
}

export type InviteOpenBody = { topic: string; kind: InviteKind; code: string };

/** X2b: the JSON body for the anonymous `invite-open` count, or null when the link has no kind/code (nothing is sent). */
export function inviteOpenBody(invite: InviteParams | null): InviteOpenBody | null {
  if (!invite || !invite.kind || !invite.code) return null;
  const topic = inviteSlug(invite.regionId);
  return topic ? { topic, kind: invite.kind, code: invite.code } : null;
}

/** The search string without the invite parameters, so a reload opens Hôm nay and the greeting is not shown twice. */
export function withoutInviteParams(search: string): string {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return search;
  }
  params.delete("chuoi");
  params.delete("k");
  params.delete("m");
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}
