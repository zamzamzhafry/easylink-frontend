// TEST ONLY: isolated SQLite backend for browser exercises. Never forwards API
// traffic to the production/MySQL server, never writes passwords or session IDs.
const { createServer } = require('node:http');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const { createUnitSandbox } = require('./unit-sandbox.cjs');

async function startSandboxBrowserServer({
  password,
  frontend = 'http://127.0.0.1:3000',
  port = 0,
}) {
  const upstream = new URL(frontend);
  if (!['localhost', '127.0.0.1'].includes(upstream.hostname) || upstream.protocol !== 'http:') {
    throw new Error('Sandbox frontend must be local HTTP');
  }
  if (typeof password !== 'string' || password.length < 16)
    throw new Error('Test password required');
  const sandbox = createUnitSandbox();
  const salt = randomBytes(16);
  const passwordHash = scryptSync(password, salt, 64);
  const sessions = new Map();
  const attempts = new Map();
  const requestLog = [];
  const json = (response, status, data, headers = {}) => {
    response.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...headers,
    });
    response.end(JSON.stringify(data));
  };
  const body = async (request) => {
    let text = '';
    for await (const chunk of request) {
      text += chunk.toString();
      if (text.length > 32_768) throw new Error('Request too large');
    }
    return text ? JSON.parse(text) : {};
  };
  const accountFor = (request) => {
    const cookie = String(request.headers.cookie || '')
      .split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith('easylink_sandbox='));
    const token = cookie?.slice('easylink_sandbox='.length);
    const session = sessions.get(token);
    if (!session || session.expires < Date.now()) return null;
    return sandbox.db.prepare('SELECT * FROM auth_accounts WHERE id=?').get(session.account);
  };
  const groupsFor = (account) =>
    sandbox.db
      .prepare(
        `SELECT g.id, g.nama_group
    FROM tb_group g JOIN auth_account_group_scope s ON s.group_id=g.id
    WHERE s.account_id=? ORDER BY g.id`
      )
      .all(account.id);
  const userFor = (account) => ({
    account_id: account.id,
    login_id: account.login_id,
    pin: account.login_id,
    nama: `SQLite TEST ONLY · ${account.role_key === 'hr' ? 'Sample HR Approver' : account.login_id}`,
    subject_type: 'account',
    role_key: account.role_key === 'hr' ? 'hr' : 'scheduler',
    privilege: 1,
    is_admin: false,
    is_hr: account.role_key === 'hr',
    is_leader: account.role_key === 'unit',
    can_schedule: true,
    can_dashboard: true,
    canonical_roles: ['group_leader'],
    groups: groupsFor(account).map((group) => ({
      group_id: group.id,
      nama_group: group.nama_group,
      is_leader: account.role_key === 'unit',
      can_schedule: true,
      can_dashboard: true,
    })),
  });
  const server = createServer(async (request, response) => {
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    const requestMethod = request.method;
    const record = (status, reason = undefined) =>
      requestLog.push({
        method: requestMethod,
        path: requestUrl.pathname,
        status,
        ...(reason ? { reason } : {}),
      });
    try {
      const url = requestUrl;
      if (url.pathname.startsWith('/api/')) {
        // Same-origin writes only. No permissive CORS, no production forwarding.
        if (
          request.method !== 'GET' &&
          request.headers.origin &&
          request.headers.origin !== `http://${request.headers.host}`
        ) {
          record(403);
          return json(response, 403, { ok: false, error: 'Forbidden origin' });
        }
        if (url.pathname === '/api/auth/login' && request.method === 'POST') {
          const count = attempts.get(request.socket.remoteAddress) || 0;
          if (count >= 20) {
            record(429);
            return json(response, 429, { ok: false, error: 'Sandbox attempt limit' });
          }
          attempts.set(request.socket.remoteAddress, count + 1);
          const input = await body(request);
          const account =
            typeof input.login_id === 'string'
              ? sandbox.db
                  .prepare('SELECT * FROM auth_accounts WHERE login_id=?')
                  .get(input.login_id)
              : null;
          const candidate = scryptSync(
            typeof input.password === 'string' ? input.password : '',
            salt,
            64
          );
          if (!account || !timingSafeEqual(candidate, passwordHash)) {
            record(401);
            return json(response, 401, { ok: false, error: 'Invalid credentials' });
          }
          const token = randomBytes(32).toString('hex');
          sessions.set(token, { account: account.id, expires: Date.now() + 900_000 });
          record(200);
          return json(
            response,
            200,
            { ok: true, user: userFor(account) },
            {
              'Set-Cookie': `easylink_sandbox=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=900`,
            }
          );
        }
        if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
          const cookie = String(request.headers.cookie || '')
            .split(';')
            .map((v) => v.trim())
            .find((v) => v.startsWith('easylink_sandbox='));
          if (cookie) sessions.delete(cookie.slice('easylink_sandbox='.length));
          record(200);
          return json(
            response,
            200,
            { ok: true },
            { 'Set-Cookie': 'easylink_sandbox=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }
          );
        }
        const account = accountFor(request);
        if (!account) {
          record(401);
          return json(response, 401, { ok: false, error: 'Sandbox login required' });
        }
        if (url.pathname === '/api/auth/me') {
          record(200);
          return json(response, 200, { ok: true, user: userFor(account) });
        }
        if (url.pathname === '/api/groups') {
          record(200);
          return json(response, 200, { ok: true, groups: groupsFor(account) });
        }
        if (url.pathname === '/api/holidays') {
          record(200);
          return json(response, 200, []);
        }
        const allowed = groupsFor(account).map((g) => g.id);
        const requested = url.searchParams.get('group_id');
        if (requested && !allowed.includes(Number(requested))) {
          record(403);
          return json(response, 403, { ok: false, error: 'Outside sandbox unit scope' });
        }
        if (url.pathname === '/api/attendance') {
          const placeholders = allowed.map(() => '?').join(',');
          const rows = allowed.length
            ? sandbox.db
                .prepare(
                  `SELECT k.id AS karyawan_id, k.nama,
            g.id AS group_id, g.nama_group, i.pin, substr(r.scanned_at,1,10) AS scan_date,
            min(substr(r.scanned_at,12,5)) AS masuk, max(substr(r.scanned_at,12,5)) AS keluar,
            count(*) AS scan_count FROM raw_scans r
            JOIN machine_identity i ON i.sn=r.sn AND i.pin=r.pin
            JOIN tb_karyawan k ON k.id=i.employee_id
            JOIN tb_employee_group eg ON eg.karyawan_id=k.id JOIN tb_group g ON g.id=eg.group_id
            WHERE g.id IN (${placeholders}) ${requested ? 'AND g.id=?' : ''}
            GROUP BY k.id,g.id,substr(r.scanned_at,1,10) ORDER BY scan_date,k.id`
                )
                .all(...allowed, ...(requested ? [Number(requested)] : []))
            : [];
          // Display-only sample projection, not unresolved shift classification.
          record(200);
          return json(response, 200, {
            rows: rows.map((row) => ({
              ...row,
              computed_status: 'lainnya',
              flags: ['sandbox_unclassified'],
              durasi_label: '-',
              reviewed_status: 'pending',
            })),
          });
        }
        if (url.pathname === '/api/sandbox/schedule' && request.method === 'GET') {
          const group = Number(url.searchParams.get('group_id'));
          record(200);
          return json(response, 200, {
            ok: true,
            schedule: sandbox.readSchedule(account.id, group, '2026-12'),
          });
        }
        if (url.pathname === '/api/sandbox/proposals' && request.method === 'POST') {
          const input = await body(request);
          const id = sandbox.submit(account.id, input.group_id, input.month, input.rows);
          record(200);
          return json(response, 200, {
            ok: true,
            id,
          });
        }
        const action = url.pathname.match(/^\/api\/sandbox\/proposals\/(\d+)\/(approve|publish)$/);
        if (action && request.method === 'POST') {
          sandbox[action[2]](account.id, Number(action[1]));
          record(200);
          return json(response, 200, { ok: true });
        }
        record(404);
        return json(response, 404, { ok: false, error: 'API not implemented in sandbox' });
      }
      if (!['GET', 'HEAD'].includes(request.method)) return json(response, 405, { ok: false });
      // Only UI/static GETs use the existing app build. Strip auth/cookies and
      // upstream cookies; server-rendered MySQL pages are deliberately not proxied.
      if (
        !['/login', '/attendance'].includes(url.pathname) &&
        !url.pathname.startsWith('/_next/') &&
        url.pathname !== '/favicon.ico'
      ) {
        return json(response, 404, {
          ok: false,
          error: 'Sandbox UI supports login and attendance only',
        });
      }
      const result = await fetch(new URL(url.pathname + url.search, upstream), {
        redirect: 'manual',
      });
      const headers = {};
      for (const [key, value] of result.headers)
        if (
          ![
            'set-cookie',
            'content-length',
            'content-encoding',
            'transfer-encoding',
            'connection',
          ].includes(key)
        )
          headers[key] = value;
      headers['Cache-Control'] = 'no-store';
      const content = Buffer.from(await result.arrayBuffer());
      response.writeHead(result.status, headers);
      response.end(content);
    } catch (error) {
      const forbidden = /Forbidden/.test(error.message);
      record(forbidden ? 403 : 400, forbidden ? 'scope-denied' : 'invalid-operation');
      json(response, forbidden ? 403 : 400, {
        ok: false,
        error: forbidden ? 'Outside sandbox unit scope or capability' : 'Invalid sandbox operation',
      });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}`,
    requestLog,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      sessions.clear();
      sandbox.close();
    },
  };
}
module.exports = { startSandboxBrowserServer };
