import { expect, test, type Locator, type Page } from "@playwright/test";
import { bodyRegionCodes, decodeBodyRegionCode, removeBodyObservation, replaceBodyObservation } from "../src/bodyRegions";
import { CONSENT_POLICY_VERSIONS, emptyConsentState, toCheckinObservationRpcPayload } from "../src/backend/learnerData";
import { shouldInitializeAuthOnLaunch } from "../src/backend/authStartup";
import { containsDirectIdentifiers } from "../supabase/functions/_shared/aiPrivacy";
import { readOpenRouterModels } from "../supabase/functions/_shared/openRouter";
import { readBoundedJson, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest";
import { makeState as makeAiOwnerState } from "./support/aiOwnerFake";
import { answerStaffMfaOff, isStaffMfaRead } from "./support/staffMfaOff";
import { MAX_HANDLED_NATIVE_AUTH_URLS, MAX_NATIVE_AUTH_CALLBACK_URL_LENGTH, nativeAuthCodeFromCallback, rememberNativeAuthUrl } from "../src/backend/nativeAuth";

test("Supabase auth startup preserves native links, callbacks and existing sessions", () => {
  const base = {
    isNativePlatform: false,
    pathname: "/",
    search: "",
    hash: "",
    storageKey: "sb-mcy-playwright-auth-token",
    storageKeys: [] as string[],
  };
  expect(shouldInitializeAuthOnLaunch(base)).toBe(false);
  expect(shouldInitializeAuthOnLaunch({ ...base, isNativePlatform: true })).toBe(true);
  expect(shouldInitializeAuthOnLaunch({ ...base, pathname: "/auth/callback" })).toBe(true);
  expect(shouldInitializeAuthOnLaunch({ ...base, search: "?code=pkce-code" })).toBe(true);
  expect(shouldInitializeAuthOnLaunch({ ...base, hash: "#access_token=legacy-session" })).toBe(true);
  expect(shouldInitializeAuthOnLaunch({ ...base, storageKeys: ["sb-mcy-playwright-auth-token"] })).toBe(true);
  expect(shouldInitializeAuthOnLaunch({ ...base, storageKeys: ["sb-another-project-auth-token"] })).toBe(false);
  expect(shouldInitializeAuthOnLaunch({ ...base, storageKeys: null })).toBe(true);
});

test("first-time guest defers the Supabase SDK until account authentication is requested", async ({ page }) => {
  const scriptRequests = new Set<string>();
  const authRequests: string[] = [];
  page.on("request", request => {
    if (request.resourceType() === "script") scriptRequests.add(request.url());
  });
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const requestUrl = new URL(route.request().url());
    authRequests.push(`${route.request().method()} ${requestUrl.pathname}`);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message_id: "fictional-auth-message" }),
    });
  });

  await page.goto("/?mode=web");
  await expect(page.getByRole("button", { name: "Tạo tài khoản" })).toBeVisible();
  const initialScriptRequests = new Set(scriptRequests);
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await page.getByLabel("Địa chỉ email").fill("learner@example.test");
  await page.getByRole("button", { name: "Gửi mã xác minh" }).click();
  await expect.poll(() => authRequests.some(request => request.endsWith("/auth/v1/otp"))).toBe(true);
  await expect.poll(() => [...scriptRequests].some(url => !initialScriptRequests.has(url))).toBe(true);
});

test("a persisted learner session still hydrates before consent routing", async ({ page }) => {
  const userId = "22222222-2222-4222-8222-222222222222";
  const session = {
    access_token: "fictional-learner-session-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "fictional-learner-refresh-token",
    user: {
      id: userId,
      aud: "authenticated",
      role: "authenticated",
      email: "learner@example.test",
      email_confirmed_at: "2026-09-01T00:00:00.000Z",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      identities: [],
      created_at: "2026-09-01T00:00:00.000Z",
      updated_at: "2026-09-01T00:00:00.000Z",
    },
  };
  await page.addInitScript(value => {
    localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value));
  }, session);

  const authenticatedReads: Array<{ path: string; authorization: string | undefined }> = [];
  await page.route("https://mcy-playwright.invalid/**", async route => {
    const requestUrl = new URL(route.request().url());
    authenticatedReads.push({
      path: requestUrl.pathname,
      authorization: route.request().headers().authorization,
    });
    if (requestUrl.pathname === "/rest/v1/profiles") {
      await route.fulfill({ json: {
        user_id: userId,
        display_name: "Fixture Learner",
        locale: "vi-VN",
        timezone: "Asia/Ho_Chi_Minh",
        body_display_preference: "feminine",
      } });
      return;
    }
    if (requestUrl.pathname === "/rest/v1/rpc/get_my_consent_state") {
      await route.fulfill({ json: {
        terms: false,
        privacy: false,
        wellbeing_data: false,
        ai_processing: false,
        teacher_sharing: false,
        notifications: false,
        marketing: false,
      } });
      return;
    }
    if (requestUrl.pathname === "/rest/v1/rpc/get_my_consent_policy_versions") {
      await route.fulfill({ json: {} });
      return;
    }
    await route.fulfill({ json: [] });
  });

  await page.goto("/?mode=web");
  await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
  const profileRead = authenticatedReads.find(request => request.path === "/rest/v1/profiles");
  expect(profileRead?.authorization).toBe("Bearer fictional-learner-session-token");
});

test("native auth accepts only a pending PKCE code on the exact app callback", () => {
  const now = 1_790_700_000_000;
  const expected = "motchutyoga://auth/callback";
  expect(nativeAuthCodeFromCallback(`${expected}?code=valid-code`, expected, String(now), now)).toBe("valid-code");
  expect(nativeAuthCodeFromCallback(`${expected}#access_token=attacker&refresh_token=token`, expected, String(now), now)).toBeNull();
  expect(nativeAuthCodeFromCallback("motchutyoga://other/callback?code=valid-code", expected, String(now), now)).toBeNull();
  expect(nativeAuthCodeFromCallback(`${expected}?code=valid-code`, expected, String(now - 16 * 60_000), now)).toBeNull();
  expect(nativeAuthCodeFromCallback(`${expected}?code=valid-code`, expected, null, now)).toBeNull();
});

test("native auth callback de-duplication rejects oversized URLs and bounds retained entries", () => {
  const handled = new Set<string>();
  expect(rememberNativeAuthUrl(handled, "")).toBe(false);
  expect(rememberNativeAuthUrl(handled, "x".repeat(MAX_NATIVE_AUTH_CALLBACK_URL_LENGTH + 1))).toBe(false);
  expect(handled.size).toBe(0);
  expect(rememberNativeAuthUrl(handled, "motchutyoga://auth/callback?code=first")).toBe(true);
  expect(rememberNativeAuthUrl(handled, "motchutyoga://auth/callback?code=first")).toBe(false);

  for (let index = 0; index < MAX_HANDLED_NATIVE_AUTH_URLS + 4; index += 1) {
    expect(rememberNativeAuthUrl(handled, `motchutyoga://auth/callback?code=${index}`)).toBe(true);
    expect(handled.size).toBeLessThanOrEqual(MAX_HANDLED_NATIVE_AUTH_URLS);
  }
  expect(handled.size).toBe(MAX_HANDLED_NATIVE_AUTH_URLS);
  expect(handled.has("motchutyoga://auth/callback?code=first")).toBe(false);
});

test("AI request privacy guard detects common direct identifiers without blocking ordinary preferences", () => {
  expect(containsDirectIdentifiers("Mình tên là Nguyễn An và muốn tập chậm." )).toBe(true);
  expect(containsDirectIdentifiers("Tôi là Minh An, muốn tập chậm." )).toBe(true);
  expect(containsDirectIdentifiers("Tôi là nguyễn văn an, muốn tập chậm." )).toBe(true);
  expect(containsDirectIdentifiers("My name is Minh An." )).toBe(true);
  expect(containsDirectIdentifiers("My full name is Alice Smith." )).toBe(true);
  expect(containsDirectIdentifiers("My name's Alex Rivera." )).toBe(true);
  expect(containsDirectIdentifiers("Liên hệ mình ở my.name@example.com." )).toBe(true);
  expect(containsDirectIdentifiers("Số của mình là +84 912 345 678." )).toBe(true);
  expect(containsDirectIdentifiers("I live at 12 Nguyễn Trãi." )).toBe(true);
  expect(containsDirectIdentifiers("Mình ở số 12 đường Nguyễn Trãi." )).toBe(true);
  expect(containsDirectIdentifiers("12 Nguyễn Trãi, Quận 1" )).toBe(true);
  expect(containsDirectIdentifiers("My address is 12A Baker Street" )).toBe(true);
  expect(containsDirectIdentifiers("42 Main Street, Springfield, IL 62704" )).toBe(true);
  expect(containsDirectIdentifiers("I'm alex rivera, and I prefer a slower pace" )).toBe(true);
  expect(containsDirectIdentifiers("Mình có 10 phút, muốn nhịp chậm và ít lời." )).toBe(false);
  expect(containsDirectIdentifiers("Tôi là người mới, muốn tập chậm." )).toBe(false);
  expect(containsDirectIdentifiers("I have 10 minutes and want a gentle shoulder practice." )).toBe(false);
  expect(containsDirectIdentifiers("Mình tập 12 phút cho lưng." )).toBe(false);
  expect(containsDirectIdentifiers("I'm feeling sore today and would like a gentle stretch." )).toBe(false);
  expect(containsDirectIdentifiers("I'm very stiff after sitting at work." )).toBe(false);
});

