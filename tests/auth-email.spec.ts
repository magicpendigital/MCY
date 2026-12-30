import { expect, test } from '@playwright/test';
import { emailLocaleRedirect, normalizeEmailLocale } from '../src/backend/emailLocale';
import { authRedirectForWorkspace } from '../src/backend/authRouting';
import { syncEmailLocaleForSession } from '../src/backend/authEmailMetadata';
import type { Session } from '@supabase/supabase-js';
import { CONSENT_POLICY_VERSIONS, emptyConsentState } from '../src/backend/learnerData';
import type { Page } from '@playwright/test';

const origin = 'https://mcy-playwright.invalid';
const metadataSync = (session: Session, locale: 'vi-VN' | 'en-US') => syncEmailLocaleForSession(session, locale, { url: origin, publishableKey: 'fictional-publishable-key' });
test('email language is an allowlisted cosmetic choice; native callback and Owner screen stay fixed', () => {
  expect(normalizeEmailLocale({ locale: 'en-US', role: 'owner' })).toBeNull();
  expect(normalizeEmailLocale('fr-FR')).toBeNull();
  expect(normalizeEmailLocale('en')).toBe('en-US');
  expect(emailLocaleRedirect(authRedirectForWorkspace('https://example.test/auth/callback', 'owner'), 'en-US')).toBe('https://example.test/auth/callback?workspace=owner&email_locale=en-US');
  expect(emailLocaleRedirect('motchutyoga://auth/callback', 'en-US')).toBe('motchutyoga://auth/callback');
  expect(emailLocaleRedirect('motchutyoga-mcydebug://auth/callback', 'en-US')).toBe('motchutyoga-mcydebug://auth/callback');
});
for (const workspace of ['owner', 'teacher']) test(`${workspace} can request an English email without creating or granting an account`, async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.route(`${origin}/**`, route => route.fulfill({ status: 503, json: {} }));
  let count = 0;
  await page.route(`${origin}/auth/v1/otp**`, route => {
    count++;
    expect(route.request().postDataJSON().create_user).toBe(false);
    expect(new URL(route.request().url()).searchParams.get('redirect_to')).toBe(`${new URL(page.url()).origin}/auth/callback?workspace=${workspace}&email_locale=en-US`);
    return route.fulfill({ json: {} });
  });
  await page.goto(`/?workspace=${workspace}`);
  await page.getByLabel('Ngôn ngữ email / Email language').selectOption('en-US');
  await page.getByLabel(workspace === 'owner' ? 'Email Owner' : 'Email tài khoản').fill('fixture@example.test');
  await page.getByRole('button', { name: 'Gửi liên kết xác minh' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  expect(count).toBe(1);
  await page.reload(); await expect(page.getByLabel('Ngôn ngữ email / Email language')).toHaveValue('en-US');
});

test('locale metadata update keeps the initiating account token and sends no role/profile/body data', async () => {
  const session = { access_token: 'fictional-account-A', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'account-A', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: {} } } as Session;
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async (input, init) => {
    calls++; expect(String(input)).toBe(`${origin}/auth/v1/user`);
    expect(init?.method).toBe('PUT'); expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer fictional-account-A');
    expect(JSON.parse(String(init?.body))).toEqual({ data: { locale: 'en-US' } });
    session.access_token = 'fictional-account-B'; // A later shared session cannot change the serialized request.
    return new Response(JSON.stringify({ id: 'account-A' }), { status: 200 });
  };
  try { expect(await metadataSync(session, 'en-US')).toBe(true); expect(calls).toBe(1); }
  finally { globalThis.fetch = original; }
});
test('expired session cannot write email metadata; provider failure does not retry', async () => {
  const session = { access_token: 'fictional-account-A', expires_at: 1, user: { id: 'account-A', email_confirmed_at: '2026-01-01', user_metadata: {} } } as Session;
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 500 }); };
  try { expect(await metadataSync(session, 'en-US')).toBe(false); expect(calls).toBe(0); session.expires_at = Date.now() / 1000 + 3600; expect(await metadataSync(session, 'en-US')).toBe(false); expect(calls).toBe(1); }
  finally { globalThis.fetch = original; }
});
test('stale SDK locale does not skip an actor-bound server preference update', async () => {
  const session = { access_token: 'fictional-account-A', expires_at: Date.now() / 1000 + 3600, user: { id: 'account-A', email_confirmed_at: '2026-01-01', user_metadata: { locale: 'en-US' } } } as Session;
  const original = globalThis.fetch; let storedLocale = 'vi-VN', calls = 0;
  globalThis.fetch = async (_input, init) => { calls++; storedLocale = JSON.parse(String(init?.body)).data.locale; return new Response(JSON.stringify({ id: 'account-A' }), { status: 200 }); };
  try { expect(await metadataSync(session, 'en-US')).toBe(true); expect(calls).toBe(1); expect(storedLocale).toBe('en-US'); }
  finally { globalThis.fetch = original; }
});
for (const device of ['iphone','pixel-10']) test(`${device} learner gets Vietnamese email with no language choice, also on resend, and an 8-digit code is sent intact`, async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.route(`${origin}/**`, route => route.fulfill({ json: {} }));
  let otpRequests = 0, code = '';
  await page.route(`${origin}/auth/v1/otp**`, route => {
    otpRequests++;
    expect(route.request().postDataJSON().data).toEqual({ locale: 'vi-VN' });
    expect(new URL(route.request().url()).searchParams.get('redirect_to')).toBe(`${new URL(page.url()).origin}/auth/callback?email_locale=vi-VN`);
    return route.fulfill({ json: {} });
  });
  await page.route(`${origin}/auth/v1/verify`, route => { code = route.request().postDataJSON().token; return route.fulfill({ status:400,json:{ error:'invalid_grant',error_description:'Fictional invalid code' } }); });
  // D1-7 H: an English choice kept on this device (for example from the staff sign-in) must not reach the Vietnamese app.
  await page.addInitScript(() => localStorage.setItem('mcy-email-locale', 'en-US'));
  await page.goto(`/?mode=review&device=${device}`);
  await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(page.getByLabel('Địa chỉ email')).toBeVisible();
  await expect(page.getByText('Email language')).toHaveCount(0);
  await page.getByLabel('Địa chỉ email').fill('fixture@example.test');
  await page.getByRole('button',{name:'Gửi mã xác minh',exact:true}).click();
  await expect(page.getByLabel('Mã xác minh')).toBeVisible();
  await page.getByRole('button',{name:'Gửi lại email',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('mới đã được gửi');
  await page.getByLabel('Mã xác minh').fill('12345678');
  await page.getByRole('button',{name:'Xác minh email',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Mã không hợp lệ');
  expect(code).toBe('12345678'); expect(otpRequests).toBe(2);
});
test('the English preview keeps the email language choice and sends it', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.route(`${origin}/**`, route => route.fulfill({ json: {} }));
  const sent: Array<{ locale: string; redirect: string | null }> = [];
  await page.route(`${origin}/auth/v1/otp**`, route => {
    sent.push({ locale: route.request().postDataJSON().data.locale, redirect: new URL(route.request().url()).searchParams.get('redirect_to') });
    return route.fulfill({ json: {} });
  });
  await page.goto('/?mode=web');
  await page.locator('.mcy-language-toggle').click();
  await page.locator('.mcy-welcome-auth button').first().click();
  const choice = page.getByLabel('Ngôn ngữ email / Email language');
  await choice.selectOption('vi-VN'); await choice.selectOption('en-US');
  await page.getByLabel('Địa chỉ email').fill('fixture@example.test');
  await page.getByRole('button', { name: 'Gửi mã xác minh', exact: true }).click();
  await expect.poll(() => sent).toEqual([{ locale: 'en-US', redirect: `${new URL(page.url()).origin}/auth/callback?email_locale=en-US` }]);
});

// D1-7 H hides the email language choice in the Vietnamese app. Hiding it must not rewrite a choice already stored on
// this device (Owner and teacher sign-in read the same key) or in the account metadata.
const learnerId = '22222222-2222-4222-8222-222222222222';
const deviceChoice = (page: Page) => page.evaluate(() => localStorage.getItem('mcy-email-locale'));
async function learnerAccount(page: Page, metadata: Record<string, unknown>, options: { signedIn?: boolean; device?: string; metadataFails?: boolean } = {}) {
  const user = { id: learnerId, email: 'locale@example.test', aud: 'authenticated', role: 'authenticated', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: metadata, identities: [], created_at: '2026-01-01T00:00:00Z' };
  const session = { access_token: 'fictional-locale', refresh_token: 'fictional-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  const metadataWrites: unknown[] = [];
  const profileWrites: unknown[] = [];
  await page.addInitScript(({ signedIn, device, value }) => {
    if (sessionStorage.getItem('mcy-locale-fixture')) return;
    sessionStorage.setItem('mcy-locale-fixture', '1');
    localStorage.setItem('sb-mcy-playwright-auth-token-code-verifier', JSON.stringify('fictional-code-verifier'));
    if (signedIn) localStorage.setItem('sb-mcy-playwright-auth-token', JSON.stringify(value));
    if (device) localStorage.setItem('mcy-email-locale', device);
  }, { signedIn: options.signedIn === true, device: options.device ?? '', value: session });
  await page.route('https://*.supabase.co/**', route => route.abort('blockedbyclient'));
  await page.route(`${origin}/**`, route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname.endsWith('/auth/v1/token') || pathname.endsWith('/auth/v1/verify')) return route.fulfill({ json: session });
    if (pathname.endsWith('/auth/v1/otp')) return route.fulfill({ json: {} });
    if (pathname.endsWith('/auth/v1/user')) {
      if (request.method() === 'PUT') metadataWrites.push(request.postDataJSON());
      if (request.method() === 'PUT' && options.metadataFails) return route.fulfill({ status: 500, json: {} });
      return route.fulfill({ json: user });
    }
    if (pathname.endsWith('/profiles')) {
      if (request.method() === 'POST') { profileWrites.push(request.postDataJSON()); return route.fulfill({ status: 201, body: '' }); }
      return route.fulfill({ json: { user_id: learnerId, display_name: 'Locale', locale: 'vi-VN', body_display_preference: 'neutral' } });
    }
    if (pathname.endsWith('/get_my_consent_state')) return route.fulfill({ json: { ...emptyConsentState, terms: true, privacy: true, wellbeing_data: true } });
    if (pathname.endsWith('/get_my_consent_policy_versions')) return route.fulfill({ json: CONSENT_POLICY_VERSIONS });
    if (pathname.endsWith('/checkins') || pathname.endsWith('/checkin_observations')) return route.fulfill({ json: [] });
    return route.fulfill({ status: 503, json: { error: 'fixture_unavailable' } });
  });
  return { metadataWrites, profileWrites };
}
async function signIn(page: Page, method: 'password' | 'code') {
  await page.goto('/?mode=web');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  if (method === 'password') await page.getByRole('tab', { name: 'Mật khẩu', exact: true }).click();
  await page.getByLabel('Địa chỉ email').fill('locale@example.test');
  if (method === 'password') {
    await page.getByLabel('Mật khẩu', { exact: true }).fill('a long fictional passphrase');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
    await page.getByLabel('Mã xác minh').fill('12345678');
    await page.getByRole('button', { name: 'Xác minh email', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: /Chào mừng bạn quay lại|Kiểm tra hộp thư/ })).toHaveCount(0);
}
async function saveProfile(page: Page) {
  await page.goto('/?mode=web');
  await page.locator('[data-testid="flow-fixed-footer"]').getByRole('button', { name: 'Cá nhân', exact: true }).click();
  await expect(page.locator('.mcy-account-home h1')).toHaveText('Chào, Locale.');
  await page.getByRole('button', { name: /Thông tin cá nhân/ }).click();
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
}

for (const method of ['password', 'code'] as const) {
  test(`${method} sign-in in the Vietnamese app keeps a stored English email choice`, async ({ page }) => {
    const fixture = await learnerAccount(page, { locale: 'en-US' }, { device: 'en-US' });
    await signIn(page, method);
    await page.waitForLoadState('networkidle');
    expect(fixture.metadataWrites).toEqual([]);
    expect(await deviceChoice(page)).toBe('en-US');
  });
  test(`${method} sign-in stores Vietnamese for an account with no email choice`, async ({ page }) => {
    const fixture = await learnerAccount(page, {}, { device: 'en-US' });
    await signIn(page, method);
    await expect.poll(() => fixture.metadataWrites).toEqual([{ data: { locale: 'vi-VN' } }]);
    expect(await deviceChoice(page)).toBe('en-US');
  });
}
test('saving the profile in the Vietnamese app keeps a stored English email choice', async ({ page }) => {
  const fixture = await learnerAccount(page, { locale: 'en-US' }, { signedIn: true, device: 'en-US' });
  await saveProfile(page);
  await expect(page.getByRole('alert')).toHaveText('Hồ sơ đã lưu vào tài khoản.');
  expect(fixture.profileWrites).toHaveLength(1);
  expect(fixture.metadataWrites).toEqual([]);
  expect(await deviceChoice(page)).toBe('en-US');
});
test('saving the profile stores Vietnamese for an account with no email choice', async ({ page }) => {
  const fixture = await learnerAccount(page, {}, { signedIn: true });
  await saveProfile(page);
  await expect(page.getByRole('alert')).toHaveText('Hồ sơ đã lưu vào tài khoản.');
  expect(fixture.metadataWrites).toEqual([{ data: { locale: 'vi-VN' } }]);
});
test('the Vietnamese sign-in link keeps a stored English email choice', async ({ page }) => {
  const fixture = await learnerAccount(page, { locale: 'en-US' }, { device: 'en-US' });
  await page.goto('/auth/callback?email_locale=vi-VN&code=fictional-code');
  await expect(page).toHaveURL(`${new URL(page.url()).origin}/`);
  await page.waitForLoadState('networkidle');
  expect(fixture.metadataWrites).toEqual([]);
  expect(await deviceChoice(page)).toBe('en-US');
});
test('the Vietnamese sign-in link stores Vietnamese for an account with no email choice', async ({ page }) => {
  const fixture = await learnerAccount(page, {});
  await page.goto('/auth/callback?email_locale=vi-VN&code=fictional-code');
  await expect(page).toHaveURL(`${new URL(page.url()).origin}/`);
  expect(fixture.metadataWrites).toEqual([{ data: { locale: 'vi-VN' } }]);
});
test('an English learner sign-in link is an explicit choice and is stored', async ({ page }) => {
  const fixture = await learnerAccount(page, { locale: 'vi-VN' }, { device: 'vi-VN' });
  await page.goto('/auth/callback?email_locale=en-US&code=fictional-code');
  await expect(page).toHaveURL(`${new URL(page.url()).origin}/`);
  expect(fixture.metadataWrites).toEqual([{ data: { locale: 'en-US' } }]);
  expect(await deviceChoice(page)).toBe('en-US');
});
// The long message sends people to the email language control, which only the English preview shows.
test('a failed email language sync is not mentioned where there is no control to redo it', async ({ page }) => {
  const fixture = await learnerAccount(page, {}, { signedIn: true, metadataFails: true });
  await saveProfile(page);
  await expect(page.getByRole('alert')).toHaveText('Hồ sơ đã lưu vào tài khoản.');
  expect(fixture.metadataWrites).toEqual([{ data: { locale: 'vi-VN' } }]);
});
test('a failed email language sync is still mentioned in the English preview, where the choice is shown', async ({ page }) => {
  await learnerAccount(page, {}, { signedIn: true, metadataFails: true });
  await saveProfile(page);
  await page.getByRole('button', { name: 'English · đang hoàn thiện', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Hồ sơ đã lưu. Ngôn ngữ email chưa đồng bộ; bạn có thể chọn lại khi đăng nhập.');
});

// The provider's own wording (English, internal codes) is never shown: it only picks one of the app's sentences.
test('a refused or broken sign-in request shows the app\'s sentence, never the provider\'s words', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.route(`${origin}/**`, route => route.fulfill({ json: {} }));
  let reply: { status: number; json: object } = { status: 422, json: { error_code: 'signup_disabled', msg: 'fictional_provider_text' } };
  await page.route(`${origin}/auth/v1/otp**`, route => route.fulfill(reply));
  await page.route(`${origin}/auth/v1/verify`, route => route.fulfill({ json: { access_token: 'fictional-code-token', refresh_token: 'fictional-refresh', token_type: 'bearer', expires_in: 3600, user: { id: '99999999-9999-4999-8999-999999999999', email: 'fixture@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, identities: [], created_at: '2026-01-01T00:00:00Z' } } }));
  // Keeping the new session fails: the client throws this instead of returning it.
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.endsWith('-auth-token')) throw new Error('fictional_storage_text');
      setItem.call(this, key, value);
    };
  });
  await page.goto('/?mode=web');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByLabel('Địa chỉ email').fill('fixture@example.test');
  await page.getByRole('button', { name: 'Gửi mã xác minh', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Chưa gửi được email xác minh. Hãy thử lại sau.');
  reply = { status: 200, json: {} };
  await page.getByRole('button', { name: 'Gửi mã xác minh', exact: true }).click();
  await page.getByLabel('Mã xác minh').fill('12345678');
  await page.getByRole('button', { name: 'Xác minh email', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Chưa xác minh được mã. Hãy thử lại.');
  reply = { status: 422, json: { error_code: 'signup_disabled', msg: 'fictional_provider_text' } };
  await page.getByRole('button', { name: 'Gửi lại email', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Chưa gửi lại được email xác minh.');
  reply = { status: 429, json: { error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 42 seconds.' } };
  await page.getByRole('button', { name: 'Gửi lại email', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Có quá nhiều yêu cầu đăng nhập. Hãy chờ một lúc trước khi thử lại; chưa có email mới được gửi.');
});

// Signing in never creates an account: the sentence offers the way to one without saying whether this email has one.
test('a sign-in code that cannot be sent points to account creation, and a rate limit says so in plain words', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.route(`${origin}/**`, route => route.fulfill({ json: {} }));
  let reply: { status: number; json: object } = { status: 422, json: { error_code: 'otp_disabled', msg: 'Signups not allowed for otp' } };
  await page.route(`${origin}/auth/v1/otp**`, route => route.fulfill(reply));
  await page.goto('/?mode=web');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByLabel('Địa chỉ email').fill('fixture@example.test');
  await page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Chưa gửi được mã. Nếu bạn chưa có tài khoản, hãy quay lại và chọn “Tạo tài khoản”. Nếu đã có, thử lại sau nhé.');
  reply = { status: 429, json: { error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } };
  await page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Hệ thống đang tạm giới hạn gửi email. Bạn dùng email mới nhất đã nhận, hoặc chờ một lúc rồi thử lại nhé.');
  // The way the sentence names is there.
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tạo tài khoản', exact: true })).toBeVisible();
});
