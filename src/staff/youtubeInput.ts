// Turns what a teacher pastes into the 11-character YouTube video id the content workspace stores. Accepts the bare id or a link on a
// known YouTube host (watch?v=, youtu.be/, /shorts/, /embed/, /live/, /v/). Anything else returns null; the server still checks the id.
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const hosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be", "www.youtu.be"]);
const pathKinds = new Set(["shorts", "embed", "live", "v"]);

export function youtubeIdFrom(input: string): string | null {
  const text = input.trim();
  if (idPattern.test(text)) return text;
  if (!text) return null;
  let url: URL;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (!hosts.has(host)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") candidate = parts[0] ?? null;
  else if (parts[0] === "watch") candidate = url.searchParams.get("v");
  else if (parts.length >= 2 && pathKinds.has(parts[0])) candidate = parts[1];
  return candidate && idPattern.test(candidate) ? candidate : null;
}

// Wave A (Owner 29/11): the wizard also needs to know whether the pasted link is a Shorts link, so MCY can set the portrait frame.
// A bare 11-character id says nothing about the frame (shorts: null).
export function youtubeLinkFrom(input: string): { id: string; shorts: boolean | null } | null {
  const id = youtubeIdFrom(input);
  if (!id) return null;
  const text = input.trim();
  if (text === id) return { id, shorts: null };
  return { id, shorts: /(^|[/.])youtube(-nocookie)?\.com\/shorts\//i.test(text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")) };
}

// Seconds from the player to the "m:ss" label the content contract accepts (1–2 digit minutes). Null when it cannot be stored.
export function durationLabelFrom(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  if (minutes > 99) return null;
  const rest = whole % 60;
  return `${minutes}:${rest < 10 ? "0" : ""}${rest}`;
}