test("OpenRouter model catalog authenticates server-side and filters unsupported models", async () => {
  let receivedAuthorization = "";
  const models = await readOpenRouterModels("test-only-server-key", async (_input, init) => {
    receivedAuthorization = new Headers(init?.headers).get("Authorization") ?? "";
    return new Response(JSON.stringify({ data: [
      {
        id: "provider/model-text",
        name: "Text model",
        supported_parameters: ["response_format", "structured_outputs", "temperature", "max_tokens"],
        architecture: { input_modalities: ["text"], output_modalities: ["text"] },
        pricing: { prompt: "0.000001", completion: "0.000002" },
      },
      {
        id: "provider/model-image",
        architecture: { input_modalities: ["image"], output_modalities: ["image"] },
        pricing: { prompt: "0", completion: "0" },
      },
      {
        id: "provider/model-unpriced",
        supported_parameters: ["response_format"],
        architecture: { input_modalities: ["text"], output_modalities: ["text"] },
      },
    ] }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  expect(receivedAuthorization).toBe("Bearer test-only-server-key");
  expect(models).toEqual([{
    id: "provider/model-text",
    name: "Text model",
    provider: "provider",
    inputCostPerToken: "0.000001",
    outputCostPerToken: "0.000002",
  }]);
});

test("bounded JSON reader rejects oversized bodies before parsing", async () => {
  const valid = await readBoundedJson(new Request("https://local.test", { method: "POST", body: JSON.stringify({ message: "slow pace" }) }), 64);
  expect(valid).toEqual({ message: "slow pace" });
  await expect(readBoundedJson(new Request("https://local.test", { method: "POST", body: "x".repeat(100) }), 32)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
});

test("body-region contract keeps locale-neutral regions, sides and bilateral edits distinct", () => {
  expect(bodyRegionCodes("elbow", "left")).toEqual(["elbow_left"]);
  expect(bodyRegionCodes("knee", "both")).toEqual(["knee_left", "knee_right"]);
  expect(bodyRegionCodes("foot", "unspecified")).toEqual(["foot_unspecified"]);
  expect(decodeBodyRegionCode("forearm_wrist_right")).toEqual({ region: "forearm_wrist", side: "right" });
  expect(decodeBodyRegionCode("shoulder_left")).toEqual({ region: "shoulder", side: "left" });
  // Owner request 2026-11-02: Mông (glute) is a paired trunk region with its own stable codes.
  expect(bodyRegionCodes("glute", "both")).toEqual(["glute_left", "glute_right"]);
  expect(decodeBodyRegionCode("glute_unspecified")).toEqual({ region: "glute", side: "unspecified" });

  const left = { region: "elbow", side: "left", level: "Moderate" } as const;
  const right = { region: "elbow", side: "right", level: "Mild" } as const;
  const both = { region: "elbow", side: "both", level: "Mild" } as const;
  const paired = replaceBodyObservation([left], right, "right");
  expect(paired).toEqual([left, right]);
  expect(replaceBodyObservation(paired, both, "left")).toEqual([both]);
  expect(removeBodyObservation(paired, "elbow", "left")).toEqual([right]);
  expect(bodyRegionCodes("upper_back", "unspecified")).toEqual(["upper_back"]);
  expect(toCheckinObservationRpcPayload([{
    regionCode: "elbow_left",
    state: "discomfort",
    level: 2,
    note: "typing",
  }])).toEqual([{
    region_code: "elbow_left",
    state: "discomfort",
    level: 2,
    note: "typing",
  }]);
});

async function activate(target: Locator, touch: boolean) {
  if (touch) await target.tap();
  else await target.click();
}

async function openGuestCheckin(page: Page, touch = false, locale: "vi-VN" | "en-US" = "vi-VN") {
  await activate(page.locator(".mcy-welcome-bottom .mcy-action"), touch);
  // A guest now lands on Hôm nay first; check-in is the optional second choice there.
  await activate(page.getByRole("button", { name: "Bắt đầu check-in", exact: true }), touch);
  await expect(page.getByRole("heading", { name: locale === "en-US" ? "How does your body feel today?" : "Hôm nay, cơ thể bạn cảm thấy thế nào?" })).toBeVisible();
  // Sub-screens show their own title; check-in has an English title in the preview.
  if (locale === "en-US") await expect(page.locator(".mcy-header-title")).toHaveText("Today's check-in");
}

for (const device of ["iphone", "pixel-10"] as const) {
  test(`${device} review preserves check-in, safe-area footer and guest lesson flow`, async ({ page }) => {
    // This multi-route device-frame path includes several animated transitions and an embed.
    test.setTimeout(35_000);
    await page.goto(`/?mode=review&device=${device}`);
    await expect(page.locator("[data-testid=phone-frame]")).toHaveAttribute("data-device", device);
    if (device === "pixel-10") await expect(page.locator("[data-testid=device-camera]")).toBeVisible();
    await openGuestCheckin(page);

    const footerBox = await page.locator(".mcy-checkin-footer").evaluate((footer) => {
      const screen = footer.closest("[data-testid=device-screen]")!;
      const appViewport = footer.closest("[data-testid=mobile-app-viewport]")!;
      const fixedFooter = footer.parentElement!;
      const footerRect = footer.getBoundingClientRect();
      const screenRect = screen.getBoundingClientRect();
      const actionRect = footer.querySelector(".mcy-action")!.getBoundingClientRect();
      const fixedBottom = Number.parseFloat(getComputedStyle(fixedFooter).bottom) || 0;
      return {
        leftInset: actionRect.left - screenRect.left,
        rightInset: screenRect.right - actionRect.right,
        bottom: footerRect.bottom,
        expectedBottom: appViewport.getBoundingClientRect().bottom - fixedBottom,
        background: getComputedStyle(footer).backgroundColor,
        safeAreaFill: {
          content: getComputedStyle(fixedFooter, "::after").content,
          height: getComputedStyle(fixedFooter, "::after").height,
          background: getComputedStyle(fixedFooter, "::after").backgroundColor,
        },
      };
    });
    expect(footerBox.leftInset).toBeGreaterThanOrEqual(15);
    expect(footerBox.rightInset).toBeGreaterThanOrEqual(15);
    expect(footerBox.bottom).toBeCloseTo(footerBox.expectedBottom, 0);
    expect(footerBox.background).toBe("rgb(255, 252, 247)");
    if (device === "iphone") {
      expect(footerBox.safeAreaFill.height).toBe("34px");
      expect(footerBox.safeAreaFill.background).toBe("rgb(255, 252, 247)");
    } else {
      expect(footerBox.safeAreaFill.content).toBe("none");
    }

    await page.getByRole("button", { name: "Cổ: Chạm để ghi" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator(".mcy-editor-note textarea")).toHaveCSS("font-size", "16px");
    await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
    await page.getByRole("button", { name: "Lưu vùng này" }).click();
    const checkinScroll = page.locator("[data-testid=flow-current] .mobile-scroll");
    await checkinScroll.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
    // A guest has no second step: the primary action stays reachable from the bottom of the body map.
    await expect(page.getByRole("button", { name: "Xem bài học" })).toBeInViewport();
    await expect(page.locator(".mcy-step-count")).not.toContainText("Bước");
    await checkinScroll.evaluate((element) => element.scrollTo({ top: 0, behavior: "instant" }));
    await expect(page.locator(".mcy-region-list button.selected")).toContainText("Cổ");
    await expect(page.locator(".mcy-region-list button.selected")).toContainText("Hơi mỏi");

    const scroll = page.locator("[data-testid=flow-current] .mobile-scroll");
    await scroll.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
    const finalRegion = page.locator(".mcy-region-list button").last();
    await expect(finalRegion).toBeInViewport();
    const captionGap = await page.locator(".mcy-body-orientation").evaluate((caption) => caption.getBoundingClientRect().top - caption.previousElementSibling!.getBoundingClientRect().bottom);
    expect(captionGap).toBeGreaterThanOrEqual(10);

    await page.getByRole("button", { name: "Bỏ qua ghi nhận cơ thể" }).click();
    await expect(page.getByRole("heading", { name: "Bỏ ghi nhận vùng cơ thể?" })).toBeVisible();
    await page.getByRole("button", { name: "Giữ các vùng đã ghi" }).click();
    await expect(page.locator(".mcy-region-list button.selected")).toContainText("Cổ");
    await page.getByRole("button", { name: "Bỏ qua ghi nhận cơ thể" }).click();
    await page.getByRole("button", { name: "Bỏ qua và tiếp tục" }).click();
    // Skipping goes straight to the finder; there is no energy/time step to pass through.
    await expect(page.getByTestId("free-course-catalog")).toBeVisible();
    await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
    await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.locator(".mcy-practice-page, .mcy-practice-step, .mcy-timer, .mcy-plan-hero")).toHaveCount(0);
    await page.getByRole("button", { name: /Phát bài học/ }).click();
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/yKm7aOAWn-k"]')).toHaveCount(1);
    // U2 (board AI13): the "not recorded as watched" explanation sits behind an "i" next to the reflection action.
    await page.getByRole("button", { name: "Về ghi nhận xem hết video" }).click();
    await expect(page.getByTestId("course-watch-info-sheet")).toContainText("MCY chưa ghi nhận bạn xem hết video này");
    await page.getByTestId("course-watch-info-sheet").getByRole("button", { name: "Đóng" }).click();
    await expect(page.getByTestId("course-watch-info-sheet")).toHaveCount(0);
    await page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận" }).click();
    await expect(page.getByRole("heading", { name: "Sau buổi tập, cơ thể bạn thế nào?" })).toBeVisible();
    await page.getByRole("button", { name: "Khó chịu hơn" }).click();
    await expect(page.locator(".mcy-alert")).toContainText("không tự gợi bài");
  });
}

test("full-body check-in covers office-work areas and preserves distinct sides", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await expect(page.locator(".mcy-checkin-illustration .mcy-body-art img")).toHaveAttribute("src", "/assets/body-map-feminine-full-1024.webp");
  await expect(page.getByTestId("body-orientation")).toContainText("Toàn thân");
  const mapAndFooter = await page.evaluate(() => ({
    mapBottom: document.querySelector(".mcy-checkin-illustration .mcy-body-art")!.getBoundingClientRect().bottom,
    footerTop: document.querySelector(".flow-fixed-footer")!.getBoundingClientRect().top,
    mapPinSize: document.querySelector(".mcy-map-pin")!.getBoundingClientRect().width,
  }));
  expect(mapAndFooter.mapBottom).toBeLessThanOrEqual(mapAndFooter.footerTop);
  expect(mapAndFooter.mapPinSize).toBeGreaterThanOrEqual(44);

  await page.locator(".mcy-body-groups button").nth(1).click();
  await expect(page.locator(".mcy-region-list")).toContainText("Khuỷu tay");
  await page.locator(".mcy-region-list button").filter({ hasText: "Khuỷu tay" }).click();
  await page.getByRole("button", { name: "Trái", exact: true }).click();
  await page.getByRole("button", { name: "Đau nhức", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  await page.locator('.mcy-map-pin[aria-label^="Khuỷu tay phải:"]').click();
  await page.getByRole("button", { name: "Phải", exact: true }).click();
  await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  await expect(page.locator(".mcy-region-list button").filter({ hasText: "Khuỷu tay" })).toContainText("Trái · Đau nhức / Phải · Hơi mỏi");

  await page.locator(".mcy-body-groups button").nth(2).click();
  await page.locator(".mcy-region-list button").filter({ hasText: "Đầu gối" }).click();
  await page.getByRole("button", { name: "Hai bên", exact: true }).click();
  await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  await expect(page.locator(".mcy-region-list button").filter({ hasText: "Đầu gối" })).toContainText("Hai bên · Hơi mỏi");

});

test("learner-facing MVP surfaces do not expose preview or mock copy", async ({ page }) => {
  const learnerSurface = page.locator("main").first();
  const forbiddenCopy = /preview|prototype|mock|sample|mô phỏng|bản mẫu|bản review/i;
  await page.goto("/?mode=web");
  await expect(learnerSurface).not.toContainText(forbiddenCopy);
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await expect(learnerSurface).not.toContainText(forbiddenCopy);
  await page.getByRole("button", { name: "Xem bài học" }).click();
  await expect(learnerSurface).not.toContainText(forbiddenCopy);
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
});

test("desktop welcome exposes the visible wordmark as its page heading without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/?mode=web");

  const heading = page.getByRole("heading", { level: 1, name: "Một chút yoga" });
  await expect(heading).toBeVisible();
  await expect(page.locator(".mcy-brand-wordmark")).toHaveText("Một chút yoga");
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("critical lesson art loads promptly while secondary images stay deferred", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  const welcomePhoto = page.locator(".mcy-welcome-photo");
  await expect(welcomePhoto).toHaveAttribute("loading", "eager");
  await expect(welcomePhoto).toHaveAttribute("fetchpriority", "high");
  await expect(welcomePhoto).toHaveAttribute("decoding", "async");
  await expect(welcomePhoto).toHaveAttribute("srcset", /welcome-portrait-512\.webp 512w, \/assets\/welcome-portrait-1024\.webp 1024w/);
  await expect.poll(() => welcomePhoto.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
  expect(await welcomePhoto.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/welcome-portrait-512\.webp$/);

  await openGuestCheckin(page);
  const bodyMap = page.locator(".mcy-checkin-illustration .mcy-body-art img");
  await expect(bodyMap).toHaveAttribute("src", "/assets/body-map-feminine-full-1024.webp");
  await expect(bodyMap).toHaveAttribute("loading", "eager");
  await expect(bodyMap).toHaveAttribute("decoding", "async");
  await expect(bodyMap).toHaveAttribute("srcset", /body-map-feminine-full-512\.webp 512w, \/assets\/body-map-feminine-full-1024\.webp 1024w/);
  await expect.poll(() => bodyMap.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
  expect(await bodyMap.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/body-map-feminine-full-512\.webp$/);
  const bodyStyleImages = page.locator(".mcy-style-options img");
  await expect(bodyStyleImages).toHaveCount(0);
  await page.getByRole("button", { name: "Đổi hình minh họa" }).click();
  await expect(bodyStyleImages).toHaveCount(3);
  for (const image of await bodyStyleImages.all()) {
    await expect(image).toHaveAttribute("loading", "lazy");
    await expect(image).toHaveAttribute("decoding", "async");
    await expect(image).toHaveAttribute("srcset", /-512\.webp 512w, \/assets\/body-map-(feminine|masculine|neutral)-full-1024\.webp 1024w/);
  }
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Xem bài học" }).click();
  await page.locator(".mcy-bottom-nav button").first().click();
  await expect(page.getByRole("heading", { name: "Một chút thời gian cho chính mình." })).toBeVisible();
  const homePhoto = page.locator("[data-testid='flow-current'] .mcy-home-photo img");
  await expect(homePhoto).toHaveAttribute("loading", "lazy");
  await expect(homePhoto).toHaveAttribute("decoding", "async");
  await expect(homePhoto).toHaveAttribute("src", "/assets/today-neck-stretch-1200.webp");
  await expect(homePhoto).toHaveAttribute("srcset", /today-neck-stretch-600\.webp 600w, \/assets\/today-neck-stretch-1200\.webp 1200w/);
  await expect.poll(() => homePhoto.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
  expect(await homePhoto.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/today-neck-stretch-600\.webp$/);
});

test("responsive WebP candidates select higher-resolution assets on high-density displays", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  try {
    await page.goto("/?mode=web");
    const welcomePhoto = page.locator(".mcy-welcome-photo");
    await expect.poll(() => welcomePhoto.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    expect(await welcomePhoto.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/welcome-portrait-1024\.webp$/);

    await openGuestCheckin(page);
    const bodyMap = page.locator(".mcy-checkin-illustration .mcy-body-art img");
    await expect.poll(() => bodyMap.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    expect(await bodyMap.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/body-map-feminine-full-1024\.webp$/);

    await page.getByRole("button", { name: "Xem bài học" }).click();
    await page.locator(".mcy-bottom-nav button").first().click();
    const homePhoto = page.locator("[data-testid='flow-current'] .mcy-home-photo img");
    await homePhoto.scrollIntoViewIfNeeded();
    await expect.poll(() => homePhoto.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    expect(await homePhoto.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/today-neck-stretch-1200\.webp$/);
  } finally {
    await page.close();
  }
});

test("guest can browse free lessons without an account and retains check-in choices", async ({ page }, testInfo) => {
  test.setTimeout(35_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const assistantRequests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/functions/v1/mcy-ai-assistant")) assistantRequests.push(request.url());
  });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await page.getByRole("button", { name: "Cổ: Chạm để ghi" }).click();
  await page.getByRole("button", { name: "Hơi mỏi", exact: true }).click();
  await page.getByRole("button", { name: "Lưu vùng này" }).click();
  // Guests never see the energy/time step. X0: the footer offers the finder and "Chỉ ghi lại"; the account invitation
  // comes only after a save (covered in "a guest save invites an account once").
  await expect(page.getByRole("button", { name: "5 phút", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lưu bằng tài khoản" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chỉ ghi lại", exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile-06-checkin-ai-off.png") });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: testInfo.outputPath("desktop-06-checkin-ai-off.png") });
  await page.setViewportSize({ width: 390, height: 844 });

  const returnedCheckin = page.locator("[data-testid='flow-current'] .mcy-checkin-page");
  await expect(returnedCheckin.locator(".mcy-region-list button.selected")).toContainText("Cổ");

  await page.getByRole("button", { name: "Xem bài học" }).click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  // The finder offers the matching label as a shortcut the learner can take or ignore; nothing is filtered for them.
  await expect(page.getByTestId("finder-checkin-suggestion")).toContainText("Xem bài: Cổ và vai");
  // Scoped to the current screen: Hôm nay, entered first as a guest, stays parked beneath with its own three lesson rows.
  await expect(page.locator("[data-testid='flow-current'] .mcy-finder-row")).toHaveCount(0);
  await expect(page.locator("[data-testid='flow-current'] .mcy-checkin-page")).toHaveCount(0);
  await expect.poll(() => assistantRequests.length).toBe(0);
});

test("free-course screens load only when a learner opens their routes", async ({ page }) => {
  let detailModuleRequests = 0;
  let discoverModuleRequests = 0;
  page.on("request", request => {
    if (request.url().includes("/src/courses/CourseDetailScreen.tsx")) detailModuleRequests += 1;
    if (request.url().includes("/src/courses/DiscoverScreen.tsx")) discoverModuleRequests += 1;
  });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  expect(discoverModuleRequests).toBe(0);
  expect(detailModuleRequests).toBe(0);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  expect(discoverModuleRequests).toBe(1);
  expect(detailModuleRequests).toBe(0);

  const firstCourseCard = page.getByRole("button", { name: /Một chút chuyển động nhẹ/ });
  await expect(firstCourseCard).toContainText("14 bài học");   // PL-05: the bundled fallback holds 15 clips, 14 in this group
  await expect(firstCourseCard).toContainText("Miễn phí");
  await expect(firstCourseCard).toContainText("Xem danh sách bài");
  await expect(page.locator(".mcy-course-section .mcy-info-note")).toContainText("Video chỉ kết nối với YouTube khi bạn nhấn Phát");

  await firstCourseCard.click();
  await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  await expect(page.locator(".mcy-course-detail-meta")).toContainText("Miễn phí");
  expect(detailModuleRequests).toBe(1);
});

test("learner app defers course and Journey route chunks until navigation", async ({ page }) => {
  const discoverRequests: string[] = [];
  const detailRequests: string[] = [];
  const journeyRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("request", request => {
    const url = request.url();
    if (url.includes("/src/courses/DiscoverScreen.tsx") || /\/assets\/DiscoverScreen-[\w-]+\.js/.test(url)) discoverRequests.push(url);
    if (url.includes("/src/courses/CourseDetailScreen.tsx") || /\/assets\/CourseDetailScreen-[\w-]+\.js/.test(url)) detailRequests.push(url);
    if (url.includes("/src/JourneyScreen.tsx") || /\/assets\/JourneyScreen-[\w-]+\.js/.test(url)) journeyRequests.push(url);
  });
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/?mode=web");
  await expect(page.locator(".mcy-welcome")).toBeVisible();
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toBeVisible();
  await expect(page.locator(".vite-error-overlay, [data-nextjs-dialog]")).toHaveCount(0);
  expect(discoverRequests).toHaveLength(0);
  expect(detailRequests).toHaveLength(0);
  expect(journeyRequests).toHaveLength(0);

  await openGuestCheckin(page);
  expect(discoverRequests).toHaveLength(0);
  expect(journeyRequests).toHaveLength(0);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  expect(discoverRequests).toHaveLength(1);
  expect(detailRequests).toHaveLength(0);
  expect(journeyRequests).toHaveLength(0);

  const navigation = page.getByRole("navigation", { name: "Điều hướng chính" });
  await navigation.getByRole("button", { name: /Hành trình/ }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  expect(journeyRequests).toHaveLength(1);
  await navigation.getByRole("button", { name: /Khám phá/ }).click();
  const activeCatalog = page.getByTestId("free-course-catalog").last();
  await expect(activeCatalog).toBeVisible();
  expect(journeyRequests).toHaveLength(1);

  await activeCatalog.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  expect(detailRequests).toHaveLength(1);
  expect(pageErrors).toEqual([]);
});

test("profile hides rows for features that do not work yet (K0 HV-09)", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await page.getByRole("button", { name: "Xem bài học" }).click();
  await expect(page.locator(".mcy-course-card")).toHaveCount(2);   // PL-05: the fallback has two groups (gentle, and Bò mèo)

  await page.getByRole("button", { name: "Cá nhân" }).click();
  const profile = page.getByTestId("flow-current").last();
  await expect(profile.getByRole("button", { name: /Bảo mật tài khoản/ })).toBeVisible();
  for (const hidden of [/Nhắc tập và thông báo/, /Nội dung và quyền đang có/, /Chia sẻ với giáo viên/, /Xuất hoặc xóa dữ liệu/]) await expect(profile.getByRole("button", { name: hidden })).toHaveCount(0);
  await expect(profile).not.toContainText(/chưa tiếp nhận|chưa gửi được yêu cầu|Supabase|Backend/);
  // A guest has no account to delete, so the delete row only appears after sign-in.
  await expect(profile.getByRole("button", { name: /Xóa tài khoản và dữ liệu/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("profile-k0-rows.png"), fullPage: true });
});

test("profile shows the actual time zone and clearly labels the development-only English preview", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await page.getByRole("button", { name: "Xem bài học" }).click();
  await page.getByRole("button", { name: "Cá nhân" }).click();
  const profile = page.getByTestId("flow-current").last();
  await expect(profile.locator(".mcy-profile-card .mcy-tag")).toHaveText("TÀI KHOẢN");
  await expect(profile).not.toContainText(/\bL\d{2}\s·/);
  await page.getByRole("button", { name: "Thông tin cá nhân" }).click();

  await expect(page.getByTestId("flow-current").last().locator(".mcy-account-detail > .mcy-eyebrow")).toHaveText("HỒ SƠ");
  await expect(page.getByTestId("flow-current").last()).not.toContainText(/\bL\d{2}\s·/);
  const deviceTimeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Không xác định");
  const localePanel = page.locator(".mcy-account-panel").filter({ hasText: "Ngôn ngữ" });
  await expect(localePanel).toContainText(`Múi giờ thiết bị: ${deviceTimeZone}`);
  await expect(localePanel.getByRole("button", { name: "English · đang hoàn thiện" })).toBeVisible();
  await expect(localePanel.locator(".mcy-locale-note")).toContainText("Tiếng Anh hiện đang được hoàn thiện");
  await expect(localePanel.locator(".mcy-device-timezone")).toHaveCSS("font-size", "14px");
  await expect(localePanel.getByRole("button", { name: "Asia/Bangkok" })).toHaveCount(0);
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("profile-timezone-05.png"), fullPage: true });
});

test("help center opens topic-specific answers and states that AI inference is off", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await page.getByRole("button", { name: "Xem bài học" }).click();
  await page.getByRole("button", { name: "Cá nhân" }).click();
  await page.getByRole("button", { name: "Hướng dẫn và liên hệ" }).click();
  await expect(page.getByTestId("flow-current").last().locator(".mcy-account-detail > .mcy-eyebrow")).toHaveText("HỖ TRỢ");
  await expect(page.getByTestId("flow-current").last()).not.toContainText(/\bL\d{2}\s·/);
  await expect(page.locator(".mcy-account-detail")).toContainText("Hiện chưa thể gửi yêu cầu tài khoản từ ứng dụng");
  await expect(page.locator(".mcy-account-detail")).not.toContainText(/ticket|biên nhận/i);
  // PL-17 (board PL17-23-14-31, Owner 24/12): the public contact address, one mail button, no promise of a reply time.
  const contact = page.getByTestId("help-contact");
  await expect(contact).toContainText("Cần giúp thêm? Gửi email tới magicpendigital@gmail.com.");
  await expect(contact.getByRole("link", { name: "Gửi email" })).toHaveAttribute("href", "mailto:magicpendigital@gmail.com");
  await expect(page.locator(".mcy-account-detail")).not.toContainText(/trong vòng|phản hồi trong|24 giờ|48 giờ/);
  expect((await contact.getByRole("link", { name: "Gửi email" }).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("help-01-list.png"), fullPage: true });

  const search = page.getByRole("textbox", { name: "Tìm hướng dẫn" });
  await search.fill("không có hướng dẫn này");
  await expect(page.getByRole("status")).toContainText("Chưa tìm thấy hướng dẫn phù hợp");
  await search.fill("");

  await page.getByRole("button", { name: /Cách ghi nhận từng vùng cơ thể/ }).click();
  await expect(page.getByRole("heading", { name: "Cách ghi nhận từng vùng cơ thể" })).toBeVisible();
  await expect(page.locator("[data-testid=flow-current] .mcy-eyebrow")).toHaveText("HƯỚNG DẪN SỬ DỤNG");
  await expect(page.getByTestId("flow-current")).not.toContainText(/\bL\d{2}\s·/);
  await expect(page.getByTestId("flow-current").last().locator(".mcy-article-body")).toContainText("trái, phải hoặc cả hai");
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("help-02-body-map-guide.png"), fullPage: true });
  await page.getByRole("button", { name: "Quay lại" }).click();

  await page.getByRole("button", { name: /Nếu muốn dừng giữa buổi/ }).click();
  await expect(page.getByRole("heading", { name: "Nếu muốn dừng giữa buổi" })).toBeVisible();
  await expect(page.getByTestId("flow-current").last().locator(".mcy-article-body")).toContainText("MCY không xác nhận bạn đã xem hết video");
  await page.getByRole("button", { name: "Quay lại" }).click();

  await page.getByRole("button", { name: "Quay lại" }).click();
  await page.getByRole("button", { name: "Quyền riêng tư và đồng ý" }).click();
  await expect(page.getByTestId("flow-current").last().locator(".mcy-account-detail > .mcy-eyebrow")).toHaveText("QUYỀN RIÊNG TƯ");
  await expect(page.getByTestId("flow-current").last()).not.toContainText(/\bL\d{2}\s·/);
  // PL-03 (design board D1-6, section 3): while AI is off for this release and the person never turned it on, the AI row and the
  // marketing row are not shown; the choices that remain read "Không cho phép" in 44 px buttons, and each policy link names its version.
  const privacyScreen = page.getByTestId("flow-current").last();
  await expect(privacyScreen.locator(".mcy-toggle-row").filter({ hasText: "Dùng check-in với trợ lý AI" })).toHaveCount(0);
  await expect(privacyScreen.locator(".mcy-toggle-row").filter({ hasText: "Tin nội dung và marketing" })).toHaveCount(0);
  await expect(privacyScreen).not.toContainText("chưa phải văn bản pháp lý cuối cùng");
  await expect(privacyScreen).not.toContainText("Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt");
  const saveRow = privacyScreen.locator(".mcy-toggle-row").filter({ hasText: "Lưu phản hồi để dùng về sau" });
  await expect(saveRow.getByRole("button", { name: "Không cho phép" })).toHaveAttribute("aria-pressed", "false");
  expect((await saveRow.getByRole("button").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const policyLinks = privacyScreen.getByTestId("privacy-policy-links").getByRole("link");
  await expect(policyLinks).toHaveCount(2);
  await expect(policyLinks.nth(0)).toContainText("Chính sách quyền riêng tư (web)");
  await expect(policyLinks.nth(0)).toContainText("Phiên bản 0.8");
  await expect(policyLinks.nth(1)).toContainText("Điều khoản sử dụng (web)");
  await expect(policyLinks.nth(1)).toContainText("Phiên bản 0.2");
  for (const link of await policyLinks.all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  const activePrivacyScroll = page.locator(".flow-screen[data-flow-current='true'] .mcy-scroll");
  const lastPrivacyToggle = activePrivacyScroll.locator(".mcy-toggle-row").last();
  await lastPrivacyToggle.scrollIntoViewIfNeeded();
  await expect(lastPrivacyToggle).toBeInViewport();
  await activePrivacyScroll.evaluate(element => element.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(() => activePrivacyScroll.evaluate(element => element.scrollTop)).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("privacy-03-ai-off.png"), fullPage: true });

  await page.getByRole("button", { name: "Quay lại" }).click();
  await page.getByRole("button", { name: "Điều được nhớ" }).click();
  // D1-7 B: the assistant block is hidden while AI is off; the memory block and the consent list stay.
  await expect(page.locator(".mcy-account-panel").filter({ hasText: "Chưa có ghi nhớ đang bật" })).toBeVisible();
  await expect(page.locator(".mcy-account-panel").filter({ hasText: "Trợ lý" })).toHaveCount(0);
});

test("course guidance has honest scope and does not invent editorial or review metadata", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  const catalogScreen = page.getByTestId("flow-current");
  const scrollCue = catalogScreen.locator(".mcy-catalog-scroll-cue");
  const catalogScroll = catalogScreen.getByTestId("mobile-scroll");
  await expect(scrollCue).toContainText("Cuộn xuống để xem thêm");
  await expect(scrollCue).toBeVisible();
  await catalogScroll.evaluate(element => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
  await expect(page.getByRole("button", { name: /Cách chọn bài học video/ })).toBeInViewport();
  await expect(scrollCue).toBeHidden();
  await catalogScroll.evaluate(element => element.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(() => catalogScroll.evaluate(element => element.scrollTop)).toBe(0);
  await expect(scrollCue).toBeVisible();
  await page.getByRole("button", { name: /Cách chọn bài học video/ }).click();

  await expect(page.getByRole("heading", { name: "Tự chọn nội dung theo điều bạn cần hôm nay." })).toBeVisible();
  await expect.poll(() => page.locator(".flow-screen[data-flow-current='true']").evaluate(element => Math.round(element.getBoundingClientRect().left))).toBe(0);
  await expect(page.locator(".flow-screen[data-flow-current='true'] .mcy-article-body")).toContainText("MCY chưa chọn bài theo check-in");
  await expect(page.getByText(/nhóm nội dung MCY|ngày rà soát|nguồn và ngày rà soát/i)).toHaveCount(0);
  await expect(page.getByText("Đây là hướng dẫn sử dụng chung, không phải tư vấn y tế.")).toBeVisible();

  await page.getByRole("button", { name: "Quay lại" }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByTestId("flow-current").locator(".mcy-catalog-scroll-cue")).toBeHidden();
});

test("mobile browser defaults to an unframed app, while review mode retains the simulator", async ({ browser }) => {
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const devicePickerModules: string[] = [];
  mobile.on("request", request => {
    if (request.url().includes("/src/mobile/DevicePicker.tsx")) devicePickerModules.push(request.url());
  });
  try {
    await mobile.goto("/");
    await expect(mobile.locator("[data-testid=mobile-app-viewport]")).toHaveAttribute("data-runtime-mode", "web");
    await expect(mobile.locator("[data-testid=device-screen]")).toBeVisible();
    await expect(mobile.locator("[data-testid=phone-frame]")).toHaveCount(0);
    await expect(mobile.locator("[data-testid=device-picker]")).toHaveCount(0);
    await expect(mobile.locator(".device-status-bar, .home-indicator, .keyboard-dock")).toHaveCount(0);
    await expect(mobile.locator(".mcy-language-toggle")).toHaveCSS("border-radius", "999px");
    expect(devicePickerModules).toHaveLength(0);

    await mobile.goto("/?mode=review&device=pixel-10");
    await expect(mobile.locator("[data-testid=mobile-app-viewport]")).toHaveAttribute("data-runtime-mode", "simulator");
    await expect(mobile.locator("[data-testid=phone-frame]")).toHaveAttribute("data-device", "pixel-10");
    await expect(mobile.locator("[data-testid=device-picker]")).toBeVisible();
    expect(devicePickerModules.length).toBeGreaterThan(0);
  } finally {
    await mobile.close();
  }
});

test("wide desktop defaults to the responsive web surface and explicit review mode keeps the device frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page.locator("[data-testid=mobile-app-viewport]")).toHaveAttribute("data-runtime-mode", "web");
  const canvas = await page.locator("[data-testid=device-screen]").evaluate((screen) => {
    const rect = screen.getBoundingClientRect();
    return { leftInset: rect.left, rightInset: window.innerWidth - rect.right, width: rect.width };
  });
  expect(canvas.leftInset).toBeGreaterThanOrEqual(24);
  expect(canvas.rightInset).toBeGreaterThanOrEqual(24);
  expect(canvas.width).toBeLessThan(1440);
  await expect(page.locator("[data-testid=phone-frame]")).toHaveCount(0);
  await expect(page.locator("[data-testid=device-picker]")).toHaveCount(0);

  await page.goto("/?mode=review");
  await expect(page.locator("[data-testid=mobile-app-viewport]")).toHaveAttribute("data-runtime-mode", "simulator");
  await expect(page.locator("[data-testid=phone-frame]")).toBeVisible();
  await expect(page.locator("[data-testid=device-picker]")).toBeVisible();
});

test("desktop web mode keeps the learner app inside a centered canvas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?mode=web");

  const canvas = await page.locator("[data-testid=device-screen]").evaluate((screen) => {
    const rect = screen.getBoundingClientRect();
    const styles = getComputedStyle(screen);
    return {
      leftInset: rect.left,
      rightInset: window.innerWidth - rect.right,
      viewportWidth: window.innerWidth,
      width: rect.width,
      runtime: screen.getAttribute("data-runtime-mode"),
      radius: styles.borderRadius,
      shadow: styles.boxShadow,
    };
  });
  expect(canvas.runtime).toBe("web");
  expect(canvas.leftInset).toBeGreaterThanOrEqual(24);
  expect(canvas.rightInset).toBeGreaterThanOrEqual(24);
  expect(canvas.width).toBeLessThan(canvas.viewportWidth);
  expect(canvas.radius).toBe("28px");
  expect(canvas.shadow).not.toBe("none");

  await openGuestCheckin(page);
  const checkinLayout = await page.locator(".mcy-checkin-content.checkin-step-body").evaluate((content) => {
    const styles = getComputedStyle(content);
    return {
      display: styles.display,
      columns: styles.gridTemplateColumns.split(" ").filter(Boolean).length,
      contentWidth: content.getBoundingClientRect().width,
    };
  });
  expect(checkinLayout.display).toBe("grid");
  expect(checkinLayout.columns).toBe(2);
  expect(checkinLayout.contentWidth).toBeGreaterThan(600);
});

test("Owner workspace stays a branded full-viewport surface outside the learner frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=web&workspace=owner");

  const workspace = page.locator(".owner-shell");
  await expect(workspace).toBeVisible();
  await expect(page).toHaveTitle("Workspace Owner · Một chút yoga");
  await expect(page.locator(".owner-mark svg path")).toHaveCount(1);
  await expect(page.locator(".mcy-welcome")).toHaveCount(0);
  const frame = await workspace.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return {
      position: getComputedStyle(element).position,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  expect(frame.position).toBe("fixed");
  expect(frame.left).toBe(0);
  expect(frame.top).toBe(0);
  expect(frame.width).toBe(frame.viewportWidth);
  expect(frame.height).toBe(frame.viewportHeight);
  await expect(workspace).toContainText(/Tùy chỉnh trợ lý AI cho MCY|Workspace Owner chưa kết nối|Đăng nhập Owner/, { timeout: 10_000 });
  await expect(workspace).not.toContainText(/@/);
  await expect(page.locator("#root")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("#root")).toHaveAttribute("inert", "");
  await expect(page.getByRole("textbox", { name: "Email Owner" })).toBeVisible();
  const accessibilityTree = await page.locator("body").ariaSnapshot();
  expect(accessibilityTree).not.toContain("Preview device");
  expect(accessibilityTree).not.toMatch(/iPhone|Pixel 10|\b\d{1,2}:\d{2}\b/);
});

test("Owner can save an AI-off configuration with an empty model while a model list is available", async ({ page }) => {
  const projectRef = "mcy-playwright";
  const sessionExpiresAt = Math.floor(Date.now() / 1000) + 3600;
  const ownerSession = {
    access_token: "offline-owner-ui-test-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: sessionExpiresAt,
    refresh_token: "offline-owner-ui-test-refresh-token",
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      aud: "authenticated",
      role: "authenticated",
      email: "owner@example.test",
      email_confirmed_at: "2026-09-01T00:00:00.000Z",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      identities: [],
      created_at: "2026-09-01T00:00:00.000Z",
      updated_at: "2026-09-01T00:00:00.000Z",
    },
  };
  await page.addInitScript(({ storageKey, session }) => {
    window.localStorage.setItem(storageKey, JSON.stringify(session));
  }, { storageKey: `sb-${projectRef}-auth-token`, session: ownerSession });

  const config = {
    enabled: false,
    model_id: "",
    system_prompt: "Bạn là trợ lý đồng hành nhẹ nhàng. Không chẩn đoán hay chỉ định động tác.",
    temperature: 0.3,
    max_output_tokens: 320,
    per_user_daily_limit: 10,
    global_daily_limit: 100,
    version_no: 1,
  };
  const saveRequests: Array<Record<string, unknown>> = [];
  const supabaseRequests: string[] = [];
  const aiState = makeAiOwnerState();   // S6: fictional budget/provider answers for the AI tab
  await page.route("https://*.supabase.co/**", route => route.abort("blockedbyclient"));
  page.on("request", request => {
    const requestUrl = new URL(request.url());
    // W2: the Nội dung tab may read the content list before the AI tab is opened; only the AI calls are counted here (B10: the MFA gate reads are not AI calls).
    if (requestUrl.hostname === "mcy-playwright.invalid" && !["list_content", "read_tracking"].includes((request.postDataJSON() as { action?: string } | null)?.action ?? "") && !isStaffMfaRead((request.postDataJSON() as { action?: string } | null)?.action)) supabaseRequests.push(`${request.method()} ${requestUrl.pathname} ${(request.postDataJSON() as { action?: string } | null)?.action ?? ""}`);
  });
  await page.route("https://mcy-playwright.invalid/functions/v1/owner-control-plane", async route => {
    const body = route.request().postDataJSON() as { action?: string; provider?: string; config?: Record<string, unknown> };
    if (answerStaffMfaOff(route, body.action)) return;   // B10: the gate asks first; a server with the switch off says "not required"
    if (body.action === "read_ai_budget") { await route.fulfill({ json: { budget: aiState.budget, providers: aiState.providers } }); return; }
    if (body.action === "read_ai_models") { const m = aiState.models[body.provider ?? ""]; await route.fulfill({ status: m?.status ?? 503, json: m?.body ?? { error: "models_unavailable" } }); return; }
    if (body.action === "read_ai") {
      await route.fulfill({ json: {
        config,
        models: [{ id: "provider/model-a", name: "Model A", provider: "Provider" }],
        provider: "openrouter",
        providerKeyConfigured: true,
        gatewayKeyConfigured: false,
        spendControlApproved: true,
        enableGateOpen: true,
        environment: "staging",
      } });
      return;
    }
    if (body.action !== "save_ai") { await route.fulfill({ status: 400, json: { error: "invalid_request" } }); return; }   // W2: the Nội dung tab reads first
    saveRequests.push(body.config ?? {});
    await route.fulfill({ json: { config: { ...config, version_no: 2 } } });
  });

  await page.goto("/?mode=web&workspace=owner");
  await page.getByRole("button", { name: "Cấu hình AI", exact: true }).click();
  // S6 (boards AI1-AI5): the old free-text model form is gone; the limits form saves with AI off and always names a provider.
  await expect(page.getByRole("heading", { name: "Trợ lý AI — Cổng và ngân sách" })).toBeVisible();
  await expect(page.getByLabel("Model")).toHaveCount(0);
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Lưu cấu hình" }).click();
  await expect(page.locator(".owner-success")).toContainText("Đã lưu cấu hình AI · V2.");
  expect(saveRequests).toHaveLength(1);
  expect(saveRequests[0]).toMatchObject({ enabled: false, model_id: "", provider: "openrouter" });
  // Every AI call goes through the owner control plane only, with the S6 actions; nothing talks to a provider directly.
  expect(supabaseRequests.length).toBeGreaterThan(0);
  for (const entry of supabaseRequests) expect(entry).toMatch(/^POST \/functions\/v1\/owner-control-plane (read_ai|read_ai_budget|read_ai_models|save_ai)$/);
  expect(supabaseRequests.filter(entry => entry.endsWith(" save_ai"))).toHaveLength(1);
});

test("English learner flow follows check-in, practice and honest reflection on mobile web", async ({ browser }) => {
  test.setTimeout(70_000);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const tapVisible = async (target: Locator) => {
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport();
    await target.tap();
  };
  try {
    await page.goto("/?mode=web");
    await tapVisible(page.locator(".mcy-language-toggle"));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".mcy-brand-wordmark")).toHaveText("A Little Yoga");
    await expect(page.locator(".mcy-welcome-top > p")).toHaveText("A little more peace");
    await expect(page.getByText("ENGLISH PREVIEW · SOME SCREENS REMAIN IN VIETNAMESE")).toBeVisible();
    await openGuestCheckin(page, true, "en-US");
    await tapVisible(page.getByRole("button", { name: "Browse lessons" }));
    const activeScreen = page.locator('[data-testid="flow-current"]').last();
    await expect(activeScreen.getByTestId("free-course-catalog")).toBeVisible();
    await tapVisible(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Một chút chuyển động nhẹ/ }));
    await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    const posterBeforePlay = await activeScreen.locator(".mcy-course-video-portrait").boundingBox();
    expect(posterBeforePlay).not.toBeNull();
    await tapVisible(activeScreen.locator('.mcy-course-play'));
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/yKm7aOAWn-k"]')).toHaveCount(1);
    const playerAfterPlay = await activeScreen.locator(".mcy-course-video-portrait").boundingBox();
    expect(playerAfterPlay).not.toBeNull();
    expect(Math.abs(playerAfterPlay!.width - posterBeforePlay!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(playerAfterPlay!.height - posterBeforePlay!.height)).toBeLessThanOrEqual(1);
    await tapVisible(page.getByRole("button", { name: "I practised · record reflection" }));
    await expect(page.getByRole("heading", { name: "How does your body feel after practice?" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    await tapVisible(page.getByRole("button", { name: "Worse" }));
    await expect(page.locator(".mcy-alert")).toContainText("won't recommend a session");
    await tapVisible(page.locator(".flow-fixed-footer .mcy-action"));
    await expect(page.getByRole("heading", { name: "Your reflection is recorded for this session." })).toBeVisible();
    await expect(page.locator(".mcy-sync-page .mcy-state-pill")).toHaveText("Only on this device");
    await expect(page.locator(".mcy-sync-card")).toContainText("Worse");
    await tapVisible(page.getByRole("button", { name: "Back" }));
    await expect(activeScreen.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
    await expect(activeScreen.getByRole("button", { name: "I practised · record reflection" })).toHaveCount(0);
    await tapVisible(page.getByRole("button", { name: "Back" }));
    await expect(activeScreen.getByTestId("free-course-catalog")).toBeVisible();
    await tapVisible(page.locator('.flow-fixed-footer nav[aria-label="Main navigation"]').getByRole("button", { name: "Journey" }));
    await expect(page.getByRole("heading", { name: "Your Journey" })).toBeVisible();
    const mainNavigation = page.locator('.flow-fixed-footer').getByRole("navigation", { name: "Main navigation" });
    await expect(mainNavigation).toContainText("Today");
    await expect(mainNavigation).toContainText("Journey");
    await expect(mainNavigation).toContainText("Explore");
    await expect(mainNavigation).toContainText("Profile");
    // D1-1 (Owner 24/12/2026): the guest's answer is kept on this device, so Journey is no longer empty here.
    await expect(page.locator(".mcy-journey-empty")).toHaveCount(0);
    await expect(page.locator(".mcy-snapshot-card").last()).toContainText("Worse");
    await expect(page.getByRole("button", { name: "View sample journey" })).toHaveCount(0);
    await tapVisible(mainNavigation.getByRole("button", { name: "Explore" }));
    await expect(activeScreen.getByTestId("free-course-catalog")).toBeVisible();
    // The Explore page can also list this lesson under "Của bạn trên máy này", so scope to the catalog cards.
    await expect(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Một chút chuyển động nhẹ/ })).toBeVisible();
    await tapVisible(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Một chút chuyển động nhẹ/ }));
    await expect(activeScreen.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
    await expect(activeScreen.getByText("Free", { exact: true })).toBeVisible();
    await expect(activeScreen.getByText("COURSE · YOUTUBE", { exact: true })).toBeVisible();
    // U2 (board AI13): the source note lives in the "i" sheet next to the title.
    await expect(activeScreen.locator(".mcy-course-featured .mcy-course-source-note")).toHaveCount(0);
    await tapVisible(activeScreen.getByRole("button", { name: "About the lesson, video source and privacy" }));
    const enInfoSheet = page.getByTestId("course-info-sheet");
    const googlePrivacyLink = enInfoSheet.locator(".mcy-course-source-note a");
    await expect(enInfoSheet.locator(".mcy-course-source-note")).toContainText("Choosing Play loads YouTube's player in the app");
    await expect(enInfoSheet.locator(".mcy-course-source-note")).toContainText("data handling is covered by Google's Privacy Policy");
    await expect(googlePrivacyLink).toHaveText("Google Privacy Policy");
    await expect(googlePrivacyLink).toHaveAttribute("href", "https://policies.google.com/privacy?hl=en");
    await expect(googlePrivacyLink).toHaveAttribute("target", "_blank");
    await expect(googlePrivacyLink).toHaveAttribute("rel", "noopener noreferrer");
    await expect(googlePrivacyLink).toHaveAttribute("referrerpolicy", "no-referrer");
    await tapVisible(enInfoSheet.getByRole("button", { name: "Close" }));
    await expect(enInfoSheet).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(activeScreen.locator('.mcy-course-lesson')).toHaveCount(14);   // PL-05: 14 of the 15 fallback clips are in this group
    const lessonNavigation = activeScreen.getByTestId("course-lesson-navigation");
    await expect(lessonNavigation).toContainText("Selected video 1 of 14");
    await expect(lessonNavigation.getByRole("button", { name: "Previous video" })).toBeDisabled();
    await expect(lessonNavigation.getByRole("button", { name: "Next video" })).toBeEnabled();
    await tapVisible(lessonNavigation.getByRole("button", { name: "Next video" }));
    await expect(lessonNavigation).toContainText("Selected video 2 of 14");
    await expect(activeScreen.locator('.mcy-course-lesson').nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("iframe")).toHaveCount(0);
    await tapVisible(lessonNavigation.getByRole("button", { name: "Previous video" }));
    await expect(lessonNavigation).toContainText("Selected video 1 of 14");
    await expect(activeScreen.locator('.mcy-course-lesson').nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("iframe")).toHaveCount(0);
    await tapVisible(activeScreen.locator('.mcy-course-play'));
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/yKm7aOAWn-k"]')).toHaveCount(1);
    await expect(page.locator("iframe")).toHaveCount(1);
    await expect(activeScreen.locator('.mcy-course-video-portrait')).toHaveCount(1);
    const firstVideoBox = await activeScreen.locator('.mcy-course-video-portrait').first().boundingBox();
    expect(firstVideoBox).not.toBeNull();
    expect(firstVideoBox!.height).toBeGreaterThan(firstVideoBox!.width);
    await tapVisible(activeScreen.getByRole("button", { name: /09 · Giãn cơ nhẹ/ }));
    await expect(activeScreen.locator('.mcy-course-lesson').nth(6)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("iframe")).toHaveCount(0);
    await tapVisible(activeScreen.locator('.mcy-course-play'));
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/Ie55V8b4sD4"]')).toHaveCount(1);
    await tapVisible(page.getByRole("button", { name: "Back" }));
    // PL-05 (OD-08): the bundled fallback no longer lists the pose library (only Bò mèo of it); navigation limits are checked on the 14-clip group.
    await expect(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Làm quen với các tư thế yoga/ })).toHaveCount(0);
    await tapVisible(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Một chút chuyển động nhẹ/ }));
    const gentleLessons = activeScreen.locator('.mcy-course-lesson');
    // Owner decision 2026-11-02: lessons no longer show caption (subtitle) information.
    await expect(activeScreen.locator('.mcy-course-caption-note')).toHaveCount(0);
    await expect(gentleLessons.nth(0)).toContainText("01 · Thư giãn nhẹ");
    await expect(gentleLessons.nth(2)).toContainText("04 · Chuyển động lưng dưới");
    await tapVisible(gentleLessons.nth(13));
    const gentleNavigation = activeScreen.getByTestId("course-lesson-navigation");
    await expect(gentleNavigation).toContainText("Selected video 14 of 14");
    await expect(gentleNavigation.getByRole("button", { name: "Next video" })).toBeDisabled();
    await tapVisible(gentleLessons.nth(0));
    await expect(gentleNavigation).toContainText("Selected video 1 of 14");
    await expect(gentleNavigation.getByRole("button", { name: "Previous video" })).toBeDisabled();
    await tapVisible(activeScreen.locator('.mcy-course-play'));
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/yKm7aOAWn-k"]')).toHaveCount(1);
    await tapVisible(page.getByRole("button", { name: "Back" }));
    await tapVisible(activeScreen.getByTestId("free-course-catalog").getByRole("button", { name: /Một chút chuyển động nhẹ/ }));
    await tapVisible(activeScreen.locator('.mcy-course-lesson').nth(2));
    await expect(activeScreen.locator('.mcy-course-caption-note')).toHaveCount(0);
    await tapVisible(activeScreen.locator('.mcy-course-play'));
    await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/lJkD5OsUs4E"]')).toHaveCount(1);
  } finally {
    await page.close();
  }
});

