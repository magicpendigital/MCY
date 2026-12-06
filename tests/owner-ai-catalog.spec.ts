import { expect, test, type Page } from '@playwright/test';
import { installFake, makeState, openAiTab, price, type FakeState, type Json } from './support/aiOwnerFake';

// Slice U1 (boards AI10 "Cho AI chọn" and AI10b "Chính → Dự phòng 1 → Dự phòng 2") against a fictional control plane.
// UI evidence only: it proves nothing about RLS, the real Edge function, providers or real devices.

const NECK = '2050143042e5e4662d835c3e8521fc3741c2a8ab1fc90729511a431a929654a2';
const OLD = 'a'.repeat(64);
const chutSequences = [
  {id:'chut-neck-shoulders', version:NECK, durationSeconds:117},
  {id:'chut-back', version:'175c123ea1f8dfe03a4fd74c1fdbbda87e704037f1d8ade4d26e78c45ee71001', durationSeconds:149},
  {id:'chut-hips-legs', version:'a93bc2ae8ee9e60b2b3b309d30802ecc8fbdf9c5e07c5e6f2c38b67c135a8091', durationSeconds:126},
  {id:'chut-whole-body', version:'729437941ccdf781f77417dc90b20d1ac47710e6a50510d298ff7fabd66a1789', durationSeconds:152},
];
const meta = (over: Json = {}) => ({locale:'vi-VN', durationSeconds:117, pace:'slow', guidance:'less', floorContact:false, energy:['Thấp'], intents:['Thả lỏng'], regionCodes:['neck'], ...over});

type Catalog = {rows: Json[]; events: Json[]; lessons: Json[]; durationLabel: string | null; setReply?: {status: number; body: Json}};

function withCatalog(catalog: Catalog): FakeState {
  return makeState({override: (body) => {
    switch (body.action) {
      case 'read_ai_catalog': return {status:200, body:{rows:catalog.rows, truncated:false, events:catalog.events, chutSequences}};
      case 'list_content': return {status:200, body:{items:catalog.lessons}};
      case 'read_tracking': return {status:200, body:{items:catalog.lessons.map(l => ({item_id:l.item_id, shown_seq:l.approved_seq, on_app:true, courses:[]}))}};
      case 'read_content': return {status:200, body:{version:{payload:{durationLabel:catalog.durationLabel}}}};
      case 'set_ai_catalog': {
        if (catalog.setReply) return catalog.setReply;
        const isChut = body.kind === 'chut_sequence';
        const version = isChut ? chutSequences.find(c => c.id === body.itemId)!.version : 'l'.repeat(63) + String(body.seq);
        catalog.rows = catalog.rows.filter(r => !(r.kind === body.kind && r.item_id === body.itemId && r.content_version === version));
        catalog.rows.push({kind:body.kind, item_id:body.itemId, content_version:version, seq:isChut ? null : body.seq, ai_eligible:body.eligible,
          meta:body.eligible ? body.meta : null, updated_at:new Date().toISOString(), effective:body.eligible});
        catalog.events.unshift({kind:body.kind, item_id:body.itemId, content_version:version, ai_eligible:body.eligible, meta:body.eligible ? body.meta : null, at:new Date().toISOString()});
        return {status:200, body:{receipt:{unchanged:false}}};
      }
    }
    return undefined;
  }});
}

const lessons = [
  {item_id:'les-breath', kind:'video_lesson', title:'Thở chậm buổi sáng', seq:1, approved_seq:1, status:'draft'},
  {item_id:'les-wait', kind:'video_lesson', title:'Bài đang chờ', seq:1, approved_seq:null, status:'submitted', review:{decision:'pending'}},
];

const openOrder = (page: Page) => page.getByRole('button', {name:/Thứ tự cổng và model/}).click();

async function openCatalog(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', {name:'Duyệt nội dung', exact:true}).click();
  await page.getByRole('button', {name:'Cho AI chọn', exact:true}).click();
}

