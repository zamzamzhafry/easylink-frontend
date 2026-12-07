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

  await Promise.all([
    page.waitForURL(/\/attendance$/, { timeout: 15_000 }),
    page.goto('/attendance/review', { waitUntil: 'domcontentloaded' }),
  ]);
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

test('global Help dialog shows a safe interactive example and restores focus', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('easylink_locale', 'id'));
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  const launcher = page
    .locator('.app-sidebar')
    .getByRole('button', { name: /Bantuan halaman|Page help/ });
  await expect(launcher).toBeVisible();
  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: /Bantuan halaman|Page help/ });
  await expect(dialog).toBeVisible();
  const example = dialog.getByLabel('Contoh filter');
  await example.selectOption('Terlambat');
  await expect(dialog.getByRole('button', { name: /Contoh Pegawai A/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Contoh Pegawai B/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: /Contoh Pegawai A/ }).click();
  await expect(dialog.getByRole('status')).toContainText('Tidak ada data yang disimpan');
  await expect(page.getByRole('button', { name: /Mulai panduan|Start guide/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test('guided spotlight tour has accessible steps and can be skipped', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('easylink_locale', 'id'));
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  const launcher = page
    .locator('.app-sidebar')
    .getByRole('button', { name: /Bantuan halaman|Page help/ });
  await launcher.click();
  const helpDialog = page.getByRole('dialog', { name: /Bantuan halaman|Page help/ });
  await helpDialog.getByRole('button', { name: /Mulai panduan|Start guide/ }).click();
  const tour = page.getByTestId('guided-tour');
  await expect(tour.getByRole('dialog', { name: /Kenali halaman|Know this page/ })).toBeVisible();
  await expect(page.locator('[data-tour-active="true"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /Bantuan halaman|Page help/ })).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink:v1:help-tour-completed')))
    .toBeNull();
});

test('shared skeleton uses reduced-motion fallback and semantic surfaces', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  const mounted = await page.evaluate(() => {
    const node = document.createElement('div');
    node.className = 'ui-skeleton h-6 w-40';
    node.dataset.testid = 'reduced-skeleton';
    document.body.append(node);
    return true;
  });
  expect(mounted).toBe(true);
  const skeleton = page.getByTestId('reduced-skeleton');
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveCSS('background-color', 'rgb(240, 238, 234)');
  await expect(skeleton).toHaveCSS('border-top-style', 'solid');
  await expect
    .poll(() => skeleton.evaluate((node) => getComputedStyle(node, '::after').animationDuration))
    .toBe('1e-05s');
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

test('empty attendance hides decorative charts', async ({ page }) => {
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.getByText('Showing 0-0 of 0')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Status Distribution' })).toHaveCount(0);
});

test('users pagination retry recovers without changing its filter', async ({ page }) => {
  await mockUiApis(page, adminUser);
  let failing = true;
  await page.route('**/api/users?**', (route) =>
    route.fulfill({
      status: failing ? 503 : 200,
      json: failing
        ? { error: 'Users unavailable' }
        : {
            items: [
              {
                pin: 'unit-test',
                nama: 'Retained User',
                privilege: 1,
                scan_total: 2,
                scan_days: 1,
                groups: [],
              },
            ],
            total: 1,
            pages: 1,
            page: 1,
            limit: 20,
          },
    })
  );
  await page.goto('/users');
  await expect(page.getByText('Users unavailable', { exact: true }).first()).toBeVisible();
  failing = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Retained User' })).toBeVisible();
  failing = true;
  await page.reload();
  await expect(page.getByText('Users unavailable', { exact: true }).first()).toBeVisible();
});

test('Indonesian session error keeps navigation and retry understandable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('easylink_locale', 'id'));
  await mockUiApis(page, adminUser);
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 503, json: { error: 'Offline' } })
  );
  await page.goto('/attendance');
  await expect(page.getByRole('heading', { name: 'Sesi belum dapat diperiksa' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
});

test('scanlog refresh retains records on failure and retry recovers', async ({ page }) => {
  await mockUiApis(page, adminUser);
  let failing = false;
  await page.route('**/api/scanlog?**', (route) =>
    route.fulfill({
      status: failing ? 503 : 200,
      json: failing
        ? { error: 'Scanlog unavailable' }
        : {
            items: [
              {
                pin: 'retained-pin',
                scan_date: '2026-12-06',
                scan_time: '07:00',
                verifymode: 1,
                iomode: 0,
                workcode: 0,
                sn: 'sample',
              },
            ],
            total: 1,
            page: 1,
            limit: 250,
            pages: 1,
          },
    })
  );
  await page.goto('/scanlog');
  await expect(page.getByRole('cell', { name: 'retained-pin' })).toBeVisible();
  failing = true;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByText(/Scanlog unavailable.*Showing previous data/)).toBeVisible();
  await expect(page.getByRole('cell', { name: 'retained-pin' })).toBeVisible();
  failing = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText(/Scanlog unavailable.*Showing previous data/)).toHaveCount(0);
});

