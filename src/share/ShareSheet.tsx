import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { BottomSheet, KeyboardInput, KeyboardTextarea, useKeyboard } from "../mobile";
import { useDemo } from "../app/state";
import { approxMinutes } from "../chut/sequences";
import { drawShareCard, ensureShareFonts, canvasToPng, type ShareBackground, type ShareCardSpec, type ShareFormat, type SharePhoto } from "./shareCard";
import { nextShareLine, pickShareLine, s1DateLabel, s1Group, s2WeekLabel, shareLine, shareLineCount, SHARE_CARD_LINE_MAX, topicInSentence, type ShareLine, type ShareLineGroup, type ShareLineValues } from "./shareLines";
import { clearSharePhoto, hasRememberedSharePhoto, loadRememberedSharePhoto, loadSharePrefs, readSharePhoto, rememberSharePhoto, saveSharePrefs } from "./sharePhoto";
import { copyText, saveImage, shareFilename, shareImage } from "./shareActions";
import { trackMeasure } from "../measure/measure";

// X1 (plan 2026-11-29-x1-share-cards, mock and copy approved by the Owner 29/11): "Xem lại trước khi đăng".
// The card is drawn on this device; the photo, the line and the caption never leave it unless the learner shares.

/** Rollback switch for X1: false hides both entry points. */
export const SHARE_CARDS_ENABLED = true;

export type ShareS1Data = {
  kind: "s1";
  day: string;
  /** Topic label as shown ("Cổ và vai"), or null when the area is unknown or not allowed. */
  topic: string | null;
  watched: number;
  seconds: number;
  sessionDays: readonly string[];
  weekCount: number;
  /** X2: the invite link for this topic (made on this device), or null when there is no topic to link to. */
  inviteUrl?: string | null;
};

export type ShareS2Data = {
  kind: "s2";
  today: string;
  monday: string;
  count: number;
  seconds: number;
  days: readonly boolean[];
  topics: readonly string[];
  /** CL2 N2: the invite link for the most practised topic this week (whole body on a tie), or null without topics. */
  inviteUrl?: string | null;
  /** The topic named in the hint, only when it really was the most practised one this week. */
  inviteTopic?: string | null;
};

export type ShareData = ShareS1Data | ShareS2Data;

const TOAST = {
  copied: "Đã chép chữ đi kèm. Dán khi đăng nhé.",
  saved: "Đã lưu ảnh thẻ.",
  noShare: "Máy này chưa chia sẻ ảnh trực tiếp được. Bạn tải ảnh rồi đăng nhé.",
  badPhoto: "Không mở được ảnh này. Bạn thử ảnh khác nhé.",
};

function groupFor(data: ShareData): ShareLineGroup {
  if (data.kind === "s2") return "weekly";
  return s1Group({ sessionDays: data.sessionDays, today: data.day, weekCount: data.weekCount, hour: new Date().getHours() });
}

function minutesOf(seconds: number): string {
  return seconds > 0 ? approxMinutes(seconds) : "";
}

function lineValues(data: ShareData, showTopic: boolean): ShareLineValues {
  const topic = data.kind === "s1" && showTopic ? topicInSentence(data.topic) : null;
  return { minutes: minutesOf(data.seconds) || "vài", topic, count: data.kind === "s1" ? data.weekCount : data.count };
}

/** Keeps the software keyboard when focus moves straight to the other text field. */
function hideUnlessTextField(keyboard: ReturnType<typeof useKeyboard>) {
  return (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const next = event.relatedTarget as HTMLElement | null;
    if (next && (next.tagName === "INPUT" || next.tagName === "TEXTAREA") && (next as HTMLInputElement).type !== "file") return;
    keyboard.hide();
  };
}

