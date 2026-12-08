import { expect, test } from '@playwright/test';
import { FP, inDays, installFake, makeState, openAiTab, price, provider } from './support/aiOwnerFake';

// S6 Owner AI screen (boards AI1-AI5) against a fictional control plane. UI evidence only: it proves nothing about RLS,
// the real Edge function, provider keys or real devices.

const order = (page: import('@playwright/test').Page) => page.getByRole('button', {name:/Thứ tự cổng và model/});

test('overview shows today\'s money, the cap and the switch conditions from one read', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.getByText('Tiền hôm nay (ước tính)')).toBeVisible();
  await expect(page.locator('.ai-kpis')).toContainText('US$0,79');
  await expect(page.locator('.ai-kpis')).toContainText('US$0,03');
  await expect(page.locator('.ai-kpis')).toContainText('US$0,18');
  await expect(page.locator('.ai-kpis')).toContainText('US$1,00');
  await expect(page.getByRole('img', {name:'Đã dùng 79%, đang giữ 3%, còn 18%'})).toBeVisible();
  await expect(page.getByText('Đã dùng 82% trần hôm nay.')).toBeVisible();
  await expect(page.getByText('Bản ghi trần số 7', {exact:false})).toBeVisible();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  // Live lists are read only for providers with a key (Gemini has none); nothing polls afterwards. (The dev server's React
  // StrictMode runs the mount effect twice, so the count is compared before and after a wait, not fixed at one.)
  expect([...new Set(state.requests.filter(r => r.action === 'read_ai_models').map(r => r.provider))].sort()).toEqual(['anthropic','openrouter']);
  const reads = state.requests.length;
  await page.waitForTimeout(800);
  expect(state.requests.length).toBe(reads);
});

test('switching the cap off needs the confirmation dialog; the default focus is the safe button', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await page.getByRole('radio', {name:/Không đặt trần/}).click();
  const dialog = page.getByRole('dialog', {name:'Bỏ trần chi mỗi ngày?'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', {name:'Giữ trần'})).toBeFocused();
  await expect(dialog.getByRole('button', {name:'Bỏ trần'})).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', {name:'Bỏ trần'}).click();
  await expect(dialog).toHaveCount(0);
  const sent = state.requests.find(r => r.action === 'set_ai_budget_cap');
  expect(sent).toEqual({action:'set_ai_budget_cap', expectedRevision:7, dailyCapMicroUsd:1_000_000, capEnabled:false, confirmNoCap:true});
  await expect(page.locator('.ai-section').filter({hasText:'Tiền hôm nay'}).getByText('Không đặt trần', {exact:true})).toBeVisible();
  await expect(page.getByText(/Đang không có trần ngày từ/)).toBeVisible();
});

test('Escape closes the no-cap dialog without sending anything', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await page.getByRole('radio', {name:/Không đặt trần/}).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.requests.some(r => r.action === 'set_ai_budget_cap')).toBe(false);
});

test('a cap conflict keeps the typed amount and offers Tải lại', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  state.budget.cap_revision = 8; // someone else saved
  await page.getByLabel('Trần (US$ / ngày)').fill('2,50');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await expect(page.getByRole('alert')).toContainText('Cấu hình đã đổi ở nơi khác');
  await expect(page.getByLabel('Trần (US$ / ngày)')).toHaveValue('2,50');
  state.budget.daily_cap_micro_usd = 3_000_000; // the other window's value
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  await expect(page.getByText('Bản ghi trần số 8', {exact:false})).toBeVisible();
  // The kept draft is shown read-only next to the new value; nothing can overwrite revision 8 without a choice.
  const stale = page.locator('.ai-stale').filter({hasText:'Trần chi mỗi ngày vừa được đổi ở nơi khác'});
  await expect(stale).toContainText('US$3,00 mỗi ngày');
  await expect(stale).toContainText('US$ 2,50');
  await expect(page.getByLabel('Trần (US$ / ngày)')).toHaveValue('3,00');
  await expect(page.getByRole('button', {name:'Lưu trần'})).toBeDisabled();
  const sends = state.requests.filter(r => r.action === 'set_ai_budget_cap').length;
  await stale.getByRole('button', {name:'Áp lại chỉnh sửa của tôi'}).click();
  await expect(stale).toHaveCount(0);
  await expect(page.getByLabel('Trần (US$ / ngày)')).toHaveValue('2,50');
  expect(state.requests.filter(r => r.action === 'set_ai_budget_cap')).toHaveLength(sends); // re-basing sends nothing
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await expect(page.getByText('Đã lưu trần.', {exact:false})).toBeVisible();
  expect(state.requests.filter(r => r.action === 'set_ai_budget_cap').at(-1)).toMatchObject({expectedRevision:8, dailyCapMicroUsd:2_500_000, capEnabled:true});
});

