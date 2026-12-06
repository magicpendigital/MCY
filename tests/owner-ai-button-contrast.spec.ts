import { expect, test, type Page } from '@playwright/test';
import { inDays, installFake, makeState, openAiTab, provider, type FakeState, type Json } from './support/aiOwnerFake';

// Owner report 6/12: on "Cấu hình AI" the buttons had no visible edge at rest (only on hover). This spec walks every surface of
// the AI screen, its dialogs and the AI catalog with the fictional fixtures and checks every visible <button> at rest:
// - a fill that stands out from the surface behind it (>= 3:1) OR a solid/dashed border >= 3:1 against that surface;
// - text >= 4.5:1 against what is behind the text; in-sentence links (ai-link*) must be underlined instead of boxed;
// - the look is owned by our CSS (appearance: none), not the browser's native button, which differs per browser;
// - at least 40 px high (links inside a sentence excepted) and no clipped text (Vietnamese diacritics included).
// UI evidence only (Chromium/Edge): it proves nothing about Safari/iOS rendering or real devices.

const SHOTS = 'test-results/button-contrast';

type Finding = { text: string; problem: string };

async function auditButtons(page: Page, root: string): Promise<Finding[]> {
  return page.evaluate((rootSelector) => {
    type RGBA = [number, number, number, number];
    const parse = (value: string): RGBA => {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return [0, 0, 0, 0];
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3];
      return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
    };
    const lum = (c: RGBA) => {
      const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a: RGBA, b: RGBA) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    // The surface behind an element: its ancestors' backgrounds composited from the page canvas upwards.
    const surfaceOf = (el: Element | null): RGBA => {
      const layers: RGBA[] = [];
      for (let node = el; node; node = node.parentElement) layers.push(parse(getComputedStyle(node).backgroundColor));
      return layers.reverse().reduce((under, top) => (top[3] > 0 ? over(top, under) : under), [255, 255, 255, 1] as RGBA);
    };
    const findings: { text: string; problem: string }[] = [];
    const roots = Array.from(document.querySelectorAll(rootSelector));
    const buttons = new Set<HTMLButtonElement>();
    roots.forEach(r => r.querySelectorAll('button').forEach(b => buttons.add(b as HTMLButtonElement)));
    buttons.forEach(button => {
      const box = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      if (box.width === 0 || box.height === 0 || style.visibility === 'hidden') return;
      const text = (button.textContent || button.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60) || '(no text)';
      const surface = surfaceOf(button.parentElement);
      const fill = over(parse(style.backgroundColor), surface);
      const ink = over(parse(style.color), fill);
      const problems: string[] = [];
      const isLink = /\bai-link/.test(button.className);
      if (style.appearance !== 'none' && style.getPropertyValue('-webkit-appearance') !== 'none') problems.push(`native look (appearance ${style.appearance})`);
      const textRatio = ratio(ink, fill);
      if (textRatio < 4.5) problems.push(`text ${textRatio.toFixed(2)}:1 < 4.5`);
      if (isLink) {
        if (!style.textDecorationLine.includes('underline')) problems.push('in-sentence link without underline');
      } else {
        const fillRatio = ratio(fill, surface);
        const sides = ['Top', 'Right', 'Bottom', 'Left'].map(side => ({
          width: parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)),
          kind: style.getPropertyValue(`border-${side.toLowerCase()}-style`),
          ratio: ratio(over(parse(style.getPropertyValue(`border-${side.toLowerCase()}-color`)), surface), surface),
        }));
        const borderOk = sides.every(s => s.width >= 1 && s.kind !== 'none' && s.kind !== 'hidden' && s.ratio >= 3);
        if (fillRatio < 3 && !borderOk) {
          problems.push(`no visible edge: fill ${fillRatio.toFixed(2)}:1, border ${Math.min(...sides.map(s => s.width ? s.ratio : 1)).toFixed(2)}:1 (${style.borderTopWidth} ${style.borderTopStyle})`);
        }
        if (box.height < 39.5) problems.push(`height ${box.height.toFixed(1)} px < 40`);
      }
      if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) problems.push(`clipped text (${button.scrollWidth}x${button.scrollHeight} in ${button.clientWidth}x${button.clientHeight})`);
      if (problems.length) findings.push({ text, problem: problems.join('; ') });
    });
    return findings;
  }, root);
}

async function expectVisibleButtons(page: Page, root: string, shot: string) {
  await page.mouse.move(1, 1); // "at rest": no hover left over from the last click
  await page.screenshot({ path: `${SHOTS}/${shot}.png`, fullPage: true });
  const count = await page.locator(`${root} button:visible`).count();
  expect(count, `no button found inside ${root}`).toBeGreaterThan(0);
  const findings = await auditButtons(page, root);
  expect(findings.map(f => `"${f.text}": ${f.problem}`), `buttons without a visible boundary/readable text in ${shot}`).toEqual([]);
}

const AI = '.ai-owner, .ai-dialog';

function geminiState(mode: 'none' | 'paid' | 'expired'): FakeState {
  const state = makeState();
  if (mode === 'expired') {
    state.providers = [provider('openrouter'), provider('anthropic'), provider('gemini', { privacy: true, mode: 'none', freeTierExpiresAt: inDays(-1), freeTierExpired: true })];
  } else {
    state.providers = [provider('openrouter'), provider('anthropic'), provider('gemini', { privacy: true, mode })];
  }
  return state;
}