test("free course detail stacks media and lesson copy on mobile, then uses columns on desktop", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  let embedRequests = 0;
  await page.route("https://www.youtube-nocookie.com/embed/**", async route => {
    embedRequests += 1;
    await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Embedded player fixture</title>" });
  });
  await openGuestCheckin(page);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  await expect(page.locator(".mcy-course-card")).toHaveCount(2);   // PL-05: the fallback has two groups
  const catalogReadability = await page.evaluate(() => {
    const score = (selector: string) => {
      const element = document.querySelector(selector)!;
      const parse = (color: string) => color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
      const luminance = (color: string) => {
        const [red, green, blue] = parse(color).map(channel => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return red * 0.2126 + green * 0.7152 + blue * 0.0722;
      };
      let node: Element | null = element;
      let surface = "rgba(0, 0, 0, 0)";
      while (node && (surface === "rgba(0, 0, 0, 0)" || surface === "transparent")) {
        surface = getComputedStyle(node).backgroundColor;
        if (surface === "rgba(0, 0, 0, 0)" || surface === "transparent") node = node.parentElement;
      }
      const foreground = luminance(getComputedStyle(element).color);
      const background = luminance(surface);
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    };
    return {
      pill: Number.parseFloat(getComputedStyle(document.querySelector(".mcy-course-heading .mcy-state-pill")!).fontSize),
      metadata: Number.parseFloat(getComputedStyle(document.querySelector(".mcy-course-card small")!).fontSize),
      description: Number.parseFloat(getComputedStyle(document.querySelector(".mcy-course-card em")!).fontSize),
      contrasts: [
        score(".mcy-course-heading .mcy-state-pill"),
        score(".mcy-course-card small"),
        score(".mcy-course-card em"),
      ],
    };
  });
  expect(catalogReadability.pill).toBeGreaterThanOrEqual(11);
  expect(catalogReadability.metadata).toBeGreaterThanOrEqual(14);
  expect(catalogReadability.description).toBeGreaterThanOrEqual(14);
  expect(Math.min(...catalogReadability.contrasts)).toBeGreaterThanOrEqual(4.5);
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  await expect(page.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  await expect(page.locator(".mcy-course-caption-note")).toHaveCount(0);
  await expect(page.locator(".mcy-course-video-poster")).toBeVisible();
  // Preview images are now YouTube thumbnails (Owner decision 2026-11-02); see lesson-thumbnails.spec.ts. No placeholder block remains.
  await expect(page.locator(".mcy-course-video-placeholder")).toHaveCount(0);
  // U2 (board AI13): the source note and the Google privacy link moved unchanged into the "i" sheet of the title row.
  await expect(page.locator(".mcy-course-featured .mcy-course-source-note")).toHaveCount(0);
  const courseInfo = page.getByRole("button", { name: "Về bài học, nguồn video và quyền riêng tư" });
  await courseInfo.click();
  const infoSheet = page.getByTestId("course-info-sheet");
  await expect(infoSheet).toContainText("Các bài thực hành ngắn để làm quen với nhịp tập của riêng bạn.");
  await expect(infoSheet).toContainText("Tiến độ phát được ghi nhớ trên thiết bị này, không gửi đi.");
  const sourceNote = infoSheet.locator(".mcy-course-source-note");
  const googlePrivacyLink = sourceNote.getByRole("link", { name: "Chính sách quyền riêng tư của Google" });
  await expect(sourceNote).toContainText("Nhấn Phát sẽ tải trình phát YouTube trong ứng dụng");
  await expect(sourceNote).toContainText("dữ liệu tuân theo chính sách quyền riêng tư của Google");
  await expect(googlePrivacyLink).toHaveAttribute("href", "https://policies.google.com/privacy?hl=vi");
  await expect(googlePrivacyLink).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(embedRequests).toBe(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  const detailReadability = await page.evaluate(() => {
    const rgb = (value: string) => value.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const luminance = (value: string) => {
      const channels = rgb(value).map(channel => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const background = (element: Element) => {
      for (let node: Element | null = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent") return color;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const measure = (selector: string) => {
      const element = document.querySelector(selector)!;
      const style = getComputedStyle(element);
      const foreground = luminance(style.color);
      const surface = luminance(background(element));
      return {
        fontSize: Number.parseFloat(style.fontSize),
        contrast: (Math.max(foreground, surface) + 0.05) / (Math.min(foreground, surface) + 0.05),
      };
    };
    return {
      eyebrow: measure(".mcy-course-title-row .mcy-eyebrow"),
      metadata: measure(".mcy-course-detail-meta span"),
      description: measure(".mcy-course-featured-copy p"),
      about: measure("[data-testid='course-info-sheet'] .mcy-course-about"),
      source: measure("[data-testid='course-info-sheet'] .mcy-course-source-note"),
      sourceLink: measure("[data-testid='course-info-sheet'] .mcy-course-source-note a"),
      lessonNumber: measure(".mcy-course-lesson-number"),
    };
  });
  expect(detailReadability.eyebrow.fontSize).toBeGreaterThanOrEqual(11);
  for (const [key, text] of Object.entries(detailReadability)) {
    if (key !== "eyebrow") expect(text.fontSize).toBeGreaterThanOrEqual(14);
    expect(text.contrast).toBeGreaterThanOrEqual(4.5);
  }
  const sheetOverflow = await infoSheet.evaluate(sheet => sheet.scrollWidth - sheet.clientWidth);
  expect(sheetOverflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("course-info-sheet-390.png") });
  await infoSheet.getByRole("button", { name: "Đóng" }).click();
  await expect(infoSheet).toHaveCount(0);
  // The video leads; nothing explanatory sits between the title row and the video any more.
  await expect(courseInfo).toBeVisible();
  await expect(page.locator(".mcy-course-detail-page > .mcy-lead.mcy-course-about")).toHaveCount(0);

  const mobileLayout = await page.locator(".mcy-course-featured").evaluate(card => {
    const video = card.querySelector(".mcy-course-video")!.getBoundingClientRect();
    const copy = card.querySelector(".mcy-course-featured-copy")!.getBoundingClientRect();
    return { videoLeft: video.left, videoBottom: video.bottom, copyLeft: copy.left, copyTop: copy.top, scrollWidth: document.documentElement.scrollWidth };
  });
  expect(mobileLayout.scrollWidth).toBeLessThanOrEqual(390);
  expect(mobileLayout.copyLeft).toBeCloseTo(mobileLayout.videoLeft, 0);
  expect(mobileLayout.copyTop).toBeGreaterThanOrEqual(mobileLayout.videoBottom - 1);
  // The poster and its play action now lead the page, so the old "scroll down to the video" cue is gone.
  await expect(page.locator(".mcy-course-scroll-hint")).toHaveCount(0);
  await expect(page.locator(".mcy-course-video")).toBeInViewport();
  const mobilePosterRatio = await page.locator(".mcy-course-video").evaluate(video => {
    const { width, height } = video.getBoundingClientRect();
    return width / height;
  });
  expect(mobilePosterRatio).toBeCloseTo(9 / 16, 1);
  await page.screenshot({ path: testInfo.outputPath("course-detail-mobile-390x844-portrait-poster.png") });
  await page.getByRole("button", { name: /Phát bài học/ }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /Phát bài học/ }).locator(":scope > span")).toBeInViewport({ ratio: 1 });
  await page.locator(".mcy-course-featured").screenshot({ path: testInfo.outputPath("course-detail-mobile-navigation.png") });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(courseInfo).toBeVisible();
  await courseInfo.click();
  await expect(infoSheet.locator(".mcy-course-source-note")).toBeVisible();
  const narrowLayout = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    sourceFontSize: Number.parseFloat(getComputedStyle(document.querySelector("[data-testid='course-info-sheet'] .mcy-course-source-note")!).fontSize),
  }));
  expect(narrowLayout.width).toBeLessThanOrEqual(320);
  expect(narrowLayout.sourceFontSize).toBeGreaterThanOrEqual(14);
  await infoSheet.getByRole("button", { name: "Đóng" }).click();
  await expect(infoSheet).toHaveCount(0);
  const narrowPosterRatio = await page.locator(".mcy-course-video").evaluate(video => {
    const { width, height } = video.getBoundingClientRect();
    return width / height;
  });
  expect(narrowPosterRatio).toBeCloseTo(9 / 16, 1);
  await page.screenshot({ path: testInfo.outputPath("course-detail-320x568-portrait-poster.png") });

  await page.setViewportSize({ width: 1440, height: 1000 });
  const desktopLayout = await page.locator(".mcy-course-featured").evaluate(card => {
    const video = card.querySelector(".mcy-course-video")!.getBoundingClientRect();
    const copy = card.querySelector(".mcy-course-featured-copy")!.getBoundingClientRect();
    return { videoRight: video.right, copyLeft: copy.left, scrollWidth: document.documentElement.scrollWidth };
  });
  expect(desktopLayout.scrollWidth).toBeLessThanOrEqual(1440);
  expect(desktopLayout.copyLeft).toBeGreaterThan(desktopLayout.videoRight);
  await page.locator(".mcy-course-featured").screenshot({ path: testInfo.outputPath("course-detail-desktop-navigation.png") });
  const desktopPosterRatio = await page.locator(".mcy-course-video").evaluate(video => {
    const { width, height } = video.getBoundingClientRect();
    return width / height;
  });
  expect(desktopPosterRatio).toBeCloseTo(9 / 16, 1);
  await expect(page.getByRole("button", { name: /Phát bài học/ })).toBeVisible();
  expect(embedRequests).toBe(0);
  const desktopPosterBeforePlay = await page.locator(".mcy-course-video").boundingBox();
  expect(desktopPosterBeforePlay).not.toBeNull();
  await page.getByRole("button", { name: /Phát bài học/ }).click();
  await expect(page.locator("iframe[src*='youtube-nocookie.com/embed/yKm7aOAWn-k']")).toHaveCount(1);
  const desktopPlayerAfterPlay = await page.locator(".mcy-course-video").boundingBox();
  expect(desktopPlayerAfterPlay).not.toBeNull();
  expect(Math.abs(desktopPlayerAfterPlay!.width - desktopPosterBeforePlay!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(desktopPlayerAfterPlay!.height - desktopPosterBeforePlay!.height)).toBeLessThanOrEqual(1);
  expect(embedRequests).toBe(1);
});