test('a stale cap draft can be dropped, keeping the other window\'s value', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  state.budget.cap_revision = 8;
  state.budget.daily_cap_micro_usd = 3_000_000;
  await page.getByLabel('Trần (US$ / ngày)').fill('2,50');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  await page.getByRole('button', {name:'Bỏ thay đổi của tôi'}).click();
  await expect(page.locator('.ai-stale')).toHaveCount(0);
  await expect(page.getByLabel('Trần (US$ / ngày)')).toHaveValue('3,00');
  expect(state.requests.filter(r => r.action === 'set_ai_budget_cap')).toHaveLength(1);
});

test('a limits draft made before another window saved is held until the Owner re-bases it', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await page.getByLabel('Lượt mỗi người / 24 giờ').fill('12');
  state.config = {...state.config, global_daily_limit:200, version_no:3}; // another window saved V3
  await page.getByRole('button', {name:'Lưu cấu hình'}).click();
  await expect(page.getByRole('alert')).toContainText('Cấu hình đã đổi ở nơi khác');
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  const stale = page.locator('.ai-stale').filter({hasText:'Giới hạn lượt và độ dài vừa được đổi'});
  await expect(stale).toContainText('10 lượt mỗi người, 200 lượt toàn hệ thống');
  await expect(stale).toContainText('12 lượt mỗi người, 100 lượt toàn hệ thống');
  await expect(page.getByLabel('Lượt toàn hệ thống / 24 giờ')).toHaveValue('200');
  await expect(page.getByRole('button', {name:'Lưu cấu hình'})).toBeDisabled();
  await stale.getByRole('button', {name:'Áp lại chỉnh sửa của tôi'}).click();
  await page.getByRole('button', {name:'Lưu cấu hình'}).click();
  await expect(page.getByText('Đã lưu cấu hình AI · V4.')).toBeVisible();
  expect(state.requests.filter(r => r.action === 'save_ai').at(-1)?.config).toMatchObject({version_no:3, per_user_daily_limit:12});
});

test('a cap of US$1000 or more round-trips; the ambiguous 1.000 is refused, not guessed', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  const field = page.getByLabel('Trần (US$ / ngày)');
  await field.fill('1.000');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await expect(page.getByRole('alert')).toContainText('dễ đọc nhầm');
  expect(state.requests.some(r => r.action === 'set_ai_budget_cap')).toBe(false);
  await field.fill('1500');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await expect(page.getByText('Đã lưu trần.', {exact:false})).toBeVisible();
  await expect(field).toHaveValue('1500,00');
  await expect(page.locator('.ai-kpis')).toContainText('US$1.500,00'); // display may group; the input never does
  await page.getByRole('button', {name:'Lưu trần'}).click(); // saving the shown value again keeps US$1500
  await expect(page.getByText('Bản ghi trần số 9', {exact:false})).toBeVisible();
  expect(state.requests.filter(r => r.action === 'set_ai_budget_cap').map(r => r.dailyCapMicroUsd)).toEqual([1_500_000_000, 1_500_000_000]);
});

test('the limits form always saves through save_ai with a provider', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await page.getByLabel('Lượt mỗi người / 24 giờ').fill('12');
  await page.getByRole('button', {name:'Lưu cấu hình'}).click();
  await expect(page.getByText('Đã lưu cấu hình AI · V3.')).toBeVisible();
  const saves = state.requests.filter(r => r.action === 'save_ai');
  expect(saves).toHaveLength(1);
  expect(saves[0].config).toMatchObject({provider:'openrouter', enabled:false, per_user_daily_limit:12, version_no:2});
});

test('the master switch turns on with the first ready provider and a fresh price', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.locator('.ai-conditions .ai-chip.is-ok')).toHaveCount(4);
  await page.getByRole('switch').click();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  expect(state.requests.find(r => r.action === 'save_ai')?.config).toMatchObject({provider:'openrouter', model_id:'fictional/model-a', enabled:true});
});

test('the master switch stays current after leaving the AI tab and coming back', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await page.getByRole('switch').click();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', {name:'Hiển thị', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Trợ lý AI — Cổng và ngân sách'})).toHaveCount(0);
  await page.getByRole('button', {name:'Cấu hình AI', exact:true}).click();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.ai-header .ai-chip')).toHaveText('Đang bật');
  await page.getByRole('switch').click();
  await expect(page.getByText('Đã tắt Trợ lý AI.', {exact:false})).toBeVisible();
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  const saves = state.requests.filter(r => r.action === 'save_ai');
  expect(saves.map(s => [s.config.enabled, s.config.version_no])).toEqual([[true, 2], [false, 3]]);
});

