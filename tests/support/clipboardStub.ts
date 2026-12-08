// Clipboard stubs for the Owner "Chép email" specs (plans/active/2026-12-09-owner-copy-contact.md). Three browsers:
//  * 'item'   : ClipboardItem exists (Chromium, Safari incl. iOS 15): navigator.clipboard.write receives a ClipboardItem whose
//               text/plain is still a pending promise when write is called (the write starts inside the click), then the email.
//  * 'text'   : no ClipboardItem (older engines): navigator.clipboard.writeText after the server answered.
//  * 'refuse' : both write and writeText throw NotAllowedError, like Safari after a lost gesture: the screen shows the email as
//               selectable text.
// window.__copied holds the texts that reached the clipboard, window.__paths which API wrote them, and window.__early whether
// the Blob promise was still pending when write() was called.
import type { Page } from '@playwright/test';

export type ClipboardMode = 'item' | 'text' | 'refuse';

type Store = { __copied: string[]; __paths: string[]; __early: boolean[] };

export async function stubClipboard(page: Page, mode: ClipboardMode = 'item') {
  await page.addInitScript(value => {
    const w = window as unknown as Store & { ClipboardItem?: unknown };
    w.__copied = []; w.__paths = []; w.__early = [];
    const refuse = async () => { throw new Error('NotAllowedError'); };
    if (value === 'text') delete w.ClipboardItem;
    const write = value === 'refuse' ? refuse : async (items: ClipboardItem[]) => {
      const pending = items[0].getType('text/plain');
      let settled = false;
      pending.then(() => { settled = true; }, () => { settled = true; });
      await Promise.resolve(); await Promise.resolve();
      w.__early.push(!settled);
      const text = await (await pending).text();
      w.__copied.push(text); w.__paths.push('write');
    };
    const writeText = value === 'refuse' ? refuse : async (text: string) => { w.__copied.push(text); w.__paths.push('writeText'); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write, writeText } });
  }, mode);
}

export const clipboardLog = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Store;
  return { copied: w.__copied, paths: w.__paths, early: w.__early };
});
