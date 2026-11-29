import { useEffect, useRef } from "react";

// Wave A, duration "cách A" (Owner 29/11): the embedded YouTube player reports the video's length once it has loaded the video's
// details. We talk to the youtube-nocookie player over postMessage (the same protocol the IFrame API script uses), so no extra script
// and no API key. The player often says 0 until it has prepared the video; we ask again for a while and keep listening, because it
// also reports the length once the teacher presses play. The id is checked to 11 safe characters before it reaches the URL.
const playerOrigin = "https://www.youtube-nocookie.com";
const idPattern = /^[A-Za-z0-9_-]{11}$/;
export type PlayerProblem = "not_embeddable" | "not_found";

export function YoutubePreview({ id, portrait, onDuration, onProblem, onGaveUp }: {
  id: string; portrait: boolean; onDuration: (seconds: number) => void; onProblem: (problem: PlayerProblem) => void; onGaveUp: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handlers = useRef({ onDuration, onProblem, onGaveUp });
  handlers.current = { onDuration, onProblem, onGaveUp };
  useEffect(() => {
    let found = false, tries = 0;
    const ask = () => {
      const target = frame.current?.contentWindow;
      if (!target) return;
      try { target.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), playerOrigin); } catch { /* frame not ready */ }
    };
    const timer = window.setInterval(() => {
      if (found) { window.clearInterval(timer); return; }
      tries += 1;
      ask();
      if (tries >= 12) { window.clearInterval(timer); handlers.current.onGaveUp(); }
    }, 1000);
    const listen = (event: MessageEvent) => {
      if (event.origin !== playerOrigin || event.source !== frame.current?.contentWindow) return;
      let data: unknown = event.data;
      if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
      if (!data || typeof data !== "object") return;
      const message = data as { event?: unknown; info?: unknown };
      if (message.event === "onError") {
        const code = Number(message.info);
        handlers.current.onProblem(code === 101 || code === 150 ? "not_embeddable" : "not_found");
        return;
      }
      if (message.event !== "infoDelivery" && message.event !== "initialDelivery") return;
      const duration = message.info && typeof message.info === "object" ? Number((message.info as { duration?: unknown }).duration) : NaN;
      if (!found && Number.isFinite(duration) && duration > 0) { found = true; handlers.current.onDuration(duration); }
    };
    window.addEventListener("message", listen);
    return () => { window.clearInterval(timer); window.removeEventListener("message", listen); };
  }, [id]);
  if (!idPattern.test(id)) return null;
  const origin = typeof window !== "undefined" ? encodeURIComponent(window.location.origin) : "";
  return <div className={`tw-video${portrait ? " is-portrait" : ""}`}>
    <iframe ref={frame} title="Xem thử video YouTube" src={`${playerOrigin}/embed/${id}?enablejsapi=1&origin=${origin}&playsinline=1&rel=0&modestbranding=1`}
      onLoad={() => { try { frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), playerOrigin); } catch { /* ignore */ } }}
      allow="accelerometer; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
  </div>;
}