test('the master switch stays locked and says what is missing without a ready provider', async ({page}) => {
  const state = makeState({providers:[provider('openrouter',{key:false}), provider('anthropic',{key:false}), provider('gemini',{key:false})]});
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.getByRole('switch')).toBeDisabled();
  await expect(page.getByText('Thiếu: một cổng sẵn sàng', {exact:true})).toBeVisible();
});

test('a failed budget read shows no old numbers and retries only on request', async ({page}) => {
  const state = makeState({override: body => body.action === 'read_ai_budget' ? {status:503, body:{error:'owner_service_unavailable'}} : undefined});
  await installFake(page, state);
  await page.goto('/?workspace=owner');
  await page.getByRole('button', {name:'Cấu hình AI', exact:true}).click();
  await expect(page.getByText('Không đọc được cấu hình AI. Thử lại.')).toBeVisible();
  await expect(page.locator('.ai-kpis')).toHaveCount(0);
  await expect(page.getByRole('switch')).toHaveCount(0);
  const reads = state.requests.length;
  await page.waitForTimeout(800);
  expect(state.requests.length).toBe(reads); // no automatic retry
  state.override = undefined;
  await page.getByRole('button', {name:'Thử lại'}).click();
  await expect(page.getByText('Tiền hôm nay (ước tính)')).toBeVisible();
});

test('reordering providers moves focus with the row, announces the position and saves the full order', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await expect(page.getByRole('button', {name:'Đưa OpenRouter lên (đang ở đầu)'})).toBeDisabled();
  await page.getByRole('button', {name:'Đưa OpenRouter xuống', exact:true}).click();
  await expect(page.getByRole('button', {name:'Đưa OpenRouter xuống', exact:true})).toBeFocused();
  await expect(page.locator('.ai-sr[aria-live]')).toHaveText('OpenRouter, vị trí 2 trên 3');
  await expect(page.locator('.ai-provider h3').first()).toHaveText('Anthropic');
  await page.getByRole('button', {name:'Lưu thứ tự'}).click();
  await expect(page.getByText('Đã lưu thứ tự.', {exact:false})).toBeVisible();
  expect(state.requests.find(r => r.action === 'set_ai_priority')).toEqual({action:'set_ai_priority', expectedRevision:4,
    providers:['anthropic','openrouter','gemini'], models:[{provider:'openrouter',modelId:'fictional/model-a'},{provider:'anthropic',modelId:'claude-fictional-1'}]});
});

test('a priority conflict keeps the unsaved order', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  state.budget.priority.revision = 5;
  await page.getByRole('button', {name:'Đưa Gemini lên', exact:true}).click();
  await page.getByRole('button', {name:'Lưu thứ tự'}).click();
  await expect(page.getByRole('alert')).toContainText('Cấu hình đã đổi ở nơi khác');
  await expect(page.locator('.ai-provider h3').nth(1)).toHaveText('Gemini');
  state.budget.priority.providers = ['anthropic','openrouter','gemini']; // the other window's order
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  // The list shows what is saved now; the kept draft is read-only beside it and saving waits for a choice.
  await expect(page.locator('.ai-provider h3').first()).toHaveText('Anthropic');
  const stale = page.locator('.ai-stale').filter({hasText:'Thứ tự cổng và model vừa được đổi ở nơi khác'});
  await expect(stale).toContainText('Anthropic (claude-fictional-1) → OpenRouter (fictional/model-a) → Gemini');
  await expect(stale).toContainText('OpenRouter (fictional/model-a) → Gemini → Anthropic (claude-fictional-1)');
  await expect(page.getByRole('button', {name:'Lưu thứ tự'})).toBeDisabled();
  await expect(page.getByRole('button', {name:'Đưa Anthropic xuống', exact:true})).toBeDisabled();
  await stale.getByRole('button', {name:'Áp lại chỉnh sửa của tôi'}).click();
  await expect(page.locator('.ai-provider h3').nth(1)).toHaveText('Gemini');
  await expect(page.getByText('Thứ tự có thay đổi chưa lưu.', {exact:false})).toBeVisible();
  await page.getByRole('button', {name:'Lưu thứ tự'}).click();
  await expect(page.getByText('Đã lưu thứ tự.', {exact:false})).toBeVisible();
  expect(state.requests.filter(r => r.action === 'set_ai_priority').at(-1)).toMatchObject({expectedRevision:5, providers:['openrouter','gemini','anthropic']});
});

