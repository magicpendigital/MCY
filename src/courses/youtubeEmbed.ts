import { Capacitor } from "@capacitor/core";

/** The page on MCY's own domain that the installed iOS app plays videos through (public/player.html). */
export const IOS_PLAYER_PAGE = "https://motchutyoga.magicpendigital.com/player.html";

/**
 * iframe address of a lesson video. Web and Android embed YouTube directly. The installed iOS app cannot (it sends no
 * Referer: YouTube error 153), so it goes through IOS_PLAYER_PAGE; the video id stays in the #fragment and is not sent
 * to our server. `enablejsapi=1` is in the address so the IFrame Player API attaches without rewriting it.
 */
export function youtubeEmbedSrc(videoId: string, query: string, platform: string = Capacitor.getPlatform()): string {
  if (platform === "ios") return `${IOS_PLAYER_PAGE}?enablejsapi=1#v=${videoId}`;
  return `https://www.youtube-nocookie.com/embed/${videoId}?${query}`;
}

/** What the app asks the player page, and what only the real page answers (public/player.js). */
export const PLAYER_PAGE_ASK = "mcy-player?";
export const PLAYER_PAGE_ANSWER = "mcy-player";

/**
 * Call from the video iframe's onLoad. A YouTube frame is loaded at that point. A load event also fires for a player page
 * that is missing or refused, so for that page `loaded` waits for its answer; without one the screens' own 12 second
 * fallback ("Mở trên YouTube") takes over.
 */
export function whenPlayerFrameLoads(frame: HTMLIFrameElement, loaded: () => void): void {
  if (!frame.src.startsWith(`${IOS_PLAYER_PAGE}?`)) { loaded(); return; }
  const origin = new URL(IOS_PLAYER_PAGE).origin;
  const listen = (event: MessageEvent) => {
    if (event.source !== frame.contentWindow || event.origin !== origin || event.data !== PLAYER_PAGE_ANSWER) return;
    window.removeEventListener("message", listen);
    loaded();
  };
  window.addEventListener("message", listen);
  window.setTimeout(() => window.removeEventListener("message", listen), 15_000);
  frame.contentWindow?.postMessage(PLAYER_PAGE_ASK, origin);
}