export function ShareSheet({ open, onOpenChange, data: incoming }: { open: boolean; onOpenChange: (open: boolean) => void; data: ShareData | null }) {
  const keyboard = useKeyboard();
  // Freeze the session/week facts when the sheet opens: a later refresh of the practice data (sync, midnight)
  // must not reset what the learner typed or drop a photo they did not ask to remember.
  const [data, setData] = useState<ShareData | null>(null);
  useEffect(() => {
    setData((current) => (open ? current ?? incoming : null));
  }, [open, incoming]);
  const { state } = useDemo();
  const name = (state.displayName ?? "").trim();
  const [background, setBackground] = useState<ShareBackground>("ivory");
  const [format, setFormat] = useState<ShareFormat>("story");
  const [showName, setShowName] = useState(true);
  const [showTopic, setShowTopic] = useState(true);
  const [photo, setPhoto] = useState<SharePhoto | null>(null);
  const [remember, setRemember] = useState(false);
  const [group, setGroup] = useState<ShareLineGroup>("midday");
  const [lineId, setLineId] = useState<string>("");
  const [lineDraft, setLineDraft] = useState("");
  const [captionDraft, setCaptionDraft] = useState("");
  const [captionEdited, setCaptionEdited] = useState(false);
  // X2 (Owner 29/11, Q4): the link line is added when the caption is copied, so the learner's own text is never rewritten.
  const [withLink, setWithLink] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pngRef = useRef<Blob | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const machineRef = useRef<ShareLine | null>(null);

  const values = useMemo(() => (data ? lineValues(data, showTopic) : null), [data, showTopic]);
  const machine = useMemo(() => (values && lineId ? shareLine(lineId, values) : null), [lineId, values]);

  // Fresh choices each time the sheet opens (prefs and a remembered photo come from this device).
  useEffect(() => {
    if (!open || !data) return;
    const prefs = loadSharePrefs();
    setBackground(prefs.background);
    setFormat(prefs.format);
    setShowName(true);
    setShowTopic(true);
    setWithLink(true);
    setToast(null);
    const nextGroup = groupFor(data);
    const picked = pickShareLine(nextGroup, lineValues(data, true), prefs.lastLineId);
    setGroup(nextGroup);
    setLineId(picked.id);
    setLineDraft(picked.card);
    setCaptionDraft(picked.caption);
    setCaptionEdited(false);
    machineRef.current = picked;
    const remembered = hasRememberedSharePhoto();
    setRemember(remembered);
    setPhoto(null);
    let cancelled = false;
    if (remembered) void loadRememberedSharePhoto().then((stored) => { if (!cancelled && stored) setPhoto(stored); });
    return () => { cancelled = true; };
  }, [open, data]);

  // When the machine line changes (topic switch, "Đổi câu khác"), follow it unless the learner wrote their own.
  useEffect(() => {
    if (!machine) return;
    const previous = machineRef.current;
    machineRef.current = machine;
    if (!previous || previous.id === machine.id && previous.card === machine.card && previous.caption === machine.caption) return;
    setLineDraft((draft) => (!draft.trim() || draft === previous.card || previous.id !== machine.id ? machine.card : draft));
    if (!captionEdited) setCaptionDraft(machine.caption);
  }, [machine, captionEdited]);

  const cardLine = lineDraft.trim() || machine?.card || "";
  const spec = useMemo<ShareCardSpec | null>(() => {
    if (!data || !cardLine) return null;
    const shownName = showName && name ? name : null;
    if (data.kind === "s1") {
      const minutes = minutesOf(data.seconds);
      const sub = [showTopic && data.topic ? data.topic : "", `${data.watched} bài ngắn`, minutes ? `khoảng ${minutes} phút` : ""].filter(Boolean).join(" · ");
      return { kind: "s1", background, format, name: shownName, photo, eyebrow: `Một chút hôm nay · ${s1DateLabel(data.day)}`, chip: showTopic ? data.topic : null, line: cardLine, sub };
    }
    const minutes = minutesOf(data.seconds);
    const sub = [minutes ? `Khoảng ${minutes} phút` : "", showTopic ? data.topics.join(", ") : ""].filter(Boolean).join(" · ");
    return { kind: "s2", background, format, name: shownName, photo, eyebrow: `Nhịp tuần · ${s2WeekLabel(data.monday)}`, chip: null, line: cardLine, sub, days: data.days, closing: "Tập theo nhịp của mình." };
  }, [data, cardLine, background, format, showName, showTopic, name, photo]);

  // Draw the preview (and keep the PNG ready so "Chia sẻ" runs inside the tap).
  useEffect(() => {
    if (!open || !spec) return;
    let cancelled = false;
    pngRef.current = null;
    const timer = window.setTimeout(() => {
      void (async () => {
        await ensureShareFonts();
        if (cancelled) return;
        const canvas = canvasRef.current ?? (canvasRef.current = document.createElement("canvas"));
        try {
          drawShareCard(canvas, spec);
          const blob = await canvasToPng(canvas);
          if (cancelled) return;
          pngRef.current = blob;
          setPreviewUrl((old) => {
            if (old) URL.revokeObjectURL(old);
            return URL.createObjectURL(blob);
          });
        } catch {
          // Keep the previous preview; the buttons render again on tap.
        }
      })();
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, spec]);

  useEffect(() => {
    if (open) return;
    setPreviewUrl((old) => { if (old) URL.revokeObjectURL(old); return null; });
    pngRef.current = null;
  }, [open]);

  const previewRef = useRef<string | null>(null);
  previewRef.current = previewUrl;
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  const currentPng = async (): Promise<Blob | null> => {
    if (pngRef.current) return pngRef.current;
    if (!spec) return null;
    await ensureShareFonts();
    const canvas = canvasRef.current ?? (canvasRef.current = document.createElement("canvas"));
    drawShareCard(canvas, spec);
    return canvasToPng(canvas);
  };

  const close = (next: boolean) => {
    if (!next) keyboard.hide();
    onOpenChange(next);
  };

  const rememberLine = () => {
    saveSharePrefs({ lastLineId: lineId || null, background, format });
  };

  const choose = <T,>(setter: (value: T) => void, value: T, prefs?: Partial<{ background: ShareBackground; format: ShareFormat }>) => {
    keyboard.hide();
    setter(value);
    if (prefs) {
      const current = loadSharePrefs();
      saveSharePrefs({ ...current, ...prefs });
    }
  };

  const swapLine = () => {
    keyboard.hide();
    if (!values || !lineId) return;
    setLineId(nextShareLine(group, values, lineId).id);
  };

  const resetCaption = () => {
    keyboard.hide();
    setCaptionEdited(false);
    if (machine) setCaptionDraft(machine.caption);
  };

  const pickPhoto = () => {
    keyboard.hide();
    setToast(null);
    fileRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    try {
      const next = await readSharePhoto(file);
      setPhoto(next);
      if (remember) rememberSharePhoto(next);
    } catch {
      setToast(TOAST.badPhoto);
    }
  };

  const dropPhoto = () => {
    keyboard.hide();
    setPhoto(null);
    clearSharePhoto();
  };

  const toggleRemember = () => {
    keyboard.hide();
    const next = !remember;
    setRemember(next);
    if (next && photo) rememberSharePhoto(photo);
    if (!next) clearSharePhoto();
  };

  const filename = data ? shareFilename(data.kind === "s1" ? data.day : data.today, data.kind) : "mot-chut-yoga.png";

  const outgoingCaption = () => {
    const text = captionDraft.trim();
    // The link names the topic, so it goes out only while "Hiện chủ đề" is on.
    const link = withLink && showTopic ? data?.inviteUrl ?? null : null;
    return link ? (text ? `${text}
${link}` : link) : text;
  };

  const share = async () => {
    if (busy) return;
    trackMeasure("share_tap", { kind: "card" });
    keyboard.hide();
    setToast(null);
    setBusy(true);
    try {
      // Use the ready PNG without awaiting, so the share call stays inside the tap (iOS Safari).
      const png = pngRef.current ?? (await currentPng());
      if (!png) return;
      const sharing = shareImage(png, filename);
      const caption = outgoingCaption();
      const copying = caption ? copyText(caption) : Promise.resolve(false);
      const outcome = await sharing;
      const copied = await copying;
      if (outcome === "shared") {
        rememberLine();
        if (copied) setToast(TOAST.copied);
      } else if (outcome === "unsupported") {
        setToast(TOAST.noShare);
      }
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (busy) return;
    keyboard.hide();
    setToast(null);
    setBusy(true);
    try {
      const png = await currentPng();
      if (!png) return;
      const caption = outgoingCaption();
      const copied = caption ? await copyText(caption) : false;
      const outcome = await saveImage(png, filename);
      if (outcome === "saved") {
        rememberLine();
        setToast(copied ? `${TOAST.saved} ${TOAST.copied}` : TOAST.saved);
      } else if ((await shareImage(png, filename)) === "shared") {
        rememberLine();
        if (copied) setToast(TOAST.copied);
      }
    } finally {
      setBusy(false);
    }
  };

  const lineEdited = Boolean(machine) && lineDraft !== machine?.card;
  // X2 for S1; CL2 N2 for S2 (the same switch, Owner 5/12).
  const inviteLink = showTopic ? data?.inviteUrl ?? null : null;
  const inviteHint = data?.kind === "s2" && data.inviteTopic ? `Link mở chuỗi ${data.inviteTopic}, chủ đề bạn tập nhiều nhất tuần này.` : undefined;
  const blur = hideUnlessTextField(keyboard);
  const tag = data?.kind === "s2" ? "Chia sẻ nhịp tuần" : "Chia sẻ buổi này";
  const hasTopic = data ? (data.kind === "s1" ? Boolean(data.topic) : data.topics.length > 0) : false;

  return <BottomSheet open={open && Boolean(data)} onOpenChange={close} title="Xem lại trước khi đăng" snap={0.92}>
    <div className="mcy-share" data-testid="share-sheet" data-kind={data?.kind} data-background={background} data-format={format}>
      <span className="mcy-share-tag">{tag}</span>
      <div className={`mcy-share-stage mcy-share-${format}`}>
        {previewUrl
          ? <img src={previewUrl} alt={`Thẻ xem trước: ${cardLine}`} data-testid="share-preview" draggable={false} />
          : <span className="mcy-share-placeholder" aria-hidden="true" />}
      </div>

      <div className="mcy-share-box mcy-share-photo">
        <div className="mcy-share-row">
          <button type="button" className="mcy-chut-secondary" onClick={pickPhoto}>{photo ? "Đổi ảnh" : "Thêm ảnh của bạn"}</button>
          {photo && <button type="button" className="mcy-quiet-link" onClick={dropPhoto}>Bỏ ảnh</button>}
          <input ref={fileRef} type="file" accept="image/*" hidden data-testid="share-photo-input" onChange={(event) => { void onFile(event.target.files?.[0]); }} />
        </div>
        <p className="mcy-share-hint">Ảnh chỉ dùng để vẽ thẻ trên máy, không được tải lên.</p>
        <Switch label="Nhớ ảnh này trên máy này" checked={remember} onToggle={toggleRemember} />
      </div>

      <div className="mcy-share-box mcy-share-options">
        {name && <Switch label="Hiện tên" checked={showName} onToggle={() => choose(setShowName, !showName)} />}
        {hasTopic && <Switch label="Hiện chủ đề" checked={showTopic} onToggle={() => choose(setShowTopic, !showTopic)} />}
        <div className="mcy-share-seg-row"><span id="share-bg-label">Nền</span><div className="mcy-share-seg" role="group" aria-labelledby="share-bg-label">
          <button type="button" aria-pressed={background === "ivory"} onClick={() => choose(setBackground, "ivory", { background: "ivory" })}>Ngà</button>
          <button type="button" aria-pressed={background === "forest"} onClick={() => choose(setBackground, "forest", { background: "forest" })}>Xanh rừng</button>
        </div></div>
        <div className="mcy-share-seg-row"><span id="share-format-label">Khổ</span><div className="mcy-share-seg" role="group" aria-labelledby="share-format-label">
          <button type="button" aria-pressed={format === "story"} onClick={() => choose(setFormat, "story", { format: "story" })}>Story</button>
          <button type="button" aria-pressed={format === "post"} onClick={() => choose(setFormat, "post", { format: "post" })}>Bài đăng</button>
        </div></div>
      </div>

      <div className="mcy-share-field">
        <div className="mcy-share-label"><label htmlFor="share-line">Câu trên thẻ</label><span data-testid="share-line-tag">{lineEdited ? `bạn đã sửa · ${Array.from(lineDraft).length}/${SHARE_CARD_LINE_MAX}` : "máy chọn · sửa được"}</span></div>
        <KeyboardInput id="share-line" type="text" maxLength={SHARE_CARD_LINE_MAX} autoComplete="off" value={lineDraft} onChange={(event) => setLineDraft(event.target.value)} onBlur={blur} />
        {shareLineCount(group) > 1 && <button type="button" className="mcy-quiet-link" onClick={swapLine}>Đổi câu khác</button>}
      </div>
      <div className="mcy-share-field">
        <div className="mcy-share-label"><label htmlFor="share-caption">Chữ đi kèm</label><span data-testid="share-caption-tag">{captionEdited ? "bạn đã sửa" : "máy soạn sẵn"}</span></div>
        <KeyboardTextarea id="share-caption" rows={3} value={captionDraft} onChange={(event) => { setCaptionDraft(event.target.value); setCaptionEdited(true); }} onBlur={blur} />
        {captionEdited && <button type="button" className="mcy-quiet-link" onClick={resetCaption}>Dùng lại chữ máy soạn</button>}
        {inviteLink && <div className="mcy-share-invite" data-testid="share-invite">
          <Switch label="Kèm link rủ bạn tập" hint={inviteHint} checked={withLink} onToggle={() => setWithLink(!withLink)} />
          {withLink && <p className="mcy-share-hint mcy-share-link" data-testid="share-invite-link">{inviteLink}</p>}
        </div>}
      </div>

      <div className="mcy-share-actions">
        <button type="button" className="mcy-chut-primary" disabled={busy} onClick={() => { void share(); }}>Chia sẻ</button>
        <button type="button" className="mcy-chut-secondary" disabled={busy} onClick={() => { void save(); }}>Tải ảnh</button>
      </div>
      {toast && <p className="mcy-share-toast" role="status" data-testid="share-toast">{toast}</p>}
    </div>
  </BottomSheet>;
}

function Switch({ label, hint, checked, onToggle }: { label: string; hint?: string; checked: boolean; onToggle: () => void }) {
  return <div className="mcy-chut-toggle mcy-share-switch">
    <button type="button" role="switch" aria-checked={checked} onClick={onToggle}><span className="mcy-chut-toggle-copy"><strong>{label}</strong>{hint && <small data-testid="share-invite-hint">{hint}</small>}</span><span className="mcy-chut-switch" aria-hidden="true"><span /></span></button>
  </div>;
}