test('model_not_listed on save marks the model and offers another one from the live list', async ({page}) => {
  const state = makeState({override: body => body.action === 'set_ai_priority' ? {status:400, body:{error:'model_not_listed', provider:'anthropic', modelId:'claude-fictional-1'}} : undefined});
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.getByRole('button', {name:'Đưa OpenRouter xuống', exact:true}).click();
  await page.getByRole('button', {name:'Lưu thứ tự'}).click();
  await expect(page.getByRole('alert')).toContainText('Model claude-fictional-1 không còn trong danh sách của Anthropic — chọn model khác.');
  await expect(page.getByText('Model này không còn trong danh sách của nhà cung cấp — chọn model khác')).toBeVisible();
  await expect(page.getByRole('button', {name:'Chọn model khác…'})).toBeVisible();
});

test('adding a model picks only from the live list, saves its price and appends it to the draft order', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  const card = page.locator('#ai-provider-openrouter');
  await card.getByRole('button', {name:'+ Thêm model…'}).click();
  const dialog = page.getByRole('dialog', {name:'Thêm model cho OpenRouter'});
  await expect(dialog.getByRole('textbox', {name:'Model'})).toHaveCount(0); // no free-text model id
  await expect(dialog.getByRole('radio', {name:/Fictional Model A/})).toBeDisabled();
  await expect(dialog.getByText('đã có trong danh sách của bạn')).toBeVisible();
  await dialog.getByLabel('Tìm model').fill('model b');
  await expect(dialog.getByText('3 model · 1 khớp', {exact:false})).toBeVisible();
  await dialog.getByRole('radio', {name:/Fictional Model B/}).check();
  await expect(dialog.getByText('giá cổng báo: US$0,25 / US$1,00')).toBeVisible();
  await dialog.getByLabel('Giá vào (US$ / 1 triệu token)').fill('0,25');
  await dialog.getByLabel('Giá ra (US$ / 1 triệu token)').fill('1');
  await dialog.getByLabel('Link trang giá (https)').fill('https://openrouter.example.test/models');
  await dialog.getByRole('button', {name:'Thêm vào cuối danh sách'}).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'set_ai_model_price')).toMatchObject({provider:'openrouter', modelId:'fictional/model-b',
    inputMicroUsdPerMtok:250_000, outputMicroUsdPerMtok:1_000_000, expectedRevision:0, confirmLargeChange:false, confirmUnchangedReverified:false, freeTier:false});
  await expect(card.locator('tbody tr')).toHaveCount(2);
  await expect(page.getByRole('button', {name:'Lưu thứ tự'})).toBeEnabled();
});

test('a truncated live list says so and an absent model is unchecked, not gone', async ({page}) => {
  const state = makeState();
  state.models.anthropic = {status:200, body:{provider:'anthropic', truncated:true, models:[{id:'claude-other',name:'Claude Other'}]}};
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  const card = page.locator('#ai-provider-anthropic');
  await expect(card.getByText(/màn chỉ nhận 1 model đầu/)).toBeVisible();
  await expect(card.getByText('chưa kiểm được với danh sách', {exact:true})).toBeVisible();
  await expect(card.getByText('Model này không còn trong danh sách', {exact:false})).toHaveCount(0);
});

test('a large price change asks for confirmation before resending with the flag', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-openrouter').getByRole('button', {name:'Sửa giá'}).click();
  const dialog = page.getByRole('dialog', {name:'Sửa giá · OpenRouter'});
  await dialog.getByLabel('Giá ra (US$ / 1 triệu token)').fill('2,80');
  await dialog.getByRole('button', {name:'Lưu giá'}).click();
  const confirm = page.getByRole('dialog', {name:'Giá mới khác hơn 5 lần'});
  await expect(confirm).toContainText('US$0,28 → US$2,80 (gấp 10 lần)');
  await expect(confirm.getByRole('button', {name:'Lưu giá mới'})).toBeDisabled();
  await confirm.getByRole('checkbox').check();
  await confirm.getByRole('button', {name:'Lưu giá mới'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const prices = state.requests.filter(r => r.action === 'set_ai_model_price');
  expect(prices.map(p => p.confirmLargeChange)).toEqual([false, true]);
});

test('a switch between free and paid is named as such, never as "gấp 0 lần"', async ({page}) => {
  const state = makeState();
  state.override = body => body.action === 'set_ai_model_price' && !body.confirmLargeChange
    ? {status:409, body:{error:'price_change_unconfirmed', confirmationRequired:'large_change'}} : undefined;
  state.budget.prices = [price('openrouter','fictional/model-a',0,0,{free_tier:true}), state.budget.prices[1]];
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-openrouter').getByRole('button', {name:'Sửa giá'}).click();
  const dialog = page.getByRole('dialog', {name:'Sửa giá · OpenRouter'});
  await dialog.getByLabel('Giá vào (US$ / 1 triệu token)').fill('0,14');
  await dialog.getByLabel('Giá ra (US$ / 1 triệu token)').fill('0,28');
  await dialog.getByRole('button', {name:'Lưu giá'}).click();
  const confirm = page.getByRole('dialog', {name:'Đổi giữa miễn phí và trả phí'});
  await expect(confirm).toContainText('Miễn phí (giá 0) → US$0,28 (đổi giữa miễn phí và trả phí)');
  await expect(confirm).not.toContainText('gấp');
});

test('the viewing date cannot be after today in Vietnam, and a server refusal says what to check', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-openrouter').getByRole('button', {name:'Sửa giá'}).click();
  const dialog = page.getByRole('dialog', {name:'Sửa giá · OpenRouter'});
  const date = dialog.getByLabel('Ngày bạn xem giá');
  const today = await date.inputValue();
  await expect(date).toHaveAttribute('max', today);
  await date.fill('2999-01-01');
  await dialog.getByRole('button', {name:'Lưu giá'}).click();
  await expect(dialog.getByRole('alert')).toContainText('Ngày xem giá không được sau hôm nay (giờ Việt Nam).');
  expect(state.requests.some(r => r.action === 'set_ai_model_price')).toBe(false);
  state.override = body => body.action === 'set_ai_model_price' ? {status:400, body:{error:'request_rejected'}} : undefined;
  await date.fill(today);
  await dialog.getByLabel('Giá ra (US$ / 1 triệu token)').fill('0,30');
  await dialog.getByRole('button', {name:'Lưu giá'}).click();
  await expect(dialog.getByRole('alert')).toContainText('ngày xem giá (không sau hôm nay, giờ Việt Nam)');
});