test('empty state: nothing on, rule-based answers stay; the buttons filter the list', async ({page}) => {
  const state = withCatalog({rows:[], events:[], lessons, durationLabel:'1:57'});
  await installFake(page, state);
  await openCatalog(page);
  await expect(page.getByRole('heading', {name:'Chưa có mục nào được bật nên AI chưa chọn gì'})).toBeVisible();
  await page.getByRole('button', {name:'Xem 4 chuỗi Chút'}).click();
  await expect(page.getByRole('switch')).toHaveCount(4);
  await expect(page.getByRole('button', {name:'Chuỗi Chút', exact:true})).toHaveAttribute('aria-pressed', 'true');
  expect(state.requests.some(r => r.action === 'set_ai_catalog')).toBe(false);
});

test('switching a Chút sequence on goes through the label dialog and sends exactly the fixed labels', async ({page}) => {
  const catalog: Catalog = {rows:[], events:[], lessons, durationLabel:'1:57'};
  const state = withCatalog(catalog);
  await installFake(page, state);
  await openCatalog(page);
  await page.getByRole('button', {name:'Xem 4 chuỗi Chút'}).click();
  await page.getByRole('switch', {name:'Cho AI chọn: Chút · Cổ và vai'}).click();
  const dialog = page.getByRole('dialog', {name:/Nhãn cho AI · Chút · Cổ và vai/});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('1:57 · không sửa ở đây')).toBeVisible();
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await dialog.getByText('Hướng dẫn ít').click();
  await dialog.getByText('Thấp', {exact:true}).click();
  await dialog.getByText('Thả lỏng').click();
  await dialog.locator('label').filter({hasText:/^Cổ neck$/}).click();
  await dialog.locator('label').filter({hasText:/^Vai shoulder_\*$/}).click();
  await dialog.getByRole('group', {name:'Vai · bên'}).getByText('Hai bên').click();
  await expect(dialog.getByText('Học viên thấy:')).toContainText('Cổ và vai');
  await dialog.getByRole('button', {name:'Lưu và bật'}).click();
  await expect(dialog).toHaveCount(0);
  const sent = state.requests.find(r => r.action === 'set_ai_catalog');
  expect(sent).toEqual({action:'set_ai_catalog', kind:'chut_sequence', itemId:'chut-neck-shoulders', eligible:true,
    meta:meta({guidance:'less', regionCodes:['neck','shoulder_left','shoulder_right']})});
  await expect(page.getByText('Đang bật 1 / tối đa 50 mục · 1 đang dùng')).toBeVisible();
  await expect(page.getByRole('switch', {name:'Cho AI chọn: Chút · Cổ và vai'})).toHaveAttribute('aria-checked', 'true');
});

test('a lesson reads its length from the reviewed version; a missing length blocks saving', async ({page}) => {
  const state = withCatalog({rows:[], events:[], lessons, durationLabel:null});
  await installFake(page, state);
  await openCatalog(page);
  await page.getByRole('button', {name:'Xem bài đã duyệt'}).click();
  await expect(page.getByRole('switch', {name:/Bài đang chờ/})).toBeDisabled();
  await page.getByRole('switch', {name:'Cho AI chọn: Thở chậm buổi sáng'}).click();
  const dialog = page.getByRole('dialog', {name:/Thở chậm buổi sáng · bản 1/});
  await expect(dialog.getByText('Bài chưa có độ dài')).toBeVisible();
  await expect(dialog.getByRole('button', {name:'Lưu và bật'})).toBeDisabled();
  expect(state.requests.find(r => r.action === 'read_content')).toEqual({action:'read_content', itemId:'les-breath', seq:1});
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(state.requests.some(r => r.action === 'set_ai_catalog')).toBe(false);
});