test('quick summaries retains punches after failed refresh and uses mobile cards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockUiApis(page, adminUser);
  let failing = false;
  await page.route('**/api/schedule/quick-summaries?**', (route) =>
    route.fulfill({
      status: failing ? 503 : 200,
      json: failing
        ? { error: 'Summary unavailable' }
        : {
            from: '2026-12-01',
            to: '2026-12-01',
            dates: ['2026-12-01'],
            rows: [
              {
                employee: { id: 1, nama: 'Quick Employee', pin: '1', nama_group: 'Unit Sample' },
                cells: { '2026-12-01': { punch_times: ['07:00', '14:00'], count: 2 } },
              },
            ],
          },
    })
  );
  await page.goto('/attendance');
  await page.getByRole('button', { name: 'Quick Summaries', exact: true }).click();
  await expect(page.locator('dl').getByText('Quick Employee')).toBeVisible();
  await expect(page.locator('dl').getByText('07:00 · 14:00')).toBeVisible();
  failing = true;
  await page.getByRole('button', { name: /^refresh$/i }).click();
  await expect(page.locator('section[role="alert"]')).toContainText('Showing previous data');
  await expect(page.locator('dl').getByText('Quick Employee')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  failing = false;
  await page.locator('section[role="alert"]').getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('section[role="alert"]')).toHaveCount(0);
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
  test(`attendance layout fits ${width}px in dark and light themes`, async ({ page }, testInfo) => {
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
    await page.screenshot({
      path: testInfo.outputPath(`attendance-${width}-dark.png`),
      fullPage: true,
    });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    if (width < 768) await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.locator('.app-sidebar').getByRole('button', { name: 'Light', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.screenshot({
      path: testInfo.outputPath(`attendance-${width}-light.png`),
      fullPage: true,
    });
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

test('theme preference defaults to system, follows changes and manual selection persists', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');

  const root = page.locator('html');
  const preference = page.getByRole('group', { name: 'Display theme' });
  await expect(preference.getByRole('button', { name: 'System' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => root.evaluate((node) => getComputedStyle(node).colorScheme)).toBe('dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');

  await preference.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'dark');

  await preference.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(30, 39, 52)');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink:v2:theme-preference')))
    .toBe('"light"');

  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect
    .poll(() => root.evaluate((node) => getComputedStyle(node).colorScheme))
    .toBe('light');

  await preference.getByRole('button', { name: 'System' }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink:v2:theme-preference')))
    .toBe('"system"');
});

test('legacy explicit theme migrates into versioned manual preference', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('easylink_theme', 'light'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink:v2:theme-preference')))
    .toBe('"light"');
});

test('system theme is applied before page hydration and sets native color scheme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    localStorage.removeItem('easylink:v2:theme-preference');
    localStorage.removeItem('easylink_theme');
  });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'system');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(
    page
      .locator('.app-sidebar')
      .getByRole('group', { name: 'Display theme' })
      .getByRole('button', { name: 'System' })
  ).toHaveAttribute('aria-pressed', 'true');
});

test('OS theme changes update system mode but never override manual theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.removeItem('easylink:v2:theme-preference'));
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const selector = page.locator('.app-sidebar').getByRole('group', { name: 'Display theme' });
  await selector.getByRole('button', { name: 'Light' }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'light');
});

test('versioned theme preference self-heals an unknown value to system', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('easylink:v2:theme-preference', '"neon"'));
  await page.emulateMedia({ colorScheme: 'light' });
  await mockUiApis(page, adminUser);
  await page.goto('/attendance');
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'system');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('easylink:v2:theme-preference')))
    .toBe('"system"');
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