test('"+ Thêm model" stops at 30 models before any price is saved', async ({page}) => {
  const state = makeState();
  const extra = Array.from({length:28}, (_, i) => ({provider:'anthropic', model_id:`claude-fictional-x${i}`}));
  state.budget.priority.models = [...state.budget.priority.models, ...extra];
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  for (const id of ['openrouter','anthropic']) {
    const card = page.locator(`#ai-provider-${id}`);
    await expect(card.getByRole('button', {name:'+ Thêm model…'})).toBeDisabled();
    await expect(card.getByText('Đã đủ 30 model trên cả ba cổng', {exact:false})).toBeVisible();
  }
  expect(state.requests.some(r => r.action === 'set_ai_model_price')).toBe(false);
});

test('the fee shown comes from the server row, and the environment chip claims nothing about spending', async ({page}) => {
  const state = makeState();
  state.budget.prices = [price('openrouter','fictional/model-a',140_000,280_000,{fee_factor:1.08}), state.budget.prices[1]];
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.getByText('qua OpenRouter cộng phí nạp 8% (theo máy chủ)', {exact:false})).toBeVisible();
  await expect(page.locator('.ai-conditions')).toContainText('môi trường: staging');
  await expect(page.getByText('Cổng chi tiền do máy chủ quyết định', {exact:false})).toBeVisible();
  await order(page).click();
  await expect(page.locator('#ai-provider-openrouter')).toContainText('tính cả phí 8%: US$0,151 / US$0,302');
  await expect(page.locator('#ai-provider-openrouter')).not.toContainText('5,5%');
});

test('an action that arrives while another is in flight is not sent and says so', async ({page}) => {
  const state = makeState();
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  state.override = async body => { if (body.action === 'set_ai_budget_cap') await gate; return undefined; };
  await installFake(page, state);
  await openAiTab(page);
  await page.getByLabel('Trần (US$ / ngày)').fill('2');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  // The limits form is submitted directly (its button is disabled while busy): the panel must not drop it silently.
  await page.evaluate(() => (document.querySelector('.owner-ai-form') as HTMLFormElement).requestSubmit());
  await expect(page.getByText('Đang có thao tác khác, đợi xong rồi thử lại.', {exact:false})).toBeVisible();
  expect(state.requests.some(r => r.action === 'save_ai')).toBe(false);
  release();
  await expect(page.getByText('Đã lưu trần.', {exact:false})).toBeVisible();
  expect(state.requests.some(r => r.action === 'save_ai')).toBe(false);
});

