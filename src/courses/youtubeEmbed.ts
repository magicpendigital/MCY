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