const openSection = (page: Page, name: RegExp) => page.locator('.ai-nav').getByRole('button', { name }).click();

test('overview: every button on the budget page has a visible edge and readable text', async ({ page }) => {
  await installFake(page, makeState());
  await openAiTab(page);
  await expectVisibleButtons(page, AI, 'overview');
});

test('order section: confirm/withdraw actions, arrows and add buttons are visible at rest', async ({ page }) => {
  await installFake(page, geminiState('none'));
  await openAiTab(page);
  await openSection(page, /Thứ tự cổng và model/);
  await expect(page.getByRole('button', { name: 'Đọc và xác nhận…' })).toBeVisible();
  await expectVisibleButtons(page, AI, 'order-gemini-unconfirmed');
});

test('order section with Gemini paid: "Rút xác nhận" is a visible button', async ({ page }) => {
  await installFake(page, geminiState('paid'));
  await openAiTab(page);
  await openSection(page, /Thứ tự cổng và model/);
  await expect(page.getByRole('button', { name: 'Rút xác nhận' }).first()).toBeVisible();
  await expectVisibleButtons(page, AI, 'order-gemini-paid');
});

test('expired Gemini trial: "Xác nhận gói trả phí…" stands out on the red notice', async ({ page }) => {
  await installFake(page, geminiState('expired'));
  await openAiTab(page);
  await openSection(page, /Thứ tự cổng và model/);
  await expect(page.getByRole('button', { name: 'Xác nhận gói trả phí…' }).first()).toBeVisible();
  await expectVisibleButtons(page, AI, 'order-gemini-expired');
});

test('failover section buttons are visible', async ({ page }) => {
  await installFake(page, makeState());
  await openAiTab(page);
  await openSection(page, /Khi lỗi thì sao/);
  await expectVisibleButtons(page, AI, 'failover');
});

test('dialogs: ack, withdraw, price, add model and no-cap actions (Giữ / Huỷ / Xác nhận) are visible', async ({ page }) => {
  await installFake(page, geminiState('paid'));
  await openAiTab(page);
  // No-cap dialog from the overview.
  await page.getByRole('radio', { name: /Không đặt trần/ }).click();
  const noCap = page.getByRole('dialog', { name: 'Bỏ trần chi mỗi ngày?' });
  await expect(noCap).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-no-cap');
  await page.keyboard.press('Escape');

  await openSection(page, /Thứ tự cổng và model/);
  await page.getByRole('button', { name: 'Rút xác nhận' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-withdraw');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Sửa giá' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-price');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '+ Thêm model…' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-add-model');
  await page.keyboard.press('Escape');
});

test('ack dialog: the confirm button is visibly off until ticked, and visible after', async ({ page }) => {
  await installFake(page, geminiState('none'));
  await openAiTab(page);
  await openSection(page, /Thứ tự cổng và model/);
  await page.getByRole('button', { name: 'Đọc và xác nhận…' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-ack');
  for (const box of await dialog.getByRole('checkbox').all()) await box.check();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-ack-ticked');
});

test('360 px wide: order section buttons keep their edge and their Vietnamese text is not clipped', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await installFake(page, geminiState('none'));
  await openAiTab(page);
  await openSection(page, /Thứ tự cổng và model/);
  await expectVisibleButtons(page, AI, 'order-360');
  await page.getByRole('button', { name: 'Đọc và xác nhận…' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'dialog-ack-360');
});

// The AI catalog (board AI10) with a fictional, read-only catalog.
function catalogState(): FakeState {
  const lessons = [{ item_id: 'les-breath', kind: 'video_lesson', title: 'Thở chậm buổi sáng', seq: 1, approved_seq: 1, status: 'draft' }];
  const chutSequences = [{ id: 'chut-neck-shoulders', version: 'b'.repeat(64), durationSeconds: 117 }];
  return makeState({ override: (body: Json) => {
    switch (body.action) {
      case 'read_ai_catalog': return { status: 200, body: { rows: [], truncated: false, events: [], chutSequences } };
      case 'list_content': return { status: 200, body: { items: lessons } };
      case 'read_tracking': return { status: 200, body: { items: lessons.map(l => ({ item_id: l.item_id, shown_seq: 1, on_app: true, courses: [] })) } };
      case 'read_content': return { status: 200, body: { version: { payload: { durationLabel: '1:57' } } } };
    }
    return undefined;
  } });
}

test('AI catalog: filters, switches, edit and dialog buttons are visible', async ({ page }) => {
  await installFake(page, catalogState());
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Duyệt nội dung', exact: true }).click();
  await page.getByRole('button', { name: 'Cho AI chọn', exact: true }).click();
  await expect(page.locator('.aic').first()).toBeVisible();
  await expectVisibleButtons(page, '.aic', 'catalog-empty');
  await page.getByRole('button', { name: /Xem 1 chuỗi Chút|Xem \d+ chuỗi Chút/ }).click();
  await expectVisibleButtons(page, '.aic', 'catalog-list');
  await page.getByRole('switch').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectVisibleButtons(page, '.ai-dialog', 'catalog-label-dialog');
});