test('dialog keyboard: focus follows each stage, Tab stays inside after a click on text, Escape steps back and returns focus', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  const opener = page.locator('#ai-provider-openrouter').getByRole('button', {name:'Sửa giá'});
  await opener.click();
  const priceDialog = page.getByRole('dialog', {name:'Sửa giá · OpenRouter'});
  await expect(priceDialog.getByRole('button', {name:'Huỷ'})).toBeFocused();
  await priceDialog.getByLabel('Giá ra (US$ / 1 triệu token)').fill('2,80');
  await priceDialog.getByRole('button', {name:'Lưu giá'}).click();
  // Stage swap to dialog 4: the first focus is its safe button, not the removed "Lưu giá".
  const large = page.getByRole('dialog', {name:'Giá mới khác hơn 5 lần'});
  await expect(large.getByRole('button', {name:'Sửa lại'})).toBeFocused();
  const focusInDialog = () => page.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('[role="dialog"]')));
  for (let i = 0; i < 4; i += 1) { await page.keyboard.press('Tab'); expect(await focusInDialog()).toBe(true); }
  await page.keyboard.press('Shift+Tab');
  expect(await focusInDialog()).toBe(true);
  // A click on plain dialog text: Tab and Escape still work.
  await large.locator('p').first().click();
  await page.keyboard.press('Tab');
  expect(await focusInDialog()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(large).toHaveCount(0);
  await expect(priceDialog.getByRole('button', {name:'Huỷ'})).toBeFocused(); // back to the price stage, focus on its safe button
  await priceDialog.locator('code').first().click();
  await page.keyboard.press('Shift+Tab');
  expect(await focusInDialog()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(state.requests.filter(r => r.action === 'set_ai_model_price')).toHaveLength(1);
});

test('a dialog cannot be cancelled while its request is in flight', async ({page}) => {
  const state = makeState();
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  state.override = async body => { if (body.action === 'set_ai_budget_cap') await gate; return undefined; };
  await installFake(page, state);
  await openAiTab(page);
  await page.getByRole('radio', {name:/Không đặt trần/}).click();
  const dialog = page.getByRole('dialog', {name:'Bỏ trần chi mỗi ngày?'});
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', {name:'Bỏ trần'}).click();
  await expect(dialog.getByRole('button', {name:'Giữ trần'})).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Đã bỏ trần chi mỗi ngày.')).toBeVisible();
});

test('a stale price is re-verified through dialog 5', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  const card = page.locator('#ai-provider-anthropic');
  await expect(card.getByText('Giá cũ hơn 30 ngày — đang chặn')).toBeVisible();
  await card.getByRole('button', {name:'Xem lại giá'}).click();
  await page.getByRole('dialog').getByRole('button', {name:'Lưu giá'}).click();
  const confirm = page.getByRole('dialog', {name:'Giá không đổi: xác nhận đã xem lại?'});
  await expect(confirm.getByRole('button', {name:'Huỷ'})).toBeFocused(); // same component type, new stage key: focus moved
  await expect(confirm).toContainText('US$3,00 / US$15,00');
  await confirm.getByRole('button', {name:'Đã xem lại, lưu'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.requests.filter(r => r.action === 'set_ai_model_price').map(p => p.confirmUnchangedReverified)).toEqual([false, true]);
});

test('Gemini free-tier test: two unticked boxes, then the banner and the expiry in Vietnam time', async ({page}) => {
  const state = makeState({providers:[provider('openrouter'), provider('anthropic'), provider('gemini',{privacy:true, mode:'none'})]});
  state.models.gemini = {status:200, body:{provider:'gemini', truncated:false, models:[{id:'gemini-fictional-flash',name:'Gemini Fictional Flash'}]}};
  state.override = (body, s) => {
    if (body.action === 'set_ai_provider_ack' && body.kind === 'free_tier_test' && body.acknowledged) {
      const end = inDays(30);
      s.providers[2] = provider('gemini',{privacy:true, mode:'free_test', freeTierExpiresAt:end});
      s.budget.acknowledgements.push({provider:'gemini',ack_kind:'free_tier_test',text_version:body.textVersion,key_fingerprint:FP.gemini,acknowledged_at:new Date().toISOString(),expires_at:end,expired:false});
      return {status:200, body:{acknowledgement:{expires_at:end}, freeTierExpiresAt:end}};
    }
    return undefined;
  };
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await expect(page.getByText('Gemini có khóa (dấu', {exact:false})).toBeVisible();
  await page.getByRole('button', {name:'Bật chế độ thử nghiệm…'}).click();
  const dialog = page.getByRole('dialog', {name:'Dùng Gemini gói miễn phí cho nhóm thử?'});
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  for (const box of await dialog.getByRole('checkbox').all()) await expect(box).not.toBeChecked();
  await expect(dialog.getByRole('button', {name:'Bật chế độ thử nghiệm'})).toBeDisabled();
  await dialog.getByRole('checkbox').first().check();
  await expect(dialog.getByRole('button', {name:'Bật chế độ thử nghiệm'})).toBeDisabled();
  await dialog.getByRole('checkbox').nth(1).check();
  await dialog.getByRole('button', {name:'Bật chế độ thử nghiệm'}).click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests.find(r => r.action === 'set_ai_provider_ack')).toEqual({action:'set_ai_provider_ack', provider:'gemini', kind:'free_tier_test', acknowledged:true, textVersion:'gemini-free-tier-test-plan-2026-12-05'});
  await expect(page.locator('#ai-provider-gemini').getByText(/Sẵn sàng · thử nghiệm miễn phí · còn (29|30) ngày/)).toBeVisible();
  await expect(page.locator('.ai-banner')).toContainText('Gemini đang ở chế độ thử nghiệm miễn phí:');
  await expect(page.locator('.ai-banner')).toContainText(/Hết hạn \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(còn (29|30) ngày\)/);
});

