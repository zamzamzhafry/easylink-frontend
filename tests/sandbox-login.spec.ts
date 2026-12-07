import { expect, test } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { startSandboxBrowserServer } from './helpers/sandbox-browser-server.cjs';

test('SQLite dummy login, unit isolation, HR publication and Chrome DevTools evidence', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  // Ephemeral credential: never printed, persisted, put in screenshots or traces.
  const password = randomBytes(24).toString('hex');
  const frontend = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
  const server = await startSandboxBrowserServer({ password, frontend });
  const context = await browser.newContext();
  const page = await context.newPage();
  const devtools = await context.newCDPSession(page);
  const exceptions: string[] = [];
  const browserApiResponses: Array<{ method: string; path: string; status: number }> = [];
  await devtools.send('Runtime.enable');
  await devtools.send('Network.enable');
  devtools.on('Runtime.exceptionThrown', (event) => exceptions.push(event.exceptionDetails.text));
  devtools.on('Network.responseReceived', (event) => {
    const url = new URL(event.response.url);
    if (url.pathname.startsWith('/api/'))
      browserApiResponses.push({
        method: 'observed-response',
        path: url.pathname,
        status: event.response.status,
      });
  });
  page.on('response', async (response) => {
    if (response.status() < 400 || !new URL(response.url()).pathname.startsWith('/api/')) return;
    const url = new URL(response.url());
    browserApiResponses.push({
      method: response.request().method(),
      path: `${url.pathname}#error`,
      status: response.status(),
    });
  });
  const login = async (loginId: string) => {
    await page.goto(`${server.url}/login?next=%2Fattendance`);
    await page.getByLabel('Login ID', { exact: true }).fill(loginId);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(`${server.url}/attendance`);
    await expect(page.locator('.app-sidebar').getByText(/SQLite TEST ONLY/)).toBeVisible();
  };
  const logout = async () => {
    await page
      .locator('.app-sidebar')
      .getByRole('button', { name: /logout/i })
      .click();
    await expect(page).toHaveURL(`${server.url}/login`);
  };
  try {
    await page.goto(`${server.url}/login?next=%2Fattendance`);
    await page.getByLabel('Login ID', { exact: true }).fill('sample-unit-a');
    await page.getByLabel('Password', { exact: true }).fill(randomBytes(16).toString('hex'));
    const failed = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    expect((await failed).status()).toBe(401);
    await expect(page).toHaveURL(/\/login\?/);
    await login('sample-unit-a');
    await expect(page.getByRole('cell', { name: 'Sample Employee A' }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Sample Employee B' })).toHaveCount(0);
    expect((await context.request.get(`${server.url}/api/attendance?group_id=2`)).status()).toBe(
      403
    );
    const submitted = await context.request.post(`${server.url}/api/sandbox/proposals`, {
      data: {
        group_id: 1,
        month: '2026-12',
        rows: [{ employee_id: 11, date: '2026-12-01', shift: 'night' }],
      },
    });
    expect(submitted.status()).toBe(200);
    const { id } = await submitted.json();
    expect(
      (await context.request.post(`${server.url}/api/sandbox/proposals/${id}/approve`)).status()
    ).toBe(403);
    expect(
      (await (await context.request.get(`${server.url}/api/sandbox/schedule?group_id=1`)).json())
        .schedule
    ).toBeNull();
    await page.screenshot({ path: testInfo.outputPath('unit-a-attendance.png'), fullPage: true });
    const cookies = await context.cookies();
    expect(cookies.find((cookie) => cookie.name === 'easylink_sandbox')?.httpOnly).toBe(true);
    expect(cookies.some((cookie) => cookie.name === 'easylink_session')).toBe(false);
    await logout();
    expect((await context.request.get(`${server.url}/api/auth/me`)).status()).toBe(401);
    await login('sample-unit-b');
    await expect(page.getByRole('cell', { name: 'Sample Employee B' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Sample Employee A' })).toHaveCount(0);
    await logout();
    await login('sample-hr');
    await expect(page.getByRole('cell', { name: 'Sample Employee A' }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Sample Employee B' })).toBeVisible();
    expect(
      (await context.request.post(`${server.url}/api/sandbox/proposals/${id}/approve`)).status()
    ).toBe(200);
    expect(
      (await (await context.request.get(`${server.url}/api/sandbox/schedule?group_id=1`)).json())
        .schedule
    ).toBeNull();
    expect(
      (await context.request.post(`${server.url}/api/sandbox/proposals/${id}/publish`)).status()
    ).toBe(200);
    expect(
      (await (await context.request.get(`${server.url}/api/sandbox/schedule?group_id=1`)).json())
        .schedule.version
    ).toBe(1);
    await page.screenshot({ path: testInfo.outputPath('hr-attendance.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('dl').getByText('Sample Employee B')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath('hr-attendance-mobile.png'),
      fullPage: true,
    });
    expect(exceptions).toEqual([]);
    expect(
      server.requestLog.some(
        (r: { path: string; status: number }) => r.path === '/api/auth/login' && r.status === 200
      )
    ).toBe(true);
    expect(
      server.requestLog.some(
        (r: { path: string; status: number }) => r.path === '/api/attendance' && r.status === 200
      )
    ).toBe(true);
    expect(
      server.requestLog.some(
        (r: { path: string; status: number }) =>
          r.path.includes('/api/sandbox/proposals/') && r.status === 200
      )
    ).toBe(true);
    await testInfo.attach('chrome-devtools-evidence', {
      contentType: 'application/json',
      body: Buffer.from(
        JSON.stringify(
          { exceptions, browserApiResponses, sandboxApiResponses: server.requestLog },
          null,
          2
        )
      ),
    });
    await writeFile(
      testInfo.outputPath('chrome-devtools-evidence.json'),
      JSON.stringify(
        { exceptions, browserApiResponses, sandboxApiResponses: server.requestLog },
        null,
        2
      )
    );
  } finally {
    await devtools.detach().catch(() => undefined);
    await context.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
});
