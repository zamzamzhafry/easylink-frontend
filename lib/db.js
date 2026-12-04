// lib/db.js  — MySQL2 connection pool (XAMPP defaults for dev only)
import mysql from 'mysql2/promise';

const isProd = process.env.NODE_ENV === 'production';

function assertProductionConfig() {
  if (!isProd) return;

  const missing = ['DB_HOST', 'DB_USER', 'DB_NAME'].filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required DB env vars in production: ${missing.join(', ')}`);
  }
  // DB_PASSWORD is checked separately — it must be explicitly set (even if empty)
  if (process.env.DB_PASSWORD === undefined) {
    throw new Error('DB_PASSWORD env var must be explicitly set in production');
  }
}

function createPool() {
  assertProductionConfig();

  return mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'demo_easylinksdk',
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    queueLimit: 0,
    timezone: process.env.DB_TIMEZONE || '+07:00', // WIB
  });
}

// The pool is created lazily on first use rather than at module load.
//
// Route modules are imported during `next build` page-data collection, where DB
// env vars are typically absent. Validating eagerly made the build fail even
// though no query runs at build time. Deferring to first access keeps the
// production guard intact (it still throws before any connection is made)
// without coupling it to module evaluation.
//
// In dev the instance is cached on globalThis so HMR module reloads reuse one
// pool instead of leaking a new one per reload.
const POOL_CACHE_KEY = Symbol.for('easylink.mysql.pool');

function getPool() {
  const cache = globalThis;
  if (!cache[POOL_CACHE_KEY]) {
    cache[POOL_CACHE_KEY] = createPool();
  }
  return cache[POOL_CACHE_KEY];
}

// Preserve the existing `pool.query(...)` / `pool.getConnection()` call sites by
// proxying property access to the lazily created pool. Mutations are forwarded
// to the real instance so tests can still stub methods such as `getConnection`.
/** @type {import('mysql2/promise').Pool} */
const pool = /** @type {any} */ (
  new Proxy(
    {},
    {
      get(_target, prop) {
        const instance = getPool();
        const value = instance[prop];
        return typeof value === 'function' ? value.bind(instance) : value;
      },
      set(_target, prop, value) {
        getPool()[prop] = value;
        return true;
      },
      deleteProperty(_target, prop) {
        delete getPool()[prop];
        return true;
      },
      has(_target, prop) {
        return prop in getPool();
      },
      getOwnPropertyDescriptor(_target, prop) {
        return Object.getOwnPropertyDescriptor(getPool(), prop);
      },
      ownKeys() {
        return Reflect.ownKeys(getPool());
      },
    }
  )
);

export default pool;