test("inactive FlowStack routes are inert and keyboard focus follows the active screen", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();

  const detailRoute = page.locator('.mcy-flow-route-accessibility[data-flow-route="course-detail"][data-flow-active="true"]');
  const detailHeading = detailRoute.getByRole("heading", { name: "Một chút chuyển động nhẹ", level: 1 });
  await expect(detailHeading).toBeFocused();
  await expect(detailHeading).toHaveAttribute("tabindex", "-1");

  const inactiveCatalog = page.locator('.mcy-flow-route-accessibility[data-flow-route="discover"][data-flow-active="false"]');
  await expect(inactiveCatalog).toHaveAttribute("aria-hidden", "true");
  expect(await inactiveCatalog.evaluate(element => element.hasAttribute("inert"))).toBe(true);
  await expect(page.getByRole("button", { name: /Cách chọn bài học video/ })).toHaveCount(0);

  await page.keyboard.press("Tab");
  const keyboardFocus = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    const style = active ? getComputedStyle(active) : null;
    return {
      route: active?.closest<HTMLElement>(".mcy-flow-route-accessibility")?.dataset.flowRoute ?? null,
      focusVisible: active?.matches(":focus-visible") ?? false,
      outlineStyle: style?.outlineStyle ?? "none",
      outlineWidth: style?.outlineWidth ?? "0px",
      outlineColor: style?.outlineColor ?? "transparent",
    };
  });
  expect(keyboardFocus.route).toBe("course-detail");
  expect(keyboardFocus.focusVisible).toBe(true);
  expect(keyboardFocus.outlineStyle).toBe("solid");
  expect(keyboardFocus.outlineWidth).toBe("3px");
  expect(keyboardFocus.outlineColor).toBe("rgb(142, 75, 53)");
  await expect.poll(() => page.locator('.flow-screen[data-flow-current="true"]').evaluate(screen => Math.round(screen.getBoundingClientRect().left - screen.parentElement!.getBoundingClientRect().left))).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("flow-a11y-course-detail.png"), fullPage: true });

  await page.getByRole("button", { name: "Quay lại" }).click();
  const catalogRoute = page.locator('.mcy-flow-route-accessibility[data-flow-route="discover"][data-flow-active="true"]');
  await expect(catalogRoute.getByRole("heading", { name: "Bài học yoga miễn phí", level: 1 })).toBeFocused();
  const inactiveDetail = page.locator('.mcy-flow-route-accessibility[data-flow-route="course-detail"][data-flow-active="false"]');
  await expect(inactiveDetail).toHaveCount(0);
});

