// Button contrast audit for the teacher workspace (2026-12-19). One in-page function measures every visible button-like control
// with getComputedStyle; the rules below turn the measurements into findings. Used by tests/staff-button-contrast.spec.ts.
//
// THE RULE (stated once, enforced by `judge`):
//   R1 Label     the label colour against the control's own fill (fill composited over the page behind it) is >= 4.5:1
//                (>= 3:1 when the text is large: >= 24 px, or >= 18.66 px bold). A disabled control must still reach 3:1.
//   R2 Boundary  the control is findable without reading it: its fill, OR its border, OR a hard box-shadow ring (blur 0,
//                spread >= 1 px) has >= 3:1 against what is behind it (WCAG 1.4.11). A transparent icon button with such a
//                border therefore passes; a transparent button with a faint border does not.
//                Exception, "text control": no fill, border or ring at all, but the label is >= 4.5:1 against the page AND
//                is set apart from the body text it sits in (underlined, or a different colour than its parent's text).
//   R3 Focus     keyboard focus draws an outline (or ring) >= 2 px with >= 3:1 against what is behind it.
//   R4 Disabled  a disabled control keeps a boundary (fill, border or ring >= 1.4:1, i.e. it is not plain text) but is visibly
//                weaker than an enabled one: it differs from the enabled look (opacity < 1 or muted colours).
//   R5 Clip      the label is not clipped (Vietnamese diacritics above and below the line need line-height room).

export type Rgba = [number, number, number, number];

export type Measure = {
  idx: number;
  sig: string;            // class/role/state signature (dedupes hover and focus probes)
  tag: string;
  selector: string;       // short, human readable
  label: string;
  cls: string;
  state: string;          // default | hover | focus | disabled | pressed | current | selected
  fontPx: number;
  bold: boolean;
  disabled: boolean;
  fg: Rgba;               // label colour (opacity applied)
  fill: Rgba;             // own fill composited on the surroundings (opacity applied)
  behind: Rgba;           // what is behind the control
  parentFg: Rgba;
  hasOwnFill: boolean;
  borderPx: number;
  border: Rgba | null;
  ring: Rgba | null;
  outlinePx: number;
  outline: Rgba | null;
  underlined: boolean;
  opacity: number;
  clipped: boolean;
  box: { w: number; h: number };
  hasBgImage: boolean;
  pseudo: { fill: Rgba | null; border: Rgba | null } | null;   // a ::before/::after that draws the visible shape (icon button discs)
};

export type Finding = { selector: string; label: string; state: string; rule: string; detail: string; viewport: number; where: string; m: Measure };

