import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, PlayIcon } from "@radix-ui/react-icons";
import { BottomSheet, MobileScroll, useFlow } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { Header } from "../../app/ui/Header";
import { activeSequence, registerSequence, sequenceHasFinishedClip } from "../../app/backButton";
import { chutRegion, remainingLabel } from "../../chut/sequences";
import { chutSequenceFor, type ChutPickSequence } from "../../chut/lessonPool";
import { localDay } from "../../chut/practiceLog";
import { finishChutRun, getChutRun, setChutClipCount, setChutRunShort, showZeroStopNotice, useChutRun } from "../../chut/chutRun";
import { useDemo } from "../../app/state";
import { formatMessage, msg } from "../../i18n";
import { loadChutMemory, updateChutMemory, withAutoAdvance } from "../../chut/chutMemory";
import { controlSequencePlayer, type SequencePlayer } from "../../courses/youtubeProgress";
import { whenPlayerFrameLoads, youtubeEmbedSrc } from "../../courses/youtubeEmbed";
import { recordLessonOpened, recordLessonProgress } from "../../courses/lessonMemory";
import { lessonThumbnailUrl } from "../../courses/lessonThumbnail";
import { approxMinutes as minutesOf } from "../../chut/sequences";
import { InviteButton } from "../../share/InviteButton";
import { buildProgrammeDay } from "../../chut/programme";
import { chutRunSource, trackMeasureOnce } from "../../measure/measure";
import { countChutRun } from "./countRun";
import { hapticDone } from "../../app/haptics";

const COUNTDOWN_SECONDS = 3;
const STALL_MS = 6000;
const FRAME_TIMEOUT_MS = 12_000;
// PL-14 (board PL17-23-14-31, Owner 24/12): a player that has not loaded after this long gets a status line; after FRAME_TIMEOUT_MS the cause is named.
const OPENING_NOTE_MS = 3000;

export function ChutSequenceHeader() {
  const flow = useFlow();
  const run = useChutRun();
  const region = chutRegion(run?.regionId);
  const { state } = useDemo();
  // 7-day programme: the header names the day, not the area's sequence.
  const title = run?.programmeDay ? formatMessage(state.locale, "programme.header", { day: run.programmeDay })
    : region ? (run && run.clipCount ? `${region.label} · chuỗi ${run.clipCount} bài` : region.label) : "Chút";
  // D1-2 B3 (Owner 24/12/2026): once a clip is finished, the arrow is "Dừng chuỗi", so the session is not lost.
  return <Header title={title} back onBack={() => { if (sequenceHasFinishedClip()) activeSequence()?.stop(); else flow.pop(); }} />;
}

function Poster({ youtubeId, title, duration }: { youtubeId: string; title: string; duration: string }) {
  const [failed, setFailed] = useState(false);
  const url = lessonThumbnailUrl(youtubeId);
  return <span className="mcy-chut-poster" aria-hidden="true">
    {url && !failed ? <img src={url} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : null}
    <strong>{title}</strong><small>{duration}</small>
  </span>;
}