test("embedded lesson offers in-app retry and an explicit YouTube fallback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let playerLoads = 0;
  await page.route("https://www.youtube-nocookie.com/embed/**", async route => {
    playerLoads += 1;
    await route.abort();
  });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  const detail = page.locator('[data-testid="flow-current"]').last();
  await expect(detail.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);

  await detail.locator(".mcy-course-play").click();
  const player = page.locator('iframe[src*="youtube-nocookie.com/embed/yKm7aOAWn-k"]');
  await expect(player).toHaveCount(1);
  await expect.poll(() => playerLoads).toBe(1);
  const status = detail.getByTestId("course-player-status");
  // D1-7 F: once the frame is loaded nothing is said under the player; the "i" sheet explains the playback progress.
  await expect(status).toHaveCount(0);
  const help = detail.locator(".mcy-course-player-help");
  const helpToggle = detail.getByRole("button", { name: "Video gặp sự cố khi phát?" });
  await expect(helpToggle).toHaveAttribute("aria-expanded", "false");
  await expect(help).toBeHidden();
  await helpToggle.scrollIntoViewIfNeeded();
  await expect(helpToggle).toBeInViewport();
  await helpToggle.click();
  await expect(helpToggle).toHaveAttribute("aria-expanded", "true");
  await expect(help).toContainText("Bạn có thể tải lại video ngay trong ứng dụng");
  await expect(help.getByRole("button", { name: "Tải lại trong ứng dụng" })).toBeVisible();
  const fallback = help.getByRole("link", { name: "Mở video gốc trên YouTube" });
  await expect(fallback).toHaveAttribute("href", "https://www.youtube.com/watch?v=yKm7aOAWn-k");
  await expect(fallback).toHaveAttribute("target", "_blank");
  await expect(fallback).toHaveAttribute("rel", "noopener noreferrer");

  const reloadInApp = help.getByRole("button", { name: "Tải lại trong ứng dụng" });
  await reloadInApp.scrollIntoViewIfNeeded();
  await expect(reloadInApp).toBeInViewport();
  await reloadInApp.click();
  await expect(player).toHaveAttribute("data-load-attempt", "1");
  await expect(helpToggle).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => playerLoads).toBe(2);
  await expect(status).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(page).toHaveURL(/\?mode=web$/);
});

