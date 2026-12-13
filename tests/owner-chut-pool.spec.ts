import { expect, test, type Page } from '@playwright/test';
import { installFake, makeState, type FakeState, type Json } from './support/aiOwnerFake';

// CL4 board "Kho bài cho Chút" against a fictional control plane. UI evidence only: it proves nothing about RLS, the real Edge
// function, the public file or real devices.

type Pool = { global: boolean; rows: Json[]; lessons: Json[]; setReply?: { status: number; body: Json } };
const lesson = (item_id: string, title: string, approved_seq: number | null, labels_missing: string[] = []) => ({ item_id, kind: 'video_lesson', title, seq: approved_seq ?? 1, approved_seq, labels_missing });

function withPool(pool: Pool): FakeState {
  return makeState({ override: (body) => {
    switch (body.action) {
      case 'read_chut_pool': return { status: 200, body: { global: pool.global, rows: pool.rows, truncated: false, events: [] } };
      case 'list_content': return { status: 200, body: { items: pool.lessons } };
      case 'set_chut_pool_global': pool.global = body.enabled; return { status: 200, body: { receipt: { unchanged: false }, snapshotSynced: true } };
      case 'set_chut_pool': {
        if (pool.setReply) return pool.setReply;
        pool.rows = pool.rows.filter(r => !(r.item_id === body.itemId && r.seq === body.seq));
        pool.rows.push({ item_id: body.itemId, seq: body.seq, enabled: body.enabled, effective: body.enabled, areas: ['back'], updated_at: new Date().toISOString() });
        return { status: 200, body: { receipt: { unchanged: false }, snapshotSynced: true } };
      }
      case 'sync_content_snapshot': return { status: 200, body: { synced: true } };
    }
    return undefined;
  } });
}

const lessons = [
  lesson('les-a', 'Thả lỏng vai', 1), lesson('les-b', 'Bài thiếu nhãn', 1, ['pace', 'floorContact']), lesson('les-c', 'Bài chưa duyệt', null),
];

async function openPool(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Duyệt nội dung', exact: true }).click();
  await page.getByRole('button', { name: 'Kho bài cho Chút', exact: true }).click();
}

test('empty pool says so, the global switch starts off and a lesson needs one tap each', async ({ page }) => {
  const pool: Pool = { global: false, rows: [], lessons };
  const state = withPool(pool);
  await installFake(page, state);
  await openPool(page);
  await expect(page.getByRole('heading', { name: 'Kho bài cho Chút', exact: true })).toBeVisible();
  await expect(page.getByText('Chưa có bài nào được bật. Chút đang dùng 15 bài cố định.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Chút dùng kho bài' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('button', { name: /bật tất cả/i })).toHaveCount(0);
  await expect(page.getByText('Chưa bật được: bài còn thiếu nhãn nhịp, nằm sàn.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Cho Chút dùng: Bài thiếu nhãn' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Cho Chút dùng: Bài chưa duyệt' })).toBeDisabled();
  await expect(page.getByText('1 bài đủ nhãn, chưa bật cho Chút.')).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Cho Chút dùng: Thả lỏng vai' });
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(state.requests.filter(r => r.action === 'set_chut_pool')).toEqual([{ action: 'set_chut_pool', itemId: 'les-a', seq: 1, enabled: true }]);
  expect(state.requests.some(r => r.action === 'set_chut_pool_global')).toBe(false);
});

test('the global switch sends only its own action and filters narrow the list', async ({ page }) => {
  const pool: Pool = { global: false, rows: [{ item_id: 'les-a', seq: 1, enabled: true, effective: true, areas: ['back'] }], lessons };
  const state = withPool(pool);
  await installFake(page, state);
  await openPool(page);
  await page.getByRole('switch', { name: 'Chút dùng kho bài' }).click();
  await expect(page.getByRole('switch', { name: 'Chút dùng kho bài' })).toHaveAttribute('aria-checked', 'true');
  expect(state.requests.filter(r => r.action === 'set_chut_pool_global')).toEqual([{ action: 'set_chut_pool_global', enabled: true }]);
  await page.getByRole('button', { name: 'Thiếu nhãn', exact: true }).click();
  await expect(page.getByRole('switch', { name: /Cho Chút dùng:/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Đã bật cho Chút', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Cho Chút dùng: Thả lỏng vai' })).toHaveAttribute('aria-checked', 'true');
});

test('a switch the server could not publish says the learner app may still show the old state, and can retry', async ({ page }) => {
  const pool: Pool = { global: true, rows: [], lessons, setReply: { status: 200, body: { receipt: { unchanged: false }, snapshotSynced: false } } };
  const state = withPool(pool);
  await installFake(page, state);
  await openPool(page);
  await page.getByRole('switch', { name: 'Cho Chút dùng: Thả lỏng vai' }).click();
  await expect(page.getByText(/Bản công khai chưa được cập nhật/)).toBeVisible();
  await page.getByRole('button', { name: 'Cập nhật bản công khai' }).click();
  await expect(page.getByText('Đã cập nhật bản công khai.')).toBeVisible();
  expect(state.requests.filter(r => r.action === 'sync_content_snapshot')).toHaveLength(1);
});

test('a refused switch shows the reason and keeps the old state', async ({ page }) => {
  const pool: Pool = { global: false, rows: [], lessons, setReply: { status: 409, body: { error: 'labels_incomplete' } } };
  await installFake(page, makeState({ override: withPool(pool).override }));
  await openPool(page);
  const sw = page.getByRole('switch', { name: 'Cho Chút dùng: Thả lỏng vai' });
  await sw.click();
  await expect(page.getByRole('alert')).toContainText('thiếu nhãn');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
});
