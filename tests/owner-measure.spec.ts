import { expect, test, type Page } from '@playwright/test';
import { installFake, makeState, type FakeState, type Json } from './support/aiOwnerFake';

// P1-1 board "P1b-Do-luong-man-Owner" (Owner 18/12) against a fictional control plane answering in the Edge shape of
// supabase/functions/_shared/measureOwner.ts. UI evidence only: it proves nothing about RLS, the real Edge function, the draft
// migration (not applied) or real devices.

const cohort = (c: number, n: number, rate: number | null) => ({ cohort: c, count: n, rate });
function summary(patch: Json = {}): Json {
  return {
    minSample: 10, range: { from: '2026-11-20', to: '2026-12-19', days: 30 }, active: { installs: 30, perDay: 4.2 },
    events: { app_open: 120, lesson_start: 44, lesson_complete: 30, programme_day_done: 15, checkin_open: 12, checkin_save: 6, share_tap: 4 },
    // d7 carries a rate on n = 6 on purpose: the screen must still hide it.
    retention: { d1: cohort(24, 9, 0.375), d7: cohort(6, 2, 0.333), activation: cohort(30, 21, 0.7) },
    lessons: [{ source: 'today', started: 24, completed: 18, startedInstalls: 15, rate: 0.75 }, { source: 'chut', started: 7, completed: 6, startedInstalls: 5, rate: null }],
    programme: [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, installs: day === 1 ? 11 : day === 2 ? 4 : 0, events: 0 })),
    checkin: { opens: 12, saves: 6, openInstalls: 8, saveInstalls: 5, rate: null },
    share: { card: 3, invite: 1 }, platforms: { android: 18, web: 12, ios: 0 },
    totals: { installs: 41, events: 812, oldestDay: '2026-11-21', newestDay: '2026-12-19' },
    ...patch,
  };
}
type M = { enabled: boolean; versions: string[]; revision: number; summary: Json; denied?: boolean };
function withMeasure(m: M): FakeState {
  return makeState({ override: (body) => {
    switch (body.action) {
      case 'owner_measure_config_get':
        if (m.denied) return { status: 403, body: { error: 'owner_access_required' } };
        return { status: 200, body: { config: { enabled: m.enabled, acceptedVersions: m.versions, revision: m.revision, updatedAt: null },
          counts: { installs: 41, events: 812, eventsToday: 120, newInstallsToday: 4 },
          limits: { eventsPerDay: 10000, newInstallsPerDay: 500, eventsPerInstallPerDay: 40, retentionDays: 90 } } };
      case 'owner_measure_summary': return { status: 200, body: m.summary };
      case 'owner_measure_config_set':
        if (body.expectedRevision !== m.revision) return { status: 409, body: { error: 'measure_config_changed' } };
        m.enabled = body.enabled; m.versions = body.acceptedVersions; m.revision += 1;
        return { status: 200, body: { config: { enabled: m.enabled, acceptedVersions: m.versions, revision: m.revision, updatedAt: new Date().toISOString() } } };
      case 'owner_measure_purge_all':
        if (body.confirm !== 'delete-all-measurement-data') return { status: 400, body: { error: 'confirmation_required' } };
        m.summary = summary({ totals: { installs: 0, events: 0, oldestDay: null, newestDay: null } });
        return { status: 200, body: { deletedEvents: 812, deletedInstalls: 41 } };
    }
    return undefined;
  } });
}

async function openMeasure(page: Page) {
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Đo lường', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đo lường ẩn danh', exact: true })).toBeVisible();
}

