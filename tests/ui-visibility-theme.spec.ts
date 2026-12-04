import { expect, test, type Page } from '@playwright/test';

const adminUser = {
  pin: 'admin001',
  nama: 'Admin Preview',
  privilege: 4,
  is_admin: true,
  is_hr: false,
  is_leader: true,
  can_schedule: true,
  can_dashboard: true,
  groups: [],
  canonical_roles: ['admin'],
  subject_type: 'account',
  role_key: 'admin',
};

const employeeUser = {
  pin: 'employee01',
  nama: 'Employee Preview',
  privilege: 1,
  is_admin: false,
  is_hr: false,
  is_leader: false,
  can_schedule: false,
  can_dashboard: true,
  groups: [{ group_id: 1, nama_group: 'Operations', can_schedule: false, can_dashboard: true }],
  canonical_roles: ['employee'],
  subject_type: 'employee_nip',
  role_key: 'viewer',
};

async function mockUiApis(page: Page, user: typeof adminUser | typeof employeeUser) {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { ok: true, user }, headers: { 'Cache-Control': 'no-store' } })
  );
  await page.route('**/api/attendance?**', (route) =>
    route.fulfill({
      json: {
        rows: [],
        interactive_report: {
          filters: null,
          series: { pie: [], bar: [] },
          drilldown: { rows: [], total: 0 },
          metadata: { totalRecords: 0, availableGroups: [], availableEmployees: [] },
        },
      },
    })
  );
  await page.route('**/api/groups', (route) => route.fulfill({ json: { ok: true, groups: [] } }));
  await page.route('**/api/schedule/quick-summaries?**', (route) =>
    route.fulfill({ json: { from: '2026-01-01', to: '2026-01-01', dates: [], rows: [] } })
  );
  await page.route('**/api/attendance/review?**', (route) =>
    route.fulfill({
      status: 403,
      json: { ok: false, error: 'Attendance review queue is admin only.' },
    })
  );
}

test('employee navigation hides admin surfaces and direct review access redirects', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await mockUiApis(page, employeeUser);
  await page.goto('/attendance');

  await expect(page.getByRole('link', { name: /employees/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /machine/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /attendance review/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /schedule/i })).toBeVisible();
  await expect(page.getByText('Employee Preview')).toBeVisible();

  await page.goto('/attendance/review');
  await expect(page).toHaveURL(/\/attendance$/, { timeout: 15_000 });
});

test('admin navigation exposes management and review routes', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');

  await expect(page.getByRole('link', { name: /employees/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /machine/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /attendance review/i })).toBeVisible();
});

test('admin operations panel closes on Escape', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');

  await expect(page.getByRole('dialog', { name: /admin operations sidebar/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /admin operations sidebar/i })).toHaveCount(0);
});

test('theme toggle persists and applies native light color scheme', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');

  const root = page.locator('html');
  await page.getByRole('button', { name: /light mode/i }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect
    .poll(() => root.evaluate((node) => getComputedStyle(node).colorScheme))
    .toBe('light');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(15, 23, 41)');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink_theme')))
    .toBe('light');
  await expect(page.locator('.app-sidebar-viewmode-btn')).toHaveCSS(
    'background-color',
    'rgba(250, 252, 249, 0.92)'
  );
  await expect(page.locator('.app-sidebar-locale')).toHaveCSS(
    'background-color',
    'rgba(250, 252, 249, 0.92)'
  );

  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect
    .poll(() => root.evaluate((node) => getComputedStyle(node).colorScheme))
    .toBe('light');

  await page.getByRole('button', { name: /dark mode/i }).click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => root.evaluate((node) => getComputedStyle(node).colorScheme)).toBe('dark');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('easylink_theme'))).toBe('dark');
});

test('attendance Excel export downloads an xlsx workbook', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /export excel/i }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
  expect(await download.failure()).toBeNull();
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const { stat } = await import('node:fs/promises');
  const fileStats = await stat(downloadPath!);
  expect(fileStats.size).toBeGreaterThan(100);
});
