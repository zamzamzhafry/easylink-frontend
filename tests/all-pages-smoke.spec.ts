import { expect, test, type Page } from '@playwright/test';

const user = {
  account_id: 900,
  pin: 'smoke-admin',
  nama: 'Synthetic UI Smoke Admin',
  is_admin: true,
  is_hr: false,
  is_leader: true,
  can_schedule: true,
  can_dashboard: true,
  privilege: 4,
  canonical_roles: ['admin'],
  subject_type: 'account',
  role_key: 'admin',
  groups: [],
};
const routes = [
  '/attendance',
  '/attendance/review',
  '/schedule',
  '/employees',
  '/employees/11',
  '/groups',
  '/shifts',
  '/users',
  '/scanlog',
  '/machine',
  '/performance',
  '/analytics',
  '/report',
  '/admin/migrate',
];

async function fixtures(page: Page, failing = false) {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { ok: true, user } });
    if (failing)
      return route.fulfill({ status: 503, json: { ok: false, error: 'Synthetic smoke outage' } });
    if (path === '/api/groups')
      return route.fulfill({
        json: {
          ok: true,
          groups: [],
          members: [],
          unassigned: [],
          leaders: [],
          leader_candidates: [],
        },
      });
    if (path === '/api/employees' || path === '/api/employees/users' || path === '/api/holidays')
      return route.fulfill({ json: [] });
    if (path === '/api/employees/11/profile')
      return route.fulfill({
        json: {
          ok: true,
          employee: { id: 11, nama: 'Synthetic Employee', pin: '11', nama_group: 'Synthetic Unit' },
          schedule: [],
          scanlogs: [],
          shiftStats: [],
          groups: [],
          stats: {},
        },
      });
    if (path === '/api/schedule')
      return route.fulfill({
        json: { shifts: [], schedules: [], employees: [], scanCompletions: [] },
      });
    if (path === '/api/shifts') return route.fulfill({ json: [] });
    if (path === '/api/report')
      return route.fulfill({
        json: {
          ok: true,
          filters: null,
          series: { pie: [], bar: { categories: [], series: [] } },
          drilldown: { rows: [], total: 0, limit: 20 },
          metadata: { totalRecords: 0 },
          availableGroups: [],
          availableEmployees: [],
        },
      });
    if (path === '/api/config') return route.fulfill({ json: { ok: true, config: {} } });
    return route.fulfill({
      json: {
        ok: true,
        rows: [],
        items: [],
        data: [],
        dates: [],
        employees: [],
        summary: [],
        daily: [],
        metrics: {},
        checkInDistribution: [],
        weeklyTrend: [],
        departmentBreakdown: [],
        heatmap: [],
        bradfordFactors: [],
        total: 0,
        page: 1,
        pages: 1,
        limit: 20,
        queue: { concurrency: 1, active: 0, pending: 0 },
        status: 'offline',
        machines: [],
      },
    });
  });
}

for (const width of [390, 1440]) {
  for (const path of routes) {
    test(`UI smoke ${path} at ${width}px`, async ({ page }, info) => {
      const exceptions: string[] = [];
      page.on('pageerror', (error) => exceptions.push(error.message));
      await page.setViewportSize({ width, height: 900 });
      await fixtures(page);
      await page.goto(path);
      await expect(page.locator('.app-shell-main')).toBeVisible();
      await expect(page.locator('.app-shell-main')).not.toBeEmpty();
      await expect(page.getByText(/Application error: a client-side exception/)).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      expect(exceptions).toEqual([]);
      const overflow = await page.evaluate(() => ({
        viewport: innerWidth,
        document: document.documentElement.scrollWidth,
      }));
      await info.attach('layout', {
        body: Buffer.from(JSON.stringify(overflow)),
        contentType: 'application/json',
      });
      expect(overflow.document).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath('page.png'), fullPage: true });
    });
  }
}

for (const path of routes.filter((path) => path !== '/admin/migrate')) {
  test(`API outage does not expire session on ${path}`, async ({ page }) => {
    const exceptions: string[] = [];
    page.on('pageerror', (error) => exceptions.push(error.message));
    await fixtures(page, true);
    await page.goto(path);
    await expect(page.locator('.app-shell-main')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page).not.toHaveURL(/\/login/);
    expect(exceptions).toEqual([]);
  });
}

test('server-rendered dashboard redirects unauthenticated access', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
});

test('analytics Excel and PDF exports download real files', async ({ page }) => {
  await fixtures(page);
  await page.goto('/analytics');
  await expect(page.getByRole('button', { name: 'Excel', exact: true })).toBeVisible();
  for (const [label, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf']]) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: label, exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toContain(extension);
    expect(await download.failure()).toBeNull();
    const { stat } = await import('node:fs/promises');
    expect((await stat((await download.path())!)).size).toBeGreaterThan(100);
  }
});

test('schedule tabs and employee profile tabs render without exceptions', async ({ page }) => {
  const exceptions: string[] = [];
  page.on('pageerror', error => exceptions.push(error.message));
  await fixtures(page);
  await page.goto('/schedule');
  for (const name of ['Punch Shortcut', 'Quick Summaries', 'Import / Check', 'Employee Metrics', 'Monthly Plan']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForLoadState('networkidle');
  }
  await page.goto('/employees/11');
  for (const name of ['Schedule', 'Scan Log', 'Overview']) {
    await page.locator('.app-shell-main').getByRole('button', { name, exact: true }).click();
  }
  expect(exceptions).toEqual([]);
});