test('switching off sends no labels; the 100-a-day refusal shows the board message and rereads', async ({page}) => {
  const catalog: Catalog = {rows:[{kind:'chut_sequence', item_id:'chut-neck-shoulders', content_version:NECK, seq:null, ai_eligible:true, meta:meta(), updated_at:new Date().toISOString(), effective:true}],
    events:[], lessons, durationLabel:'1:57', setReply:{status:429, body:{error:'content_limit_reached'}}};
  const state = withCatalog(catalog);
  await installFake(page, state);
  await openCatalog(page);
  await expect(page.getByText('Đang dùng', {exact:true})).toBeVisible();
  const reads = state.requests.filter(r => r.action === 'read_ai_catalog').length;
  await page.getByRole('switch', {name:'Cho AI chọn: Chút · Cổ và vai'}).click();
  await expect(page.getByRole('alert')).toContainText('Đã đổi 100 lần trong 24 giờ');
  expect(state.requests.filter(r => r.action === 'set_ai_catalog')).toEqual([{action:'set_ai_catalog', kind:'chut_sequence', itemId:'chut-neck-shoulders', eligible:false}]);
  await expect.poll(() => state.requests.filter(r => r.action === 'read_ai_catalog').length).toBeGreaterThan(reads);
  await expect(page.getByRole('switch', {name:'Cho AI chọn: Chút · Cổ và vai'})).toHaveAttribute('aria-checked', 'true');
});

test('keyboard focus stays on the switch through the save; an uncertain result does not claim nothing changed', async ({page}) => {
  const catalog: Catalog = {rows:[{kind:'chut_sequence', item_id:'chut-neck-shoulders', content_version:NECK, seq:null, ai_eligible:true, meta:meta(), updated_at:new Date().toISOString(), effective:true}],
    events:[], lessons, durationLabel:'1:57', setReply:{status:503, body:{error:'content_result_uncertain'}}};
  const state = withCatalog(catalog);
  await installFake(page, state);
  await openCatalog(page);
  const sw = page.getByRole('switch', {name:'Cho AI chọn: Chút · Cổ và vai'});
  await sw.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Chưa chắc đã lưu. Xem công tắc bên dưới');
  await expect(page.getByRole('alert')).not.toContainText('Không có gì đổi');
  await expect(sw).toBeFocused();
  await expect(sw).not.toHaveAttribute('aria-disabled', 'true');
});

test('a reviewed length outside 10 s – 60 min is explained, not a silently disabled button', async ({page}) => {
  const state = withCatalog({rows:[], events:[], lessons, durationLabel:'0:05'});
  await installFake(page, state);
  await openCatalog(page);
  await page.getByRole('button', {name:'Xem bài đã duyệt'}).click();
  await page.getByRole('switch', {name:'Cho AI chọn: Thở chậm buổi sáng'}).click();
  const dialog = page.getByRole('dialog', {name:/Thở chậm buổi sáng · bản 1/});
  await expect(dialog.getByText('Độ dài ngoài khoảng cho phép')).toBeVisible();
  await expect(dialog).toContainText('bài này dài 0:05');
  await expect(dialog.getByRole('button', {name:'Lưu và bật'})).toBeDisabled();
  expect(state.requests.some(r => r.action === 'set_ai_catalog')).toBe(false);
});

test('a changed Chút sequence asks to switch the new version on; the old one is shown dimmed', async ({page}) => {
  const state = withCatalog({rows:[{kind:'chut_sequence', item_id:'chut-neck-shoulders', content_version:OLD, seq:null, ai_eligible:true, meta:meta(), updated_at:new Date().toISOString(), effective:false}],
    events:[], lessons, durationLabel:'1:57'});
  await installFake(page, state);
  await openCatalog(page);
  await expect(page.getByText('Cần bật lại: chuỗi đã đổi')).toBeVisible();
  await expect(page.getByText('Thôi dùng', {exact:true})).toBeVisible();
  await expect(page.getByRole('note').first()).toContainText('Chút · Cổ và vai có phiên bản mới');
  await expect(page.getByRole('switch', {name:/Chút · Cổ và vai \(cũ\)/})).toBeDisabled();
});

