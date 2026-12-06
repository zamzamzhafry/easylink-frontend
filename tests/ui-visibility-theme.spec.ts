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
  await expect(page.locator('.app-sidebar').getByText('Employee Preview')).toBeVisible();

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

  await expect(page.getByRole('dialog', { name: /admin operations sidebar/i })).toHaveCount(0);
  await page.getByRole('button', { name: /expand.*sidebar/i }).click();
  await expect(page.getByRole('dialog', { name: /admin operations sidebar/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /admin operations sidebar/i })).toHaveCount(0);
});

test('mobile navigation leaves the full page width and closes on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  await expect(trigger).toBeVisible();
  await expect(page.locator('.app-sidebar')).toBeHidden();
  await expect
    .poll(() => page.locator('.app-shell-main').evaluate((node) => node.getBoundingClientRect().x))
    .toBe(0);
  await trigger.click();
  await expect(page.locator('.app-sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.app-sidebar')).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});

test('attendance refresh failure retains rows and retry recovers', async ({ page }) => {
  await mockUiApis(page, adminUser);
  let failing = false;
  await page.route('**/api/attendance?**', (route) =>
    route.fulfill({
      status: failing ? 503 : 200,
      json: failing
        ? { error: 'Attendance unavailable' }
        : {
            rows: [
              {
                pin: 'test-1',
                scan_date: '2026-12-06',
                nama: 'Retained Employee',
                nama_group: 'Unit Sample',
                computed_status: 'normal',
                masuk: '07:00',
                keluar: '14:00',
                durasi_label: '7j',
                flags: [],
              },
            ],
          },
    })
  );
  await page.goto('/attendance');
  await expect(page.getByRole('cell', { name: 'Retained Employee' })).toBeVisible();
  failing = true;
  await page.getByRole('button', { name: /^refresh$/i }).click();
  await expect(page.locator('section[role="alert"]')).toContainText('Showing previous data');
  await expect(page.getByRole('cell', { name: 'Retained Employee' })).toBeVisible();
  failing = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('section[role="alert"]')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Retained Employee' })).toBeVisible();
});

test('attendance initial failure is not presented as an empty success', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.route('**/api/attendance?**', (route) =>
    route.fulfill({ status: 503, json: { error: 'Attendance unavailable' } })
  );
  await page.goto('/attendance');
  await expect(page.locator('section[role="alert"]')).toContainText('Attendance unavailable');
  await expect(page.getByText('No records in range')).toHaveCount(0);
});

test('empty attendance pagination starts at zero', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.getByText('Showing 0-0 of 0')).toBeVisible();
});

test('global view mode switches attendance rows into cards', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.route('**/api/attendance?**', (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            pin: 'test-1',
            scan_date: '2026-12-06',
            nama: 'Card Employee',
            computed_status: 'normal',
            flags: [],
          },
        ],
      },
    })
  );
  await page.goto('/attendance');
  await expect(page.getByRole('cell', { name: 'Card Employee' })).toBeVisible();
  await page.getByRole('button', { name: 'Auto layout' }).click();
  await page.getByRole('button', { name: 'Table view' }).click();
  await expect(page.locator('dl').getByText('Card Employee')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a late attendance response cannot overwrite a newer date filter', async ({ page }) => {
  await mockUiApis(page, adminUser);
  let releaseOld: () => void = () => {};
  let oldStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    oldStarted = resolve;
  });
  const held = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  let count = 0;
  await page.route('**/api/attendance?**', async (route) => {
    const old = count++ === 0;
    if (old) {
      oldStarted();
      await held;
    }
    await route.fulfill({
      json: {
        rows: [
          {
            pin: 'race',
            scan_date: '2026-12-06',
            nama: old ? 'Old Filter Employee' : 'New Filter Employee',
            computed_status: 'normal',
            flags: [],
          },
        ],
      },
    });
  });
  await page.goto('/attendance');
  await started;
  await page.locator('#attendance-from').fill('2026-12-01');
  await expect(page.getByRole('cell', { name: 'New Filter Employee' })).toBeVisible();
  const oldResponse = page.waitForResponse((response) =>
    response.url().includes('/api/attendance?')
  );
  releaseOld();
  await oldResponse;
  await expect(page.getByRole('cell', { name: 'New Filter Employee' })).toBeVisible();
  await expect(page.getByText('Old Filter Employee')).toHaveCount(0);
});

for (const width of [390, 768, 1024, 1440]) {
  test(`attendance layout fits ${width}px in dark and light themes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockUiApis(page, adminUser);
    await page.route('**/api/attendance?**', (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              pin: 'layout',
              scan_date: '2026-12-06',
              nama: 'Layout Employee',
              nama_group: 'Operations',
              computed_status: 'normal',
              masuk: '07:00',
              keluar: '14:00',
              durasi_label: '7j',
              flags: [],
            },
          ],
        },
      })
    );
    await page.goto('/attendance');
    await expect(page.locator('span').filter({ hasText: /^Layout Employee$/ })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    if (width < 768) await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('button', { name: 'Light Mode', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    if (width < 768) await page.keyboard.press('Escape');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  });
}

for (const status of [429, 503]) {
  test(`session ${status} shows retry without redirecting to login`, async ({ page }) => {
    let available = false;
    await mockUiApis(page, adminUser);
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: available ? 200 : status,
        json: available ? { ok: true, user: adminUser } : { ok: false, error: 'Temporary failure' },
      })
    );
    await page.goto('/attendance');
    await expect(page.locator('section[role="alert"]')).toContainText(
      'Unable to check your session'
    );
    await expect(page.getByText('Redirecting to login...')).toHaveCount(0);
    await expect(page).toHaveURL(/\/attendance$/);
    available = true;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.app-sidebar').getByText('Admin Preview')).toBeVisible();
    await expect(page).toHaveURL(/\/attendance$/);
  });
}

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
