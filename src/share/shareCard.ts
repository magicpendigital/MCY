// X1 share cards: draws S1 "Một chút hôm nay" and S2 "Nhịp tuần" on a canvas,
// on the device only, as the approved mock (29/11). No OffscreenCanvas, no
// createImageBitmap, no ctx.letterSpacing, no Path2D strings (iOS 15).

export type ShareBackground = "ivory" | "forest";
export type ShareFormat = "story" | "post";

export type SharePhoto = { source: CanvasImageSource; width: number; height: number };

export type ShareCardSpec = {
  kind: "s1" | "s2";
  background: ShareBackground;
  format: ShareFormat;
  name: string | null;
  photo: SharePhoto | null;
  /** "Một chút hôm nay · CN 29/11" (drawn in capitals). */
  eyebrow: string;
  /** Topic chip (S1 only), or null. */
  chip: string | null;
  line: string;
  sub: string;
  /** S2: seven practice days, Monday first. */
  days?: readonly boolean[];
  /** S2: closing line in italic serif. */
  closing?: string;
};

export const SHARE_CARD_SIZE: Record<ShareFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
};

export const SHARE_SITE = "motchutyoga.magicpendigital.com";

const SERIF = '"Source Serif 4", Georgia, serif';
const SANS = 'Roboto, "Helvetica Neue", Arial, sans-serif';

const PALETTE = {
  ivory: { bg: "#FFFCF7", ink: "#283D31", eye: "#9A563E", muted: "#56665A", chipBg: "#E8EEE4", chipInk: "#283D31", rule: "rgba(40,61,49,0.14)", dotOn: "#283D31", dotOff: "rgba(40,61,49,0.22)", ring: "#A9C79D" },
  forest: { bg: "#25372D", ink: "#FFFCF7", eye: "#A9C79D", muted: "#CFDAC9", chipBg: "rgba(169,199,157,0.18)", chipInk: "#FFFCF7", rule: "rgba(255,252,247,0.18)", dotOn: "#FFFCF7", dotOff: "rgba(255,252,247,0.3)", ring: "#A9C79D" },
} as const;

const FONT_SAMPLE = "Một chút yoga Vạn chút an yên ẢẤỀỂỄỆỈỌỐỒỔỖỘỚỜỞỠỢỤỨỪỬỮỰỲỴỶỸđĐ";

/** Wait for the bundled faces (with their Vietnamese subsets) before drawing. */
export async function ensureShareFonts(): Promise<void> {
  const fonts = typeof document !== "undefined" ? (document as Document & { fonts?: FontFaceSet }).fonts : undefined;
  if (!fonts || typeof fonts.load !== "function") return;
  const faces = [`400 40px ${SERIF}`, `italic 400 40px ${SERIF}`, `400 40px ${SANS}`, `700 40px ${SANS}`];
  try {
    await Promise.all(faces.map((face) => fonts.load(face, FONT_SAMPLE)));
  } catch {
    // Draw with whatever is available; the fallback stacks keep the card legible.
  }
}

type Ctx = CanvasRenderingContext2D;

function spacedWidth(ctx: Ctx, text: string, spacing: number): number {
  let width = 0;
  for (const ch of Array.from(text)) width += ctx.measureText(ch).width + spacing;
  return Math.max(0, width - spacing);
}

function drawSpaced(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  let at = x;
  for (const ch of Array.from(text)) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + spacing;
  }
}

function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  // A single word wider than the card is split by characters.
  return lines.flatMap((line) => {
    if (ctx.measureText(line).width <= maxWidth) return [line];
    const parts: string[] = [];
    let piece = "";
    for (const ch of Array.from(line)) {
      if (piece && ctx.measureText(piece + ch).width > maxWidth) {
        parts.push(piece);
        piece = ch;
      } else piece += ch;
    }
    if (piece) parts.push(piece);
    return parts;
  });
}

/** Greedy wrap, then the narrowest width that keeps the same number of lines (like text-wrap: balance). */
function balancedWrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const greedy = wrap(ctx, text, maxWidth);
  if (greedy.length < 2) return greedy;
  let lo = maxWidth * 0.5;
  let hi = maxWidth;
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) / 2;
    if (wrap(ctx, text, mid).length > greedy.length) lo = mid;
    else hi = mid;
  }
  return wrap(ctx, text, hi);
}