test("course player timeout opens recovery when the embedded frame does not respond", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await openGuestCheckin(page);
  // X0: skipping the body check-in is a link in the screen body, no longer a footer button.
  await page.locator(".mcy-checkin-skip").click();
  await expect(page.getByTestId("free-course-catalog")).toBeVisible();
  await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).click();
  const detail = page.locator('[data-testid="flow-current"]').last();
  await expect(detail.getByRole("heading", { name: "Một chút chuyển động nhẹ" })).toBeVisible();

  let releasePendingNavigation: () => void = () => {};
  await page.route("https://www.youtube-nocookie.com/embed/**", async route => {
    await new Promise<void>(resolve => { releasePendingNavigation = resolve; });
    await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Mock embedded player</title>" });
  });
  await page.clock.install();
  await detail.locator(".mcy-course-play").click();
  const status = detail.getByTestId("course-player-status");
  await expect(status).toHaveAttribute("data-state", "loading");
  await page.clock.fastForward(12_001);
  await expect(status).toHaveAttribute("data-state", "timeout");
  const helpToggle = detail.getByRole("button", { name: "Video gặp sự cố khi phát?" });
  await expect(helpToggle).toHaveAttribute("aria-expanded", "true");
  await expect(detail.locator(".mcy-course-player-help")).toBeVisible();
  releasePendingNavigation();
  await expect(status).toHaveCount(0);
  await expect(helpToggle).toHaveAttribute("aria-expanded", "false");
});

