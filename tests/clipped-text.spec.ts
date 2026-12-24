import { expect, test, type Page } from "@playwright/test";
import { readingUnitCandidates } from "../supabase/functions/_shared/readingUnitCandidates";
import { projectUnit } from "../supabase/functions/_shared/readingPublication";
import { installLearner, makeNotify } from "./support/notificationsFake";

// U3 (board D1-5, Owner approved 24/12/2026): four places where text was cut or covered. Each is measured at the four widths
// named on the board. Fictional data on the isolated .invalid backend; Chromium only, not evidence for a real iPhone.
const WIDTHS = [320, 360, 390, 430];

async function openHome(page: Page) {
  await page.goto("/?mode=web");
  const start = page.getByRole("button", { name: "Trải nghiệm thử" });
  await expect(start.or(page.getByTestId("chut-card"))).toBeVisible({ timeout: 30_000 });
  if (await start.isVisible()) await start.click();
  await expect(page.getByTestId("chut-card")).toBeVisible();
}
const nav = (page: Page, name: string) => page.locator(".mcy-bottom-nav").last().getByRole("button", { name, exact: true }).click();

/** The header title now on screen: its line box must hold descenders (g, y) and marks below the letters (dấu nặng). */
async function headerTitle(page: Page, text: string) {
  const title = page.locator(".flow-fixed-header .mcy-header-title").filter({ hasText: text }).last();
  await expect(title).toBeVisible();
  const box = await title.evaluate(node => ({
    scroll: node.scrollHeight, client: node.clientHeight, wide: node.scrollWidth - node.clientWidth,
    font: parseFloat(getComputedStyle(node).fontSize), header: node.closest(".mcy-header")!.getBoundingClientRect().height,
  }));
  expect(box.scroll, `"${text}" is cut at the bottom`).toBeLessThanOrEqual(box.client);
  expect(box.client, `"${text}" has no room for marks and tails`).toBeGreaterThanOrEqual(box.font * 1.3);
  expect(box.wide, `"${text}" is cut at the end`).toBeLessThanOrEqual(0);
  expect(box.header).toBe(55);
}

for (const width of WIDTHS) {
  test(`${width} px: header titles keep their descenders, header stays 55 px (D1-5.1)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openHome(page);
    await headerTitle(page, "Một chút yoga");
    await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
    await headerTitle(page, "Check-in hôm nay");
    await page.getByRole("button", { name: "Quay lại" }).click();
    await nav(page, "Cá nhân");
    await page.getByRole("button", { name: /Quyền riêng tư và đồng ý/ }).click();
    await headerTitle(page, "Quyền riêng tư");
  });

  test(`${width} px: the bell never covers the greeting (D1-5.2)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await installLearner(page, makeNotify());
    // Fictional names; several lengths, so at least one line would reach the bell at every width.
    for (const name of ["Học viên Mẫu", "Mẫu An", "Nguyễn Thị Minh Khánh Phương Thảo"]) {
      await page.route("**/rest/v1/profiles*", route => route.request().method() === "GET"
        ? route.fulfill({ json: { user_id: "77777777-7777-4777-8777-777777777777", display_name: name, locale: "vi-VN", timezone: "Asia/Ho_Chi_Minh", body_display_preference: "feminine", created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z" } })
        : route.fallback());
      await page.goto("/?mode=web");
      await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: "Cá nhân", exact: true }).click();
      const bell = page.getByTestId("notification-bell");
      await expect(bell).toBeVisible({ timeout: 30_000 });
      const heading = page.locator(".mcy-account-home h1");
      await expect(heading).toHaveText(`Chào, ${name}.`);
      const covered = await page.evaluate(() => {
        const bell = document.querySelector("[data-testid='notification-bell']")!.getBoundingClientRect();
        const page = document.querySelector(".mcy-account-home")!;
        const hits: string[] = [];
        for (const node of Array.from(page.querySelectorAll("h1, .mcy-eyebrow"))) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const line of Array.from(range.getClientRects())) {
            if (line.right > bell.left && line.left < bell.right && line.bottom > bell.top && line.top < bell.bottom) hits.push(node.textContent ?? "");
          }
        }
        return hits;
      });
      expect(covered, `text under the bell for "${name}"`).toEqual([]);
    }
  });

  test(`${width} px: the reading footer is opaque and the stop note scrolls clear of it (D1-5.3)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const projected = projectUnit(readingUnitCandidates.find(c => c.id === "reading-cobra")!);
    if (!projected.ok) throw new Error("fixture unit must project");
    const unit = { ...projected.unit, steps: projected.unit.steps.map(step => ({ ...step, images: [] })) };
    const base = "https://mcy-playwright.invalid/storage/v1/object/public/reading-published";
    await page.route("https://mcy-playwright.invalid/**", route => route.fulfill({ status: 404, json: { error: "unexpected" } }));
    await page.route(`${base}/manifest.json`, route => route.fulfill({ json: { v: 1, generatedAt: "2026-11-02T00:00:00.000Z", units: [{ id: unit.id, version: unit.version, title: unit.title, steps: unit.steps.length, images: "none", imageHashes: [], path: `units/${unit.id}/${unit.version}.json` }] } }));
    await page.route(`${base}/units/${unit.id}/${unit.version}.json`, route => route.fulfill({ json: unit }));
    await openHome(page);
    await nav(page, "Khám phá");
    await page.getByTestId("reading-entry").getByRole("button", { name: new RegExp(unit.title.slice(0, 12)) }).click({ timeout: 30_000 });
    await page.locator('[data-testid="flow-fixed-footer"]').getByRole("button", { name: /Bắt đầu/ }).click();
    const stop = page.locator(".mcy-rl-extra-stop");
    await expect(stop).toBeVisible();
    const look = await page.locator(".mcy-rl-footer").last().evaluate(node => {
      const slot = node.closest("[data-testid='flow-fixed-footer']")!.getBoundingClientRect(), box = node.getBoundingClientRect();
      const color = getComputedStyle(node).backgroundColor;
      const clip = Array.from(node.querySelectorAll("button")).some(button => button.scrollHeight > button.clientHeight + 1 || button.getBoundingClientRect().bottom > box.bottom);
      return { color, filled: Math.abs(slot.height - box.height) <= 1 && Math.abs(slot.bottom - box.bottom) <= 1, clip };
    });
    expect(look.color, "a see-through footer lets the stop note show under the buttons").toMatch(/^rgb\(/);
    expect(look.filled, "the footer surface must fill its slot").toBe(true);
    expect(look.clip).toBe(false);
    await page.locator("[data-testid='flow-current'] .mobile-scroll").evaluate(node => { node.scrollTop = node.scrollHeight; });
    const gap = await stop.evaluate(node => document.querySelector("[data-testid='flow-fixed-footer'] .mcy-rl-footer")!.getBoundingClientRect().top - node.getBoundingClientRect().bottom);
    expect(gap, "scrolled to the end, the whole stop note is above the footer").toBeGreaterThanOrEqual(0);
  });

  test(`${width} px: the device-only note sits below the status box (D1-5.4)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openHome(page);
    await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
    await page.locator(".mcy-region-list button").first().click();
    await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
    await page.getByRole("button", { name: "Lưu vùng này" }).click();
    const note = page.getByTestId("guest-save-note");
    await expect(note).toBeVisible();
    const gap = await note.evaluate(node => node.getBoundingClientRect().top - document.querySelector(".mcy-body-status-actions")!.getBoundingClientRect().bottom);
    expect(gap, "the note may not ride on the frame of the status box").toBeGreaterThanOrEqual(8);
  });
}