export const contrast = (a: Rgba, b: Rgba) => {
  const lum = (c: Rgba) => {
    const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export const hex = (c: Rgba | null) => c ? `#${[0, 1, 2].map(i => Math.round(c[i]).toString(16).padStart(2, '0')).join('')}${c[3] < 1 ? `/${c[3].toFixed(2)}` : ''}` : 'none';
const over = (top: Rgba, base: Rgba): Rgba => { const a = top[3]; return [top[0] * a + base[0] * (1 - a), top[1] * a + base[1] * (1 - a), top[2] * a + base[2] * (1 - a), 1]; };

export function judge(m: Measure, viewport: number, where: string): Finding[] {
  const out: Finding[] = [];
  const add = (rule: string, detail: string) => out.push({ selector: m.selector, label: m.label, state: m.state, rule, detail, viewport, where, m });
  const large = m.fontPx >= 24 || (m.fontPx >= 18.66 && m.bold);
  const labelRatio = contrast(m.fg, m.fill);
  const need = m.disabled ? 3 : (large ? 3 : 4.5);
  if (!m.hasBgImage && labelRatio < need) add('R1 label', `label ${hex(m.fg)} on ${hex(m.fill)} = ${labelRatio.toFixed(2)}:1, needs ${need}:1`);

  const fillRatio = contrast(m.fill, m.behind);
  const borderRatio = m.border ? contrast(over(m.border, m.behind), m.behind) : 0;
  const ringRatio = m.ring ? contrast(over(m.ring, m.behind), m.behind) : 0;
  const pseudoFill = m.pseudo?.fill ? contrast(over(m.pseudo.fill, m.behind), m.behind) : 0;
  const pseudoBorder = m.pseudo?.border ? contrast(over(m.pseudo.border, m.behind), m.behind) : 0;
  const best = Math.max(m.hasOwnFill ? fillRatio : 0, borderRatio, ringRatio, pseudoFill, pseudoBorder);
  // "Bare": no outline, ring or disc. A text control may show a faint tint on hover only (its underline or accent colour stays).
  const bare = (!m.hasOwnFill || m.state.includes('hover')) && (!m.border || m.borderPx === 0 || borderRatio < 1.4) && !m.ring && !m.pseudo;
  const textStyle = bare && contrast(m.fg, m.behind) >= 4.5 && (m.underlined || contrast(m.fg, m.parentFg) > 1.15);
  if (!m.hasBgImage && !m.disabled && best < 3 && !textStyle) {
    add('R2 boundary', `fill ${hex(m.fill)} (${fillRatio.toFixed(2)}:1) border ${hex(m.border)} ${m.borderPx}px (${borderRatio.toFixed(2)}:1) behind ${hex(m.behind)}; best ${best.toFixed(2)}:1, needs 3:1`);
  }
  if (m.state.endsWith('focus')) {
    const ol = m.outline ? contrast(over(m.outline, m.behind), m.behind) : 0;
    const rg = m.ring ? contrast(over(m.ring, m.behind), m.behind) : 0;
    if (!((m.outlinePx >= 2 && ol >= 3) || rg >= 3)) add('R3 focus', `outline ${m.outlinePx}px ${hex(m.outline)} (${ol.toFixed(2)}:1), ring ${rg.toFixed(2)}:1`);
  }
  if (m.disabled && best < 1.4 && !m.hasBgImage) add('R4 disabled', `disabled control has no fill, border or ring (best ${best.toFixed(2)}:1): reads as plain text`);
  if (m.hasBgImage && !m.disabled && best < 3) add('R2 boundary', `gradient-only fill and no >= 3:1 border or ring (best ${best.toFixed(2)}:1)`);
  if (m.clipped) add('R5 clip', `label clipped (${m.box.w}x${m.box.h}px, font ${m.fontPx}px)`);
  return out;
}

/** Runs in the browser. Returns one Measure per visible control; `probe` marks which of them to leave for hover/focus passes. */
export function inPageMeasure(only?: number) {
  const root = document.querySelector('.teacher-shell') ?? document.body;
  const parse = (value: string): Rgba | null => {
    const v = value.trim();
    if (!v || v === 'transparent') return [0, 0, 0, 0];
    let m = v.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    m = v.match(/^color\(srgb ([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[ /]+/).filter(Boolean).map(Number);
      return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
    }
    return null;
  };
  const over = (top: Rgba, base: Rgba): Rgba => { const a = top[3]; return [top[0] * a + base[0] * (1 - a), top[1] * a + base[1] * (1 - a), top[2] * a + base[2] * (1 - a), 1]; };
  const behindOf = (el: Element | null): Rgba => {
    const layers: Rgba[] = [];
    for (let n: Element | null = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor) ?? [0, 0, 0, 0];
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let acc: Rgba = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) acc = over(layers[i], acc);
    return acc;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let n: Element | null = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || n.hasAttribute('hidden')) return false;
    }
    return true;
  };
  const all = Array.from(root.querySelectorAll<HTMLElement>(
    'button, [role="button"], [role="tab"], [role="menuitem"], a.teacher-link-button, a[class*="button"], a[class*="btn"], a[class*="primary"], a[class*="secondary"], summary, input[type="button"], input[type="submit"], input[type="file"], label[class*="file"], label[class*="button"], label[class*="upload"]'));
  const cands = only === undefined ? all : all.filter(e => e.getAttribute('data-bc') === String(only));
  const shortSel = (el: HTMLElement) => {
    const cls = Array.from(el.classList).map(c => `.${c}`).join('');
    const parent = el.parentElement;
    const pc = parent && parent !== root ? Array.from(parent.classList).slice(0, 1).map(c => `.${c}`).join('') : '';
    return `${pc ? `${pc} > ` : ''}${el.tagName.toLowerCase()}${cls}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''}`;
  };
  const out: unknown[] = [];
  let counter = only === undefined ? 0 : Number(only);
  for (const el of cands) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    const opacity = Number(s.opacity) || 1;
    const behind0 = behindOf(el.parentElement);
    const own = parse(s.backgroundColor) ?? [0, 0, 0, 0];
    const ps = (() => {
      for (const which of ['::before', '::after']) {
        const q = getComputedStyle(el, which);
        if (q.content === 'none' || q.display === 'none') continue;
        const f = parse(q.backgroundColor);
        const bw = parseFloat(q.borderTopWidth);
        const b = bw > 0 && q.borderTopStyle !== 'none' ? parse(q.borderTopColor) : null;
        if ((f && f[3] > 0) || (b && b[3] > 0)) return { fill: f && f[3] > 0 ? over(f, behind0) : null, border: b && b[3] > 0 ? b : null };
      }
      return null;
    })();
    // A control with no fill of its own whose ::before draws the disc (the "?" help button) is read against that disc.
    const fill0 = own[3] > 0 ? over(own, behind0) : (ps?.fill ?? behind0);
    const fg0 = parse(s.color) ?? [0, 0, 0, 1];
    const fg1 = over(fg0, fill0);
    const mix = (c: Rgba, base: Rgba): Rgba => opacity < 1 ? over([c[0], c[1], c[2], opacity], base) : c;
    const widths = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat);
    const bpx = Math.min(...widths);
    const bcol = parse(s.borderTopColor);
    const bstyle = s.borderTopStyle;
    // hard ring from box-shadow: "rgb(...) 0px 0px 0px 2px" (blur 0, spread >= 1)
    let ring: Rgba | null = null;
    const bs = s.boxShadow;
    if (bs && bs !== 'none') {
      for (const part of bs.split(/,(?![^(]*\))/)) {
        if (/inset/.test(part)) continue;
        const col = part.match(/(rgba?\([^)]+\)|color\([^)]+\))/);
        const nums = part.replace(/(rgba?\([^)]+\)|color\([^)]+\))/, '').trim().split(/\s+/).map(parseFloat);
        if (col && nums.length >= 4 && nums[2] === 0 && nums[3] >= 1) { const c = parse(col[1]); if (c && c[3] > 0) ring = c; }
      }
    }
    const outline = s.outlineStyle !== 'none' ? parse(s.outlineColor) : null;
    const parentFg = parse(getComputedStyle(el.parentElement ?? el).color) ?? [0, 0, 0, 1];
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '').replace(/\s+/g, ' ').trim().slice(0, 48);
    const disabled = (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true';
    const state = disabled ? 'disabled' : el.getAttribute('aria-pressed') === 'true' ? 'pressed' : el.getAttribute('aria-current') ? 'current' : el.classList.contains('is-selected') || el.classList.contains('is-active') || el.getAttribute('aria-selected') === 'true' ? 'selected' : 'default';
    const sig = `${el.tagName}|${Array.from(el.classList).sort().join('.')}|${el.getAttribute('role') ?? ''}|${state}`;
    const hasText = (el.textContent ?? '').trim().length > 0;
    const clipped = hasText && (el.scrollHeight > el.clientHeight + 1 && s.overflowY !== 'visible' || el.scrollWidth > el.clientWidth + 1 && s.overflowX !== 'visible');
    // The element's bounding rect is tagged so the test can find it again for hover and focus probes.
    if (only === undefined) el.setAttribute('data-bc', String(counter++));
    const behind = mix(behind0, behind0);
    const fill = mix(fill0, behind0);
    out.push({
      idx: Number(el.getAttribute('data-bc')), sig, tag: el.tagName.toLowerCase(), selector: shortSel(el), label, cls: el.className?.toString?.() ?? '', state,
      fontPx: parseFloat(s.fontSize), bold: parseInt(s.fontWeight, 10) >= 700, disabled,
      fg: mix(fg1, fill0), fill, behind, parentFg,
      hasOwnFill: own[3] > 0.02,
      borderPx: bstyle === 'none' || bstyle === 'hidden' ? 0 : bpx, border: bcol && bcol[3] > 0 && bstyle !== 'none' ? bcol : null, ring,
      outlinePx: outline ? parseFloat(s.outlineWidth) : 0, outline,
      underlined: /underline/.test(s.textDecorationLine),
      opacity, clipped, box: { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) },
      hasBgImage: s.backgroundImage !== 'none',
      pseudo: ps,
    });
  }
  return out as Measure[];
}