test("short portrait and landscape mobile viewports keep the check-in actions reachable", async ({ browser }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true });
    try {
      await page.goto("/?mode=web");
      await openGuestCheckin(page, true);
      const primary = page.locator(".flow-fixed-footer .mcy-action");
      await expect(primary).toBeVisible();
      const layout = await page.evaluate(() => ({
        documentWidth: document.documentElement.scrollWidth,
        mapWidth: Math.round(document.querySelector(".mcy-checkin-illustration .mcy-body-art")!.getBoundingClientRect().width * 100) / 100,
      }));
      expect(layout.documentWidth).toBeLessThanOrEqual(viewport.width);
      if (viewport.width === 320) expect(layout.mapWidth).toBeLessThanOrEqual(210);
      const footer = await page.locator(".flow-fixed-footer").evaluate(element => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, height: rect.height };
      });
      expect(footer.top).toBeGreaterThanOrEqual(0);
      expect(footer.bottom).toBeLessThanOrEqual(viewport.height);
      if (viewport.height < 520) expect(footer.height).toBeLessThanOrEqual(162);
      await primary.tap();
      await expect(page.getByTestId("lesson-finder")).toBeVisible();
    } finally {
      await page.close();
    }
  }
});

test("signed-in check-in is one screen and an account never sees the device's guest journal", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // One-step check-in for everyone (plan 2026-11-24 step 2): no energy/time step, no step count, no progress bar.
  const userId = "44444444-4444-4444-8444-444444444444";
  const session = { access_token: "fictional-step-two-token", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "fictional-refresh", user: { id: userId, aud: "authenticated", role: "authenticated", email: "step-two@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" } };
  // A fictional guest entry already on this device: the account must not see it, and nothing may upload it.
  const guestJournal = { version: 1, entries: [{ id: "guest-device-entry", date: "2026-11-20", time: "08:30", kind: "Ghi riêng", status: "tired", observations: [] }] };
  await page.addInitScript(([value, journal]) => {
    localStorage.setItem("sb-mcy-playwright-auth-token", JSON.stringify(value));
    localStorage.setItem("mcy.guest.journal.v1", JSON.stringify(journal));
  }, [session, guestJournal] as const);
  const writes: string[] = [];
  await page.route("https://mcy-playwright.invalid/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && (request.postData() ?? "").includes("guest-device-entry")) writes.push(path);
    if (path.endsWith("/profiles")) return route.fulfill({ json: { user_id: userId, display_name: "Step Two", locale: "vi-VN", body_display_preference: "neutral" } });
    if (path.endsWith("/get_my_consent_state")) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (path.endsWith("/get_my_consent_policy_versions")) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (path.endsWith("/owner-control-plane")) return route.fulfill({ status: 403, json: { error: "content_review_access_required" } });
    if (path.endsWith("/mcy-ai-assistant")) return route.fulfill({ json: { available: false, contractVersion: "reviewed-practice-1" } });
    return route.fulfill({ json: path.endsWith("/user") ? session.user : [] });
  });
  await page.goto("/?mode=web");
  // Signed-in marker first: a restored account skips the welcome screen, so nothing below can pass while still restoring.
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toHaveCount(0);
  await page.getByRole("button", { name: "Bắt đầu check-in" }).click();
  await expect(page.locator(".mcy-step-count")).toContainText("Cảm nhận cơ thể");
  await expect(page.locator(".mcy-step-count")).not.toContainText("Bước");
  await expect(page.locator(".mcy-checkin-progress")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tiếp: năng lượng và thời gian" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "5 phút" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Hôm nay bạn muốn dành bao lâu để chăm sóc cơ thể?" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Xem bài học", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chọn buổi hôm nay cùng AI" })).toHaveCount(0);
  await page.locator(".mcy-body-status-actions").getByRole("button", { name: "Mệt", exact: true }).click();
  // Account save, not the device journal: the save link shows, with no guest note, account offer or restore card.
  await expect(page.getByRole("button", { name: "Chỉ ghi lại", exact: true })).toBeVisible();
  await expect(page.getByTestId("guest-save-note")).toHaveCount(0);
  await expect(page.getByTestId("checkin-restore")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lưu bằng tài khoản" })).toHaveCount(0);

  await page.goto("/?mode=web");
  await expect(page.getByRole("button", { name: "Trải nghiệm thử" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("button", { name: /Hành trình/ }).click();
  await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
  await expect(page.locator(".mcy-journey-empty")).toBeVisible();
  await expect(page.getByText("CHỈ LƯU TRÊN MÁY NÀY")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Xóa mọi ghi nhận trên máy này" })).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("mcy.guest.journal.v1"))).toContain("guest-device-entry");
});

test("short landscape keeps welcome choices and all benefits clear of the fixed footer", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  try {
    await page.goto("/?mode=web");
    const welcomeAction = page.locator(".mcy-welcome-bottom .mcy-action");
    await expect(welcomeAction).toBeInViewport();
    await expect(page.getByRole("button", { name: "Tạo tài khoản" })).toBeInViewport();
    const layout = await page.evaluate(() => {
      const screen = document.querySelector("[data-testid=device-screen]")!.getBoundingClientRect();
      const footer = document.querySelector(".flow-fixed-footer")!.getBoundingClientRect();
      const action = document.querySelector(".mcy-welcome-bottom .mcy-action")!.getBoundingClientRect();
      const benefits = Array.from(document.querySelectorAll(".mcy-welcome-benefits > div"), item => item.getBoundingClientRect());
      return {
        footerHeight: footer.height,
        footerTop: footer.top,
        benefitsBottom: Math.max(...benefits.map(item => item.bottom)),
        leftInset: action.left - screen.left,
        rightInset: screen.right - action.right,
      };
    });
    expect(layout.footerHeight).toBeLessThanOrEqual(140);
    expect(layout.benefitsBottom).toBeLessThanOrEqual(layout.footerTop);
    expect(layout.leftInset).toBeGreaterThanOrEqual(15);
    expect(layout.rightInset).toBeGreaterThanOrEqual(15);
  } finally {
    await page.close();
  }
});

test("short portrait keeps welcome, lesson and reflection actions inside the viewport", async ({ browser }, testInfo) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    await page.goto("/?mode=web");
    const welcomeAction = page.locator(".mcy-welcome-bottom .mcy-action");
    await expect(welcomeAction).toBeInViewport();
    await expect(page.getByRole("button", { name: "Tạo tài khoản" })).toBeInViewport();
    const welcomeLayout = await page.evaluate(() => {
      const screen = document.querySelector("[data-testid=device-screen]")!.getBoundingClientRect();
      const action = document.querySelector(".mcy-welcome-bottom .mcy-action")!.getBoundingClientRect();
      const wordmark = document.querySelector(".mcy-welcome .mcy-brand-wordmark")!.getBoundingClientRect();
      const brand = document.querySelector(".mcy-welcome .mcy-brand")!;
      const scroll = document.querySelector(".mcy-scroll.welcome")!;
      return {
        leftInset: action.left - screen.left,
        rightInset: screen.right - action.right,
        actionBottom: action.bottom,
        screenBottom: screen.bottom,
        brandFontSize: Number.parseFloat(getComputedStyle(brand).fontSize),
        wordmarkRight: wordmark.right,
        screenRight: screen.right,
        horizontalOverflow: scroll.scrollWidth > scroll.clientWidth,
      };
    });
    expect(welcomeLayout.leftInset).toBeGreaterThanOrEqual(15);
    expect(welcomeLayout.rightInset).toBeGreaterThanOrEqual(15);
    expect(welcomeLayout.actionBottom).toBeLessThanOrEqual(welcomeLayout.screenBottom);
    expect(welcomeLayout.brandFontSize).toBeLessThanOrEqual(36);
    expect(welcomeLayout.wordmarkRight).toBeLessThanOrEqual(welcomeLayout.screenRight);
    expect(welcomeLayout.horizontalOverflow).toBe(false);
    await welcomeAction.tap();
    await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).tap();

    await page.getByRole("button", { name: "Xem bài học" }).tap();
    await expect(page.getByTestId("free-course-catalog")).toBeVisible();
    await page.getByRole("button", { name: /Một chút chuyển động nhẹ/ }).tap();
    await expect.poll(() => page.locator('.flow-screen[data-flow-current="true"]').evaluate(screen => Math.round(screen.getBoundingClientRect().left - screen.parentElement!.getBoundingClientRect().left))).toBe(0);
    const activeCourseDetail = page.locator('.mcy-flow-route-accessibility[data-flow-route="course-detail"][data-flow-active="true"]');
    // U2 (board AI13): the title row carries the "i" button; the video follows it with no note in between.
    const courseInfoButton = activeCourseDetail.getByRole("button", { name: "Về bài học, nguồn video và quyền riêng tư" });
    await expect(courseInfoButton).toBeVisible();
    await expect(activeCourseDetail.locator(".mcy-course-featured .mcy-course-source-note")).toHaveCount(0);
    const captionLayout = await activeCourseDetail.evaluate(route => {
      const info = route.querySelector(".mcy-info-button")!.getBoundingClientRect();
      const video = route.querySelector(".mcy-course-video")!.getBoundingClientRect();
      return { infoLeft: info.left, infoRight: info.right, infoBottom: info.bottom, videoTop: video.top, documentWidth: document.documentElement.scrollWidth };
    });
    expect(captionLayout.infoLeft).toBeGreaterThanOrEqual(0);
    expect(captionLayout.infoRight).toBeLessThanOrEqual(320);
    expect(captionLayout.infoBottom).toBeLessThanOrEqual(captionLayout.videoTop);
    expect(captionLayout.documentWidth).toBeLessThanOrEqual(320);
    await courseInfoButton.tap();
    const narrowSheet = page.getByTestId("course-info-sheet");
    const noteBox = await narrowSheet.locator(".mcy-course-source-note").boundingBox();
    expect(noteBox).not.toBeNull();
    expect(noteBox!.x).toBeGreaterThanOrEqual(0);
    expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(320);
    await page.screenshot({ path: testInfo.outputPath("course-info-sheet-320x568.png") });
    await narrowSheet.getByRole("button", { name: "Đóng" }).tap();
    await expect(narrowSheet).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("course-detail-320x568.png") });
    const playAction = page.getByRole("button", { name: /Phát bài học/ });
    await playAction.scrollIntoViewIfNeeded();
    await expect(playAction.locator(":scope > span")).toBeInViewport({ ratio: 1 });
    await playAction.tap();
    const reflectionAction = page.getByRole("button", { name: "Tôi đã thực hành · ghi cảm nhận" });
    await reflectionAction.scrollIntoViewIfNeeded();
    await expect(reflectionAction).toBeInViewport();
    await reflectionAction.tap();
    await expect(page.getByRole("heading", { name: "Sau buổi tập, cơ thể bạn thế nào?" })).toBeVisible();
    await expect(page.locator(".flow-fixed-footer .mcy-action")).toBeInViewport();
    await expect(page.locator(".mcy-note-label small")).toHaveText("Mức cảm nhận được ghi trên máy này, không gửi đi đâu. Phần viết thêm và nhịp buổi chỉ giữ trong lần mở app này.");
    await page.locator(".flow-fixed-footer .mcy-action").tap();
    await expect(page.getByRole("heading", { name: "Phản hồi cho phiên này đã được ghi nhận." })).toBeVisible();
    await expect(page.locator(".mcy-sync-page .mcy-lead")).toHaveText("Đã ghi trên máy này. Xem lại trong Hành trình.");
    await expect(page.locator(".mcy-sync-page .mcy-state-pill")).toHaveText("Chỉ trên máy này");
  } finally {
    await page.close();
  }
});