test('"i" card shows the policy limits and closes with Escape back to its button; the log is read-only', async ({page}) => {
  const state = withCatalog({rows:[{kind:'chut_sequence', item_id:'chut-back', content_version:chutSequences[1].version, seq:null, ai_eligible:true, meta:meta({durationSeconds:149}), updated_at:new Date().toISOString(), effective:true}],
    events:[{kind:'chut_sequence', item_id:'chut-back', content_version:chutSequences[1].version, ai_eligible:true, meta:meta({durationSeconds:149}), at:'2026-12-03T02:14:00Z'}], lessons, durationLabel:'1:57'});
  await installFake(page, state);
  await openCatalog(page);
  const info = page.getByRole('button', {name:'Các giới hạn khác'});
  await info.click();
  const card = page.getByRole('dialog', {name:'Các giới hạn chặn lạm dụng'});
  await expect(card).toContainText('12');
  await expect(card).toContainText('100');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(info).toBeFocused();
  // The "Đóng" button is not inside the heading; a click outside closes the card.
  await page.getByRole('button', {name:'Cho AI chọn là gì'}).click();
  const what = page.getByRole('dialog', {name:'Cho AI chọn là gì'});
  await expect(what.getByRole('heading')).toHaveText('Cho AI chọn là gì');
  await expect(what).toContainText('Giới hạn 50 mục được kiểm ngay trên trang này');
  await page.getByRole('heading', {name:'Cho AI chọn', exact:true}).click();
  await expect(what).toHaveCount(0);
  const box = await info.boundingBox();
  expect(box && box.width).toBeLessThan(44);
  const target = await info.evaluate(el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el, '::after'); return r.width - parseFloat(s.left) - parseFloat(s.right); });
  expect(target).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', {name:'Nhật ký thay đổi'}).click();
  await expect(page.getByRole('heading', {name:'Nhật ký · Cho AI chọn'})).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('3/12 09:14');
  await expect(page.locator('tbody tr')).toContainText('Nhịp chậm · Hướng dẫn ít');
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('a non-Owner sees only the refusal, no list and no switch', async ({page}) => {
  const state = makeState({override: (body) => body.action === 'read_ai_catalog' || body.action === 'list_content' || body.action === 'read_tracking'
    ? {status:403, body:{error:'owner_access_required'}} : undefined});
  await installFake(page, state);
  await openCatalog(page);
  await expect(page.getByText('Chỉ Owner mở được trang này')).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('AI10b chain: only the main tier is set, the fixed limits read 3 / 40 s / 120 s', async ({page}) => {
  await installFake(page, makeState());
  await openAiTab(page);
  await openOrder(page);
  const chain = page.locator('.aic-chainbox');
  await expect(chain.getByLabel('Thứ tự thử')).toContainText('Chính→Dự phòng 1→Dự phòng 2→gợi ý theo quy tắc');
  await expect(chain.locator('.aic-pr').nth(0)).toContainText('OpenRouter · fictional/model-a');
  await expect(chain.locator('.aic-pr').nth(0)).toContainText('Sẵn sàng');
  await expect(chain.locator('.aic-pr').nth(1)).toContainText('Chưa đặt');
  await expect(chain.getByRole('note')).toContainText('Mới đặt Chính.');
  await expect(chain.locator('.aic-tim')).toContainText('3lượt tối đa40 smỗi lượt120 stổng cả lượt');
  await chain.getByRole('button', {name:'Dự phòng hoạt động thế nào'}).click();
  await expect(page.getByRole('dialog', {name:'Dự phòng hoạt động thế nào'})).not.toContainText('45 giây');
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name:/Khi lỗi thì sao\?/}).click();
  await expect(page.getByText(/tối đa 3 lần thử một lượt; tổng chờ tối đa 120 giây; mỗi lần thử tối đa 40 giây/)).toHaveCount(1);
});

test('AI10b chain: with fresh prices the three tiers fill in the Owner order', async ({page}) => {
  const state = makeState();
  state.budget.prices = [price('openrouter','fictional/model-a',140_000,280_000), price('openrouter','fictional/model-b',250_000,1_000_000), price('anthropic','claude-fictional-1',3_000_000,15_000_000)];
  state.budget.priority.models = [{provider:'openrouter',model_id:'fictional/model-a'},{provider:'anthropic',model_id:'claude-fictional-1'},{provider:'openrouter',model_id:'fictional/model-b'}];
  await installFake(page, state);
  await openAiTab(page);
  await openOrder(page);
  const rows = page.locator('.aic-chainbox .aic-pr');
  await expect(rows.nth(0)).toContainText('fictional/model-a');
  await expect(rows.nth(1)).toContainText('fictional/model-b');
  await expect(rows.nth(2)).toContainText('claude-fictional-1');
  await expect(page.locator('.aic-chainbox').getByRole('note')).toHaveCount(0);
});