test('expiring soon: the reminder offers dialog 9 and "Để hết hạn" only hides the reminder', async ({page}) => {
  const end = inDays(5.5);
  const state = makeState({providers:[provider('openrouter'), provider('anthropic'), provider('gemini',{mode:'free_test', freeTierExpiresAt:end})]});
  state.budget.acknowledgements.push({provider:'gemini',ack_kind:'free_tier_test',text_version:'gemini-free-tier-test-plan-2026-12-05',key_fingerprint:FP.gemini,acknowledged_at:inDays(-24.5),expires_at:end,expired:false});
  state.models.gemini = {status:200, body:{provider:'gemini', truncated:false, models:[]}};
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.getByText(/Sắp hết hạn: .* \(còn 5 ngày\)\./)).toBeVisible();
  await page.getByRole('button', {name:'Ghi lại (kiểm lại)…'}).first().click();
  const dialog = page.getByRole('dialog', {name:'Dùng tiếp Gemini gói miễn phí thêm 30 ngày?'});
  await expect(dialog.locator('.ai-chip.is-ok')).toHaveCount(2);
  await expect(dialog.getByRole('checkbox')).toHaveCount(3);
  await expect(dialog.getByRole('button', {name:'Ghi lại 30 ngày'})).toBeDisabled();
  await dialog.getByRole('button', {name:'Huỷ'}).click();
  await page.getByRole('button', {name:'Để hết hạn'}).click();
  await expect(page.getByText(/Sắp hết hạn:/)).toHaveCount(0);
  await expect(page.locator('.ai-banner')).toBeVisible(); // the mode itself is unchanged
  expect(state.requests.some(r => r.action === 'set_ai_provider_ack')).toBe(false);
});

test('expired free-tier test shows the off state in Overview and on the Gemini card', async ({page}) => {
  const end = inDays(-1);
  const state = makeState({providers:[provider('openrouter'), provider('anthropic'), provider('gemini',{mode:'none', freeTierExpiresAt:end, freeTierExpired:true})]});
  state.budget.acknowledgements.push({provider:'gemini',ack_kind:'free_tier_test',text_version:'gemini-free-tier-test-plan-2026-12-05',key_fingerprint:FP.gemini,acknowledged_at:inDays(-31),expires_at:end,expired:true});
  await installFake(page, state);
  await openAiTab(page);
  await expect(page.getByText('Chế độ thử nghiệm của Gemini đã hết hạn lúc', {exact:false})).toBeVisible();
  await expect(page.getByText('(có lúc Gemini đã hết hạn thử nghiệm)', {exact:false})).toBeVisible();
  await expect(page.locator('.ai-banner')).toHaveCount(0);
  await order(page).click();
  await expect(page.locator('#ai-provider-gemini .ai-provider-head')).toContainText('Tắt: hết hạn thử nghiệm');
  await expect(page.locator('#ai-provider-gemini').getByRole('button', {name:'Xác nhận gói trả phí…'})).toBeVisible();
});

