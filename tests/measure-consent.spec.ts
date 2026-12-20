import { expect, test, type Page } from "@playwright/test";
import { MEASURE_COPY_VERSION, viMeasure } from "../src/i18n/measure";

// P1-1 anonymous consented measurement, learner side (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md, B3/B4) against
// a fictional mcy-measure on the isolated .invalid backend. The build gate R0 (MEASURE_OFFER_OPEN) is closed in code, so the
// spec opens it through the dev-only localStorage switch. UI evidence only: it proves nothing about the real Edge, the
// server switch, the database or a device.
const origin = "https://mcy-playwright.invalid";
const endpoint = `${origin}/functions/v1/mcy-measure`;
type Body = { v: number; action: "events" | "forget"; install_id: string; consent_version?: string; events?: { id: string; name: string }[] };

async function guest(page: Page, { offer = true } = {}) {
  const bodies: Body[] = [];
  const unexpected: string[] = [];
  await page.addInitScript(({ offer }) => {
    localStorage.setItem("mcy.welcomeSeen.v1", "1");
    if (offer) localStorage.setItem("mcy.measure.devOffer", "1");
    else localStorage.removeItem("mcy.measure.devOffer");
  }, { offer });
  await page.route("https://*.supabase.co/**", route => { unexpected.push("forbidden-staging-host"); return route.abort("blockedbyclient"); });
  await page.route(origin + "/**", async route => {
    const request = route.request();
    if (request.url() === endpoint) {
      expect(request.headers().authorization).toBeUndefined();
      const body = request.postDataJSON() as Body;
      bodies.push(body);
      if (body.action === "forget") return route.fulfill({ json: { ok: true } });
      return route.fulfill({ json: { ok: true, collecting: true, accepted: body.events?.length ?? 0, duplicates: 0 } });
    }
    const pathname = new URL(request.url()).pathname;
    if (pathname.endsWith("/content-published/manifest.json")) return route.fulfill({ status: 404, body: "" });
    if (pathname.endsWith("/functions/v1/learner-practice")) return route.fulfill({ json: { result: { entries: [] } } });
    if (pathname.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    return route.fulfill({ status: 404, json: { error: "not_in_fixture" } });
  });
  return { bodies, unexpected };
}

const current = (page: Page) => page.locator("[data-testid=flow-current][data-flow-current=true]");

async function openToday(page: Page) {
  await page.goto("/?mode=web");
  await expect(current(page).getByTestId("chut-card")).toBeVisible();
}

async function openPrivacy(page: Page) {
  await page.locator(".flow-fixed-footer").getByRole("button", { name: "Cá nhân", exact: true }).click();
  await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
  await expect(page.getByTestId("measure-privacy")).toBeVisible();
}

test.describe("anonymous measurement consent", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("build gate closed: no row, no sheet, no call", async ({ page }) => {
    const { bodies, unexpected } = await guest(page, { offer: false });
    await openToday(page);
    await page.locator(".flow-fixed-footer").getByRole("button", { name: "Cá nhân", exact: true }).click();
    await page.getByRole("button", { name: /Quyền riêng tư/ }).click();
    await expect(page.getByRole("heading", { name: "Mỗi mục đích có phạm vi riêng." })).toBeVisible();
    await expect(page.getByTestId("measure-privacy")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(bodies).toEqual([]);
    expect(unexpected).toEqual([]);
  });

  test("nothing before consent; agreeing sends app_open; opting out sends only forget and nothing after", async ({ page }) => {
    const { bodies, unexpected } = await guest(page);
    await openToday(page);
    await openPrivacy(page);
    await page.waitForTimeout(500);
    expect(bodies, "no call before consent").toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("mcy.measure.v1"))).toBeNull();

    const row = page.getByTestId("measure-privacy");
    const toggle = row.getByTestId("measure-switch");
    await expect(toggle).toHaveAttribute("role", "switch");
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(row.getByTestId("measure-off-body")).toContainText("Chưa có gì được gửi từ máy này");
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await toggle.click();

    // The consent sheet at 375 px: visible, inside the viewport, two equal 44 px+ choices.
    const sheet = page.getByTestId("measure-privacy-sheet");
    await expect(sheet).toBeVisible();
    const agree = sheet.getByTestId("measure-agree");
    const decline = sheet.getByTestId("measure-decline");
    await expect(agree).toBeVisible();
    await expect(decline).toBeVisible();
    for (const button of [agree, decline]) {
      const rect = await button.boundingBox();
      expect(rect).not.toBeNull();
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(375 + 1);
    }
    // Every consent string on screen is the i18n source word for word (measurement-review-0.2, Phương án A), the five counts are
    // a real list, "Để sau" is not smaller than "Đồng ý", and the policy link is a 44 px target.
    await expect(page.getByRole("dialog").getByRole("heading", { name: viMeasure["measure.sheet.title"] })).toBeVisible();
    const copies = await sheet.locator("[data-copy]").evaluateAll(nodes => nodes.map(node => [node.getAttribute("data-copy"), node.textContent]));
    expect(copies.length).toBe(Object.keys(viMeasure).filter(key => key.startsWith("measure.sheet.") && key !== "measure.sheet.title").length);
    for (const [key, text] of copies) expect(text, String(key)).toBe(viMeasure[key as keyof typeof viMeasure]);
    await expect(sheet.locator("ul > li")).toHaveCount(5);
    await expect(sheet.getByRole("list")).toBeVisible();
    const agreeBox = await agree.boundingBox();
    const declineBox = await decline.boundingBox();
    expect(declineBox!.width).toBeGreaterThanOrEqual(agreeBox!.width - 0.5);
    expect(declineBox!.height).toBeGreaterThanOrEqual(agreeBox!.height - 0.5);
    const link = sheet.getByTestId("measure-policy-link");
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(link).toHaveAttribute("href", /\/privacy\.html$/);
    await agree.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/screenshots/measure/consent-sheet-375.png", animations: "disabled" });
    expect(bodies).toEqual([]);

    await agree.click();
    await expect.poll(() => bodies.length).toBe(1);
    const first = bodies[0];
    expect(first.action).toBe("events");
    expect(first.consent_version).toBe(MEASURE_COPY_VERSION);
    expect(first.events?.map(event => event.name)).toEqual(["app_open"]);
    for (const event of first.events ?? []) expect(Object.keys(event).sort()).toEqual(["id", "name"]);
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(row.getByTestId("measure-on-meta")).toBeVisible();
    await expect(sheet).toBeHidden();
    await row.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/screenshots/measure/privacy-on-375.png", animations: "disabled" });

    // Opt out: confirm, then exactly one forget for the same id; the id is gone from the device.
    await row.getByTestId("measure-delete").click();
    await expect(row.getByRole("alertdialog")).toBeVisible();
    await row.getByTestId("measure-confirm-yes").click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toEqual({ v: 1, action: "forget", install_id: first.install_id });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    // After turning off, "nothing has been sent" would be false: the deleted note and a different true sentence instead.
    await expect(row.getByTestId("measure-forgotten")).toBeVisible();
    await expect(row.getByTestId("measure-off-body")).toBeVisible();
    await expect(row).not.toContainText("Chưa có gì được gửi");
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("mcy.measure.v1") ?? "null"));
    expect(saved.installId).toBeNull();
    expect(saved.queue).toEqual([]);

    // After opting out: a new app open and the check-in screen send nothing.
    await page.reload();
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
    await current(page).getByRole("button", { name: /Ghi nhận hôm nay|Bắt đầu check-in/ }).click();
    await page.waitForTimeout(800);
    expect(bodies.length, "no call after opt-out").toBe(2);
    expect(unexpected).toEqual([]);
  });

  test("declining stores only the answer and sends nothing, also after a reload", async ({ page }) => {
    const { bodies, unexpected } = await guest(page);
    await openToday(page);
    await openPrivacy(page);
    await page.getByTestId("measure-switch").click();
    await page.getByTestId("measure-privacy-sheet").getByTestId("measure-decline").click();
    await expect(page.getByTestId("measure-privacy-sheet")).toBeHidden();
    await page.reload();
    await expect(current(page).getByTestId("chut-card")).toBeVisible();
    await page.waitForTimeout(800);
    expect(bodies).toEqual([]);
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("mcy.measure.v1") ?? "null"));
    expect(saved?.installId ?? null).toBeNull();
    expect(unexpected).toEqual([]);
  });
});