// Chút slice 1: plays a fixed sequence of short clips in the app. The learner presses Play on the first clip; when a clip
// ends, a 3-second countdown (with "Dừng lại" / "Tiếp ngay") moves to the next one inside the same player when the
// YouTube API allows it. Without the API, or when autoplay is blocked, a manual "Bài tiếp" button is shown.
// "Dừng chuỗi" always goes to the end screen, marked as ended early.
// Honesty: a clip counts as watched only when the player reports it ended or played to the completion ratio. Without
// the YouTube API there is no such signal, so the learner's own tap ("Bài tiếp" / "Xong chuỗi") is the only evidence.
export function ChutSequenceScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const run = useChutRun();
  const region = chutRegion(run?.regionId);
  const [sequence, setSequence] = useState<ChutPickSequence | null>(null);
  const [programmeRepeated, setProgrammeRepeated] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [frameNonce, setFrameNonce] = useState(0);
  const [loadedFrame, setLoadedFrame] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [offline, setOffline] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [opening, setOpening] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(() => loadChutMemory().autoAdvance);
  const [reducedMotion] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const frameHolder = useRef<HTMLDivElement | null>(null);
  const player = useRef<SequencePlayer | null>(null);
  const finished = useRef(false);
  const lastPlayingAt = useRef(0);
  const seen = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!region) return;
    let active = true;
    setFailed(false);
    void import("../../courses/contentSnapshot").then(async snapshot => {
      const { courses } = await snapshot.loadCatalog();
      if (!active) return;
      // CL1 R2: the run says whether this is the 2-clip short version; a short version that fell back is an ordinary run.
      // CL4: with labelled, Owner-enabled lessons in the catalogue (none until the Owner switches the pool on) the sequence comes from the
      // pool, rotated by today; a region with too few of them (or none) gets exactly the approved fixed list as before.
      // 7-day programme: the run plays that day's two clips, not the area's sequence.
      const programmeDay = getChutRun()?.programmeDay;
      const programme = programmeDay ? buildProgrammeDay(courses, programmeDay) : null;
      const built: ChutPickSequence = programme
        ? { region, clips: programme.clips, fallback: programme.fallback, totalSeconds: programme.totalSeconds, short: false, fromPool: false }
        : chutSequenceFor(courses, region, { short: Boolean(getChutRun()?.short), day: localDay(), usePool: true });
      setProgrammeRepeated(Boolean(programme?.repeated));
      setSequence(built);
      setChutRunShort(built.short);
      setChutClipCount(built.clips.length, built.totalSeconds);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [region, attempt]);

  const clips = sequence?.clips ?? [];
  const clip = clips[index];
  const frameClip = clips[frameIndex];
  const frameKey = `${frameIndex}-${frameNonce}`;
  const hasNext = index < clips.length - 1;

  // Latest values for the player callbacks, which outlive a render.
  const latest = useRef({ index, clips, autoAdvance, hasNext, apiUnavailable });
  latest.current = { index, clips, autoAdvance, hasNext, apiUnavailable };

  const finish = (stoppedByLearner: boolean) => {
    if (finished.current || !sequence) return;
    finished.current = true;
    player.current?.stop();
    const watchedClips = clips.filter((_, position) => seen.current.has(position));
    const watched = watchedClips.length;
    const endedEarly = stoppedByLearner || watched < clips.length;
    // K0 HV-11 (board R2-1, Owner 30/11): stopping before the first clip ends is not a session. Back to Hôm nay without
    // asking how it felt and without recording anything (the run keeps no result, so nothing is counted).
    // CL1 screen 8 (Owner 3/12): Hôm nay then says so once, in a status line.
    if (stoppedByLearner && watched === 0) { showZeroStopNotice(); flow.replace(routes.home); return; }
    finishChutRun({ total: clips.length, watched, endedEarly, seconds: watchedClips.reduce((total, item) => total + item.seconds, 0) });
    if (!endedEarly) hapticDone();
    flow.replace(routes.chutEnd);
  };
  // "Đổi vùng" after at least one clip: the session is kept, as for ← and Back, and the learner still goes to the area
  // choice without a question. With no clip finished nothing is recorded.
  const changeRegion = () => {
    if (finished.current) return;
    finished.current = true;
    player.current?.stop();
    const watchedClips = clips.filter((_, position) => seen.current.has(position));
    if (watchedClips.length) {
      finishChutRun({ total: clips.length, watched: watchedClips.length, endedEarly: true, seconds: watchedClips.reduce((total, item) => total + item.seconds, 0) });
      countChutRun(getChutRun(), state);
    }
    flow.pop();
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const countingDown = useRef(false);
  countingDown.current = countdown !== null;
  const stopCountdown = () => { setCountdown(null); setWaiting(true); };
  // For the header arrow and Android's Back (src/app/backButton.ts).
  useEffect(() => registerSequence({
    countingDown: () => countingDown.current,
    clipsDone: () => seen.current.size,
    stopCountdown,
    stop: () => finishRef.current(true),
  }), []);

  // F-P2-09 (board approved by the Owner 21/12/2026): a way to the approved pain screen while a sequence plays. Replacing this
  // screen removes it from the flow, so the video stops (unmount stops the tracker and clears the countdown) and nothing is
  // recorded and no reflection is asked, as for a stop before the first clip ends. Back then goes to the screen before the sequence.
  const toPain = () => {
    if (finished.current) return;
    finished.current = true;
    player.current?.stop();
    setCountdown(null);
    flow.replace(routes.chutPain);
  };

  const advance = () => {
    const { index: current, clips: list, apiUnavailable: noSignal } = latest.current;
    if (noSignal) seen.current.add(current);
    const next = list[current + 1];
    if (!next) { finishRef.current(false); return; }
    setCountdown(null);
    setWaiting(false);
    setStalled(false);
    lastPlayingAt.current = 0;
    recordLessonOpened({ courseId: next.courseId, lessonId: next.lessonId });
    setIndex(current + 1);
    // Same player first: a clip loaded by the API is more likely to start without another tap.
    if (!player.current?.load(next.lesson.youtubeId)) {
      setFrameIndex(current + 1);
      setLoadedFrame(null);
    }
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  // Bind the player to the iframe once it has loaded; a new iframe (fallback path) binds again.
  useEffect(() => {
    if (!started || loadedFrame !== frameKey) return;
    const frame = frameHolder.current?.querySelector<HTMLIFrameElement>("iframe");
    if (!frame) return;
    const control = controlSequencePlayer(frame, {
      onProgress: progress => {
        if (progress.state === "playing") { lastPlayingAt.current = Date.now(); setStalled(false); }
        if (progress.completed) seen.current.add(latest.current.index);
        const current = latest.current.clips[latest.current.index];
        if (current) recordLessonProgress({ courseId: current.courseId, lessonId: current.lessonId }, progress);
      },
      onEnded: () => {
        seen.current.add(latest.current.index);
        if (!latest.current.hasNext) { finishRef.current(false); return; }
        if (latest.current.autoAdvance) setCountdown(COUNTDOWN_SECONDS);
        else setWaiting(true);
      },
      onUnavailable: () => setApiUnavailable(true),
    });
    player.current = control;
    return () => { control.stop(); if (player.current === control) player.current = null; };
  }, [started, loadedFrame, frameKey]);

  // The countdown: one step per second, then the next clip.
  useEffect(() => {
    if (countdown === null) return;
    const timer = window.setTimeout(() => {
      if (countdown <= 1) advanceRef.current();
      else setCountdown(countdown - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  // After a switch, a clip that has not started playing (autoplay blocked) gets the manual button.
  useEffect(() => {
    if (!started || index === 0) return;
    const timer = window.setTimeout(() => { if (!lastPlayingAt.current) setStalled(true); }, STALL_MS);
    return () => window.clearTimeout(timer);
  }, [started, index]);

  // PL-14: an iframe that has not loaded after 3 s shows "Đang mở video…"; after 12 s it is either a missing connection (the browser says
  // offline) or a player that does not answer while the network is up, and each gets its own line.
  useEffect(() => {
    if (!started || loadedFrame === frameKey) { setOpening(false); return; }
    const note = window.setTimeout(() => setOpening(true), OPENING_NOTE_MS);
    const timer = window.setTimeout(() => {
      setOpening(false);
      if (typeof navigator !== "undefined" && navigator.onLine === false) setOffline(true);
      else setUnreachable(true);
    }, FRAME_TIMEOUT_MS);
    return () => { window.clearTimeout(note); window.clearTimeout(timer); };
  }, [started, loadedFrame, frameKey]);

  useEffect(() => () => { player.current?.stop(); }, []);

  if (!region) return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-chut-page"><button type="button" className="mcy-quiet-link" onClick={() => flow.pop()}>Đổi vùng</button></main></MobileScroll>;
  if (!sequence) return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-chut-page">
    <div className="mcy-inline-note" role={failed ? "alert" : "status"}>{failed ? "Chưa có mạng nên chưa phát được video. Bạn thử lại khi có mạng." : "Đang mở bài học…"}</div>
    {failed && <button type="button" className="mcy-quiet-link" onClick={() => setAttempt(value => value + 1)}>Thử lại</button>}
  </main></MobileScroll>;

  const play = () => {
    if (!clip) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setOffline(true); return; }
    setOffline(false);
    setUnreachable(false);
    recordLessonOpened({ courseId: clip.courseId, lessonId: clip.lessonId });
    trackMeasureOnce(`chut-start:${getChutRun()?.id ?? "none"}`, "lesson_start", { source: chutRunSource(getChutRun()) });
    setFrameIndex(index);
    setLoadedFrame(null);
    setStarted(true);
  };
  const retry = () => {
    setOffline(false);
    setUnreachable(false);
    if (!started) { play(); return; }
    setLoadedFrame(null);
    setFrameNonce(value => value + 1);
  };
  const toggleAutoAdvance = () => {
    const next = !autoAdvance;
    setAutoAdvance(next);
    updateChutMemory(memory => withAutoAdvance(memory, next));
    if (!next && countdown !== null) { setCountdown(null); setWaiting(true); }
  };
  const showNextButton = started && hasNext && countdown === null && (waiting || !autoAdvance || apiUnavailable || stalled);
  // Without the API the last clip never reports its end, so the learner says when they are done.
  const showDoneButton = started && !hasNext && countdown === null && apiUnavailable;
  const done = () => { seen.current.add(index); finish(false); };
  const upcoming = clips.slice(index + 1);
  const regionLower = region.label.toLowerCase();
  const programmeDay = run?.programmeDay ?? null;

  // Board D1-7 (D): one sentence replaces the two notes under the switch. It shows only while lessons really move on by themselves.
  const pauseNote = autoAdvance && !apiUnavailable && clips.length > 1 ? `${msg(state.locale, "chut.pauseNote")} ` : "";
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-chut-page" data-testid="chut-sequence">
    {run?.invited && <p className="mcy-chut-invited" role="note" data-testid="chut-invited">Bạn được rủ tập một chút. Không cần tài khoản.</p>}
    {sequence.fallback && clip && <p className="mcy-chut-fallback" role="note" data-testid="chut-fallback">{programmeDay ? msg(state.locale, "programme.sequence.fallback") : "Mình chưa có bài khớp với lựa chọn này. Đây là vài bài nhẹ nhàng chung."}</p>}
    {/* No clip at all (the catalogue holds none of them): never promise "a few gentle clips" above an empty screen. */}
    {!clip && <p className="mcy-chut-fallback" role="status" data-testid="chut-empty">Mình chưa mở được bài nào lúc này.{/* NHÁP */}</p>}
    {programmeDay && !sequence.fallback && programmeRepeated && <p className="mcy-chut-fallback" role="note" data-testid="programme-repeated">{msg(state.locale, "programme.sequence.repeated")}</p>}
    {clip ? <>
      <div ref={frameHolder} className={`mcy-chut-video mcy-chut-video-${(started && frameClip ? frameClip : clip).lesson.orientation}`} data-testid="chut-video">
        {started && frameClip && !offline && !unreachable
          ? <iframe key={frameKey} data-clip={frameClip.lessonId} title={frameClip.lesson.title} src={youtubeEmbedSrc(frameClip.lesson.youtubeId, `autoplay=1&playsinline=1&rel=0&modestbranding=1&fs=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`)} loading="eager" allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" onLoad={event => whenPlayerFrameLoads(event.currentTarget, () => setLoadedFrame(frameKey))} allowFullScreen />
          : <button type="button" className="mcy-chut-play" onClick={play} aria-label={`Phát bài học: ${clip.lesson.title}`}>
            <Poster youtubeId={clip.lesson.youtubeId} title={clip.lesson.title} duration={clip.lesson.duration} />
            <span className="mcy-chut-play-label"><PlayIcon aria-hidden="true" />Phát</span>
          </button>}
      </div>
      {opening && !offline && !unreachable && <p className="mcy-chut-opening" role="status" data-testid="chut-opening">Đang mở video…</p>}
      {(offline || unreachable) && <div className="mcy-chut-offline" role="alert">
        <p>{offline ? "Chưa có mạng. Kết nối rồi thử lại." : "Chưa mở được video từ YouTube."}</p>
        <button type="button" className="mcy-chut-secondary" onClick={retry}>Thử lại</button>
        {!offline && frameClip && <a className="mcy-chut-secondary" href={`https://www.youtube.com/watch?v=${encodeURIComponent(frameClip.lesson.youtubeId)}`} target="_blank" rel="noopener noreferrer">Mở trên YouTube</a>}
      </div>}
      <div className="mcy-chut-progress" data-testid="chut-progress"><strong aria-live="polite">Bài {index + 1} trên {clips.length}</strong><span>còn khoảng {remainingLabel(clips, index)}</span></div>
      <h2 className="mcy-chut-clip-title">{clip.lesson.title}</h2>
      {!started && <p className="mcy-chut-hint">Bạn tự bấm Phát ở bài đầu</p>}
      {countdown !== null && <section className="mcy-chut-countdown" data-testid="chut-countdown" aria-label="Chuyển sang bài tiếp">
        <div role="status" aria-live="polite"><strong>Bài {index + 1} vừa xong</strong><span>Bài tiếp sau {countdown} giây</span></div>
        {!reducedMotion && <span className="mcy-chut-countdown-bar" aria-hidden="true"><span key={index} /></span>}
        <div className="mcy-chut-countdown-actions"><button type="button" className="mcy-chut-secondary" onClick={stopCountdown}>Dừng lại</button><button type="button" className="mcy-chut-primary" onClick={() => advanceRef.current()}>Tiếp ngay</button></div>
      </section>}
      <div className="mcy-chut-controls">
        {showNextButton && <button type="button" className="mcy-chut-primary" onClick={() => advanceRef.current()}>Bài tiếp</button>}
        {showDoneButton && <button type="button" className="mcy-chut-primary" onClick={done}>Xong chuỗi</button>}
        <button type="button" className="mcy-chut-secondary" onClick={() => finish(true)}>Dừng chuỗi</button>
      </div>
      <button type="button" className="mcy-chut-pain-link" data-testid="chut-sequence-pain" onClick={toPain}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>
      <div className="mcy-chut-toggle">
        <button type="button" role="switch" aria-checked={autoAdvance} onClick={toggleAutoAdvance}><span className="mcy-chut-toggle-copy"><strong>Tự chuyển sang bài tiếp</strong></span><span className="mcy-chut-switch" aria-hidden="true"><span /></span></button>
      </div>
      {programmeDay
        ? <p className="mcy-chut-reason" data-testid="chut-sequence-reason"><b>7 ngày làm quen:</b> {formatMessage(state.locale, "programme.sequence.reason", { day: programmeDay, area: regionLower, pause: pauseNote })}</p>
        : <p className="mcy-chut-reason" data-testid="chut-sequence-reason"><b>Chút:</b> {sequence.fromPool ? `${sequence.short ? `${msg(state.locale, "chut.shortReason")} ` : ""}${msg(state.locale, "chut.pool.reason")}` : sequence.short ? msg(state.locale, "chut.shortReason") : `Vì bạn chọn ${regionLower}.`} Gợi ý theo quy tắc. {pauseNote}Dừng nếu đau tăng.</p>}
      {sequence.fromPool && <button type="button" className="mcy-chut-why-link" data-testid="chut-pool-why-link" onClick={() => setWhyOpen(true)}>{msg(state.locale, "chut.pool.whyLink")}</button>}
      {upcoming.length > 0 && <section className="mcy-chut-upcoming" aria-labelledby="chut-upcoming-heading">
        <h3 id="chut-upcoming-heading">SẮP TỚI</h3>
        <ol>{upcoming.map((item, offset) => <li key={`${item.courseId}-${item.lessonId}`}><span className="mcy-chut-upcoming-number">{index + offset + 2}</span><span><strong>{item.lesson.title}</strong><small>{item.lesson.duration}</small></span></li>)}</ol>
      </section>}
    </> : null}
    {!programmeDay && <div className="mcy-chut-sequence-links">
      <button type="button" className="mcy-quiet-link" onClick={changeRegion}>Đổi vùng</button>
      {!sequence.fallback && <InviteButton regionId={region.id} minutes={sequence.totalSeconds > 0 ? minutesOf(sequence.totalSeconds) : ""} className="mcy-quiet-link" />}
    </div>}
    <BottomSheet open={whyOpen} onOpenChange={setWhyOpen} title={msg(state.locale, "chut.why.title")} snap={0.72}>
      {sequence.fromPool && <div className="mcy-chut-why" data-testid="chut-pool-why">
        <small className="mcy-chut-why-tag">Gợi ý theo quy tắc</small>
        <h3>{msg(state.locale, "chut.why.usedHeading")}</h3>
        <ul>
          <li>{formatMessage(state.locale, "chut.pool.usedArea", { area: region.label })}</li>
          <li>{msg(state.locale, "chut.pool.usedLessons")}</li>
          <li>{msg(state.locale, "chut.pool.usedDay")}</li>
        </ul>
        <h3>{msg(state.locale, "chut.why.unusedHeading")}</h3>
        <p>{msg(state.locale, "chut.pool.unused")}</p>
        <button type="button" className="mcy-chut-primary" onClick={() => setWhyOpen(false)}>{msg(state.locale, "chut.why.close")}</button>
      </div>}
    </BottomSheet>
  </main></MobileScroll>;
}