test("consent continue action stays fixed and tappable while the policy cards scroll", async ({ page }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/?mode=web&review-screen=consent");
    const action = page.locator(".mcy-consent-footer .mcy-action");
    await expect(page.getByRole("heading", { name: "Bạn chọn dữ liệu nào được dùng." })).toBeVisible();
    await expect(action).toBeVisible();
    await expect(action).toBeEnabled();
    const metrics = () => page.locator(".flow-fixed-footer").evaluate(footer => {
      const footerRect = footer.getBoundingClientRect();
      const actionRect = footer.querySelector(".mcy-action")!.getBoundingClientRect();
      return {
        footerBottom: footerRect.bottom,
        actionBottom: actionRect.bottom,
        viewportHeight: window.innerHeight,
        leftInset: actionRect.left,
        rightInset: window.innerWidth - actionRect.right,
      };
    });
    const initial = await metrics();
    expect(initial.footerBottom).toBeLessThanOrEqual(initial.viewportHeight);
    expect(initial.actionBottom).toBeLessThanOrEqual(initial.viewportHeight);
    expect(initial.leftInset).toBeGreaterThanOrEqual(15);
    expect(initial.rightInset).toBeGreaterThanOrEqual(15);

    await page.locator(".mcy-scroll").evaluate(scroll => scroll.scrollTo({ top: scroll.scrollHeight, behavior: "instant" }));
    await expect(action).toBeInViewport();
    const afterScroll = await metrics();
    expect(afterScroll.actionBottom).toBeLessThanOrEqual(afterScroll.viewportHeight);
    await action.click();
    await expect(page.getByRole("heading", { name: "Một chút thời gian cho chính mình." })).toBeVisible();
  }
});

test("bottom navigation has an opaque surface and readable muted labels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=web");
  await page.getByRole("button", { name: "Trải nghiệm thử" }).click();
  await page.getByRole("button", { name: "Bắt đầu check-in", exact: true }).click();
  await page.getByRole("button", { name: "Xem bài học" }).click();

  const inactiveItems = page.locator(".mcy-bottom-nav button:not([aria-current='page'])");
  await expect(inactiveItems).toHaveCount(3);
  const styles = await inactiveItems.first().evaluate((button) => ({
    color: getComputedStyle(button).color,
    fontSize: getComputedStyle(button).fontSize,
    navigationBackground: getComputedStyle(button.closest(".mcy-bottom-nav")!).backgroundColor,
  }));
  expect(styles.color).toBe("rgb(86, 102, 90)");
  expect(Number.parseFloat(styles.fontSize)).toBeGreaterThanOrEqual(11);
  expect(styles.navigationBackground).toBe("rgb(255, 253, 249)");
});