function ellipsize(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > maxWidth) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** Khoảng mở mark: open arc and point, viewBox 100, stroke 5.2. */
function drawMark(ctx: Ctx, x: number, y: number, size: number, color: string) {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(67, 19);
  ctx.bezierCurveTo(53, 12, 36, 15, 25, 26);
  ctx.bezierCurveTo(13, 38, 12, 56, 21, 70);
  ctx.bezierCurveTo(29, 82, 44, 87, 58, 82);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(74, 34, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAvatar(ctx: Ctx, photo: SharePhoto, cx: number, cy: number, r: number, em: number, bg: string, ring: string) {
  ctx.save();
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 0.3 * em, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 0.18 * em, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const side = Math.min(photo.width, photo.height);
  const sx = (photo.width - side) / 2;
  const sy = (photo.height - side) / 2;
  ctx.drawImage(photo.source, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

type Block = { height: number; draw: (top: number) => void };

/** Draw the card on the given canvas (resized to the format). */
export function drawShareCard(canvas: HTMLCanvasElement, spec: ShareCardSpec): void {
  const { width: W, height: H } = SHARE_CARD_SIZE[spec.format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  const c = PALETTE[spec.background];
  const em = W / 27;
  const post = spec.format === "post";
  const padX = 2.1 * em;
  const padTop = (post ? 2.1 : 2.4) * em;
  const padBottom = (post ? 1.8 : 2) * em;
  const innerW = W - padX * 2;

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // ---- Head: photo, name, eyebrow ----
  const avatarR = spec.photo ? 2.1 * em : 0;
  const headX = spec.photo ? padX + avatarR * 2 + 0.3 * em + 0.8 * em : padX;
  const headW = W - padX - headX;
  const eyeSize = 0.82 * em;
  const nameSize = 1.45 * em;
  const eyeText = spec.eyebrow.toLocaleUpperCase("vi");
  const nameH = spec.name ? nameSize * 1.1 + 0.15 * em : 0;
  const whoH = nameH + eyeSize * 1.25;
  const headH = Math.max(2.2 * em, spec.photo ? avatarR * 2 + 0.6 * em : 0, whoH);
  const headMid = padTop + headH / 2;
  if (spec.photo) drawAvatar(ctx, spec.photo, padX + 0.3 * em + avatarR, headMid, avatarR, em, c.bg, c.ring);
  let whoTop = headMid - whoH / 2;
  if (spec.name) {
    ctx.font = `400 ${nameSize}px ${SERIF}`;
    ctx.fillStyle = c.ink;
    ctx.fillText(ellipsize(ctx, spec.name, headW), headX, whoTop + nameSize * 0.9);
    whoTop += nameH;
  }
  ctx.font = `700 ${eyeSize}px ${SANS}`;
  ctx.fillStyle = c.eye;
  const eyeSpacing = 0.16 * eyeSize;
  let eye = eyeText;
  while (eye.length > 4 && spacedWidth(ctx, eye, eyeSpacing) > headW) eye = eye.slice(0, -1);
  drawSpaced(ctx, eye === eyeText ? eye : `${eye.trimEnd()}…`, headX, whoTop + eyeSize * 0.95, eyeSpacing);

  // ---- Foot: mark, name, slogan, site ----
  const markSize = 2.6 * em;
  const footTop = H - padBottom - markSize;
  const ruleY = footTop - 1.2 * em;
  ctx.fillStyle = c.rule;
  ctx.fillRect(padX, ruleY, innerW, Math.max(1, em / 27));
  drawMark(ctx, padX, footTop, markSize, c.ink);
  const brandX = padX + markSize + 0.8 * em;
  const brandSize = 1.2 * em;
  const sloganSize = 0.8 * em;
  const brandBlockH = brandSize * 1.1 + sloganSize * 1.3;
  const brandTop = footTop + (markSize - brandBlockH) / 2;
  ctx.font = `400 ${brandSize}px ${SERIF}`;
  ctx.fillStyle = c.ink;
  ctx.fillText("Một chút yoga", brandX, brandTop + brandSize * 0.88);
  ctx.font = `400 ${sloganSize}px ${SANS}`;
  ctx.fillStyle = c.muted;
  ctx.fillText("Vạn chút an yên", brandX, brandTop + brandSize * 1.1 + sloganSize * 1.05);
  ctx.font = `400 ${0.72 * em}px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(SHARE_SITE, W - padX, brandTop + brandSize * 1.1 + sloganSize * 1.05);
  ctx.textAlign = "left";

  // ---- Body: vertically centred between head and foot ----
  const blocks: Block[] = [];
  const gap = 1.1 * em;
  if (spec.chip) {
    const size = 0.9 * em;
    ctx.font = `400 ${size}px ${SANS}`;
    const label = ellipsize(ctx, spec.chip, innerW - 1.8 * size);
    const w = ctx.measureText(label).width + 1.8 * size;
    const h = size * 1.2 + 0.7 * size;
    blocks.push({
      height: h,
      draw: (top) => {
        ctx.fillStyle = c.chipBg;
        roundRect(ctx, padX, top, w, h, h / 2);
        ctx.fill();
        ctx.font = `400 ${size}px ${SANS}`;
        ctx.fillStyle = c.chipInk;
        ctx.fillText(label, padX + 0.9 * size, top + 0.35 * size + size * 0.95);
      },
    });
  }
  let heroSize = (post ? 2.4 : 2.8) * em;
  let heroLines: string[] = [];
  const maxHeroLines = post ? 4 : 5;
  for (let i = 0; i < 8; i += 1) {
    ctx.font = `400 ${heroSize}px ${SERIF}`;
    heroLines = balancedWrap(ctx, spec.line, innerW);
    if (heroLines.length <= maxHeroLines) break;
    heroSize *= 0.9;
  }
  const heroLead = heroSize * 1.08;
  const finalHeroSize = heroSize;
  blocks.push({
    height: heroLead * heroLines.length,
    draw: (top) => {
      ctx.font = `400 ${finalHeroSize}px ${SERIF}`;
      ctx.fillStyle = c.ink;
      heroLines.forEach((line, index) => ctx.fillText(line, padX, top + heroLead * index + finalHeroSize * 0.86));
    },
  });
  if (spec.kind === "s2" && spec.days) {
    const days = spec.days.slice(0, 7);
    const d = 1.52 * em;
    const space = Math.min(0.9 * em, (innerW - d * 7) / 6);
    blocks.push({
      height: d,
      draw: (top) => {
        days.forEach((on, index) => {
          const cx = padX + d / 2 + index * (d + space);
          const cy = top + d / 2;
          ctx.beginPath();
          ctx.arc(cx, cy, d / 2 - (on ? 0 : 0.06 * em), 0, Math.PI * 2);
          if (on) {
            ctx.fillStyle = c.dotOn;
            ctx.fill();
          } else {
            ctx.strokeStyle = c.dotOff;
            ctx.lineWidth = 0.12 * em;
            ctx.stroke();
          }
        });
      },
    });
  }
  const subSize = 1.05 * em;
  ctx.font = `400 ${subSize}px ${SANS}`;
  const subLines = spec.sub ? wrap(ctx, spec.sub, innerW) : [];
  if (subLines.length) {
    blocks.push({
      height: subSize * 1.35 * subLines.length,
      draw: (top) => {
        ctx.font = `400 ${subSize}px ${SANS}`;
        ctx.fillStyle = c.muted;
        subLines.forEach((line, index) => ctx.fillText(line, padX, top + subSize * 1.35 * index + subSize * 1.0));
      },
    });
  }
  if (spec.closing) {
    const size = 1.05 * em;
    blocks.push({
      height: size * 1.35,
      draw: (top) => {
        ctx.font = `italic 400 ${size}px ${SERIF}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(spec.closing as string, padX, top + size * 1.0);
      },
    });
  }
  const bodyTop = padTop + headH;
  const bodyBottom = ruleY;
  const total = blocks.reduce((sum, block) => sum + block.height, 0) + gap * Math.max(0, blocks.length - 1);
  let y = bodyTop + Math.max(gap, (bodyBottom - bodyTop - total) / 2);
  for (const block of blocks) {
    block.draw(y);
    y += block.height + gap;
  }
}

/** PNG of the canvas; rejects when the browser cannot encode. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/png");
  });
}

/** Draws the card once the fonts are ready and returns the PNG. */
export async function renderShareCard(spec: ShareCardSpec, canvas: HTMLCanvasElement = document.createElement("canvas")): Promise<Blob> {
  await ensureShareFonts();
  drawShareCard(canvas, spec);
  return canvasToPng(canvas);
}