test('collection off with no version: the switch cannot be turned on; small samples show counts, never a percentage', async ({ page }) => {
  const state = withMeasure({ enabled: false, versions: [], revision: 1, summary: summary() });
  await installFake(page, state);
  await openMeasure(page);
  const sw = page.getByRole('switch', { name: 'Đang thu số đo' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(sw).toBeDisabled();
  await expect(page.getByText('Thêm ít nhất một bản chữ đồng ý trước khi bật.')).toBeVisible();
  await expect(page.getByText('Đang tắt thu số đo. Số cũ vẫn xem được; không có số mới.')).toBeVisible();
  await expect(page.getByText('38 % · n = 24')).toBeVisible();
  await expect(page.getByText('2 trên 6 máy')).toBeVisible();
  await expect(page.getByText(/33 %/)).toHaveCount(0);
  const chut = page.getByRole('row', { name: /Chút gợi ý/ });
  await expect(chut).toContainText('chưa đủ để kết luận');
  await expect(page.getByRole('row', { name: /Hôm nay/ })).toContainText('75 %');
  await page.getByRole('button', { name: '7 ngày', exact: true }).click();
  // StrictMode (dev) mounts twice, so the first read can appear twice; the range change must ask for 7 days, once.
  await expect.poll(() => state.requests.filter(r => r.action === 'owner_measure_summary').map(r => r.days).filter(d => d !== 30)).toEqual([7]);
  expect(state.requests.filter(r => r.action === 'owner_measure_summary')[0]).toEqual({ action: 'owner_measure_summary', days: 30 });
  expect(state.requests.some(r => r.action === 'owner_measure_config_set')).toBe(false);
});

test('add a consent version, then turn collection on through the confirm dialog', async ({ page }) => {
  const state = withMeasure({ enabled: false, versions: [], revision: 1, summary: summary() });
  await installFake(page, state);
  await openMeasure(page);
  await page.getByRole('button', { name: 'Sửa danh sách' }).click();
  const dialog = page.getByRole('dialog', { name: 'Bản chữ đồng ý được nhận' });
  await dialog.getByRole('textbox').fill('Bản Mới');
  await expect(dialog.getByRole('alert')).toContainText('không hợp lệ');
  await expect(dialog.getByRole('button', { name: 'Lưu danh sách' })).toBeDisabled();
  await dialog.getByRole('textbox').fill('measure-2026-12');
  await dialog.getByRole('button', { name: 'Lưu danh sách' }).click();
  await expect(page.getByText('Đã lưu danh sách bản chữ.')).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Đang thu số đo' });
  await expect(sw).toBeEnabled();
  await sw.click();
  const confirm = page.getByRole('dialog', { name: 'Bật thu số đo?' });
  await expect(confirm).toContainText('lỗi 409');
  await confirm.getByRole('button', { name: 'Bật thu' }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(state.requests.filter(r => r.action === 'owner_measure_config_set')).toEqual([
    { action: 'owner_measure_config_set', enabled: false, acceptedVersions: ['measure-2026-12'], expectedRevision: 1 },
    { action: 'owner_measure_config_set', enabled: true, acceptedVersions: ['measure-2026-12'], expectedRevision: 2 },
  ]);
});

test('purge needs the exact typed phrase, sends the server token once and shows counts only', async ({ page }) => {
  const state = withMeasure({ enabled: true, versions: ['measure-2026-12'], revision: 3, summary: summary() });
  await installFake(page, state);
  await openMeasure(page);
  await page.getByRole('button', { name: 'Xóa mọi số đo…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xóa mọi số đo?' });
  const go = dialog.getByRole('button', { name: 'Xóa mọi số đo', exact: true });
  await expect(go).toBeDisabled();
  await dialog.getByRole('textbox').fill('xóa số đo');
  await expect(go).toBeDisabled();
  await dialog.getByRole('textbox').fill('XÓA SỐ ĐO');
  await go.click();
  await expect(page.getByText(/Đã xóa mọi số đo lúc \d{2}:\d{2}\./)).toBeVisible();
  await expect(page.getByText(/812 sự kiện và 41 mã máy/)).toBeVisible();
  await expect(page.getByText('Chưa có số đo nào. Có thể thu đang tắt, hoặc chưa ai đồng ý.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Đang thu số đo' })).toHaveAttribute('aria-checked', 'true');
  expect(state.requests.filter(r => r.action === 'owner_measure_purge_all')).toEqual([{ action: 'owner_measure_purge_all', confirm: 'delete-all-measurement-data' }]);
});

test('a refused account sees the permission state and no figures', async ({ page }) => {
  await installFake(page, withMeasure({ enabled: true, versions: ['measure-2026-12'], revision: 3, summary: summary(), denied: true }));
  await page.goto('/?workspace=owner');
  await page.getByRole('button', { name: 'Đo lường', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chỉ Owner xem số đo.' })).toBeVisible();
  await expect(page.getByText('812')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thử lại' })).toHaveCount(0);
});