test('an unknown acknowledgement result is never resent and blocks acknowledgements until reload', async ({page}) => {
  const state = makeState({providers:[provider('openrouter'), provider('anthropic',{privacy:false}), provider('gemini',{key:false})]});
  state.override = body => body.action === 'set_ai_provider_ack' ? {status:503, body:{error:'owner_service_unavailable'}} : undefined;
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'}).click();
  const dialog = page.getByRole('dialog', {name:'Xác nhận quyền riêng tư · Anthropic'});
  await expect(dialog).toContainText('Tôi hiểu rằng khi Trợ lý AI gọi thẳng Anthropic:');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', {name:'Ghi xác nhận'}).click();
  await expect(page.getByRole('alert')).toContainText('Chưa rõ thao tác đã được lưu hay chưa.');
  await expect(page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'})).toBeDisabled();
  await page.waitForTimeout(800);
  expect(state.requests.filter(r => r.action === 'set_ai_provider_ack')).toHaveLength(1);
  // A reload whose budget read fails keeps the block (the record may still exist) and keeps the screen.
  state.override = body => body.action === 'read_ai_budget' ? {status:503, body:{error:'owner_service_unavailable'}} : undefined;
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  await expect(page.getByRole('alert')).toContainText('Chưa đọc lại được số mới.');
  await expect(page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'})).toBeDisabled();
  state.override = undefined;
  await page.getByRole('alert').getByRole('button', {name:'Tải lại'}).click();
  await expect(page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'})).toBeEnabled();
});

test('a failed re-read after a successful save keeps the screen and the success notice', async ({page}) => {
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  state.override = body => body.action === 'read_ai_budget' ? {status:503, body:{error:'owner_service_unavailable'}} : undefined;
  await page.getByLabel('Trần (US$ / ngày)').fill('2');
  await page.getByRole('button', {name:'Lưu trần'}).click();
  await expect(page.getByText('Đã lưu trần.', {exact:false})).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Chưa đọc lại được số mới.');
  await expect(page.locator('.ai-kpis')).toBeVisible();
  await expect(page.getByRole('switch')).toBeVisible();
});

test('the version captured when the dialog opened is sent; a server change meanwhile gives ack_text_outdated and records nothing', async ({page}) => {
  const state = makeState({providers:[provider('openrouter'), provider('anthropic',{privacy:false}), provider('gemini',{key:false})]});
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Bản chữ anthropic-ack-plan-2026-12-05');
  state.providers[1].ackTextVersion = 'anthropic-ack-plan-2027-01-09'; // the server's wording changes while the dialog is open
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', {name:'Ghi xác nhận'}).click();
  await expect(dialog.getByRole('alert')).toContainText('Bản chữ xác nhận vừa đổi ở máy chủ.');
  const acks = state.requests.filter(r => r.action === 'set_ai_provider_ack');
  expect(acks).toEqual([{action:'set_ai_provider_ack', provider:'anthropic', kind:'privacy', acknowledged:true, textVersion:'anthropic-ack-plan-2026-12-05'}]);
  // Nothing new was recorded: the only Anthropic row is the seeded one with the old version.
  expect(state.budget.acknowledgements.filter((a: {provider: string}) => a.provider === 'anthropic').map((a: {text_version: string}) => a.text_version)).toEqual(['anthropic-ack-plan-2026-12-05']);
});

test('a server text version this screen does not carry locks the dialog and sends nothing', async ({page}) => {
  const state = makeState({providers:[provider('openrouter'), provider('anthropic',{privacy:false}), provider('gemini',{key:false})]});
  state.providers[1].ackTextVersion = 'anthropic-ack-plan-2027-01-09';
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  await page.locator('#ai-provider-anthropic').getByRole('button', {name:'Đọc và xác nhận…'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Chữ xác nhận đã đổi, tải lại.');
  await expect(dialog.getByRole('button', {name:'Tải lại trang'})).toBeVisible();
  await dialog.getByRole('checkbox').check();
  await expect(dialog.getByRole('button', {name:'Ghi xác nhận'})).toBeDisabled();
  await page.waitForTimeout(300);
  expect(state.requests.some(r => r.action === 'set_ai_provider_ack')).toBe(false);
});

test('the AI screen works at phone width without horizontal scrolling', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  const state = makeState();
  await installFake(page, state);
  await openAiTab(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBeLessThanOrEqual(1);
  await order(page).click();
  await expect(page.locator('#ai-provider-openrouter')).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(1);
  await page.getByRole('button', {name:/Khi lỗi thì sao\?/}).click();
  await expect(page.getByRole('heading', {name:'Khi lỗi thì sao?'})).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(1);
});

// W2 (9/12): the Anthropic list error names the classified cause; a generic refusal shows only its HTTP code and closed type.
test('the Anthropic model list error names the classified cause and never shows provider text', async ({page}) => {
  const state = makeState();
  state.models.anthropic = {status:503, body:{error:'models_unavailable', reason:'workspace_not_found'}};
  await installFake(page, state);
  await openAiTab(page);
  await order(page).click();
  const section = page.locator('#ai-provider-anthropic');
  const status = section.locator('.ai-list-status.is-bad');
  await expect(status).toContainText('Anthropic không tìm thấy workspace trong ANTHROPIC_WORKSPACE_ID bằng khóa này');
  state.models.anthropic = {status:503, body:{error:'models_unavailable', reason:'request_rejected', httpStatus:400, providerErrorType:'invalid_request_error'}};
  await status.getByRole('button', {name:'Thử lại'}).click();
  await expect(status).toHaveText(/^Anthropic trả HTTP 400 \(invalid_request_error\)\. Ghi lại mã này và báo kỹ thuật\./);
  // A forged type is never shown as sent.
  state.models.anthropic = {status:503, body:{error:'models_unavailable', reason:'request_rejected', httpStatus:404, providerErrorType:'sk-ant-fixture-never-shown'}};
  await status.getByRole('button', {name:'Thử lại'}).click();
  await expect(status).toHaveText(/^Anthropic trả HTTP 404 \(other\)\./);
  await expect(page.getByText('sk-ant-fixture-never-shown')).toHaveCount(0);
});
