import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Extract only known DDL from the discovered April snapshot. Never copy rows,
// SQL comments, credentials, view definers, database names or sample accounts.
const sourceRoot = process.argv[2];
if (!sourceRoot) throw new Error('Usage: node scripts/extract-test-schema.mjs SOURCE_REPO');
const dump = readFileSync(resolve(sourceRoot, 'docs/demo_easylinksdk 23_04_26.sql'), 'utf8');
const standalone = readFileSync(resolve(sourceRoot, 'migration_standalone_account_auth.sql'), 'utf8');
const tables = new Set([
  'tb_attendance_note', 'tb_device', 'tb_employee_group', 'tb_group',
  'tb_group_schedule', 'tb_karyawan', 'tb_karyawan_auth', 'tb_karyawan_roles',
  'tb_scanlog', 'tb_scanlog_hidden', 'tb_scanlog_review_mutation_audit',
  'tb_scanlog_review_tag', 'tb_scanlog_safe_batches', 'tb_scanlog_safe_events',
  'tb_schedule', 'tb_schedule_revision_requests', 'tb_shift_type', 'tb_user',
  'tb_user_group_access', 'scanlog_events',
]);
const ddl = [];
const found = new Set();
for (const match of dump.matchAll(/^(CREATE TABLE|ALTER TABLE) `([a-z_]+)`[\s\S]*?;\s*$/gm)) {
  if (!tables.has(match[2])) continue;
  const statement = match[0].trim().replace(/, AUTO_INCREMENT=\d+/g, '');
  const syntax = statement.replace(/'(?:''|\\.|[^'])*'/g, "''");
  if (!/^(CREATE TABLE|ALTER TABLE) /.test(statement) || /\b(?:INSERT|REPLACE|DROP|USE|DEFINER)\b/i.test(syntax)) {
    throw new Error(`Unsafe DDL for ${match[2]}`);
  }
  found.add(match[2]);
  ddl.push(statement);
}
for (const table of tables) if (!found.has(table)) throw new Error(`Missing table: ${table}`);
const accountDdl = [...standalone.matchAll(/^CREATE TABLE IF NOT EXISTS `(auth_accounts|auth_account_group_scope)`[\s\S]*?;\s*$/gm)].map(match => match[0].trim());
if (accountDdl.length !== 2) throw new Error('Expected two standalone account tables');
const output = [
  '-- TEST ONLY: empty legacy schema snapshot; not a production migration.',
  '-- Extracted from April 2026 dump + standalone-account DDL in parent repo.',
  '-- No source rows, passwords, devices, database selection or view definers.',
  '-- Import only into an explicitly isolated test schema.',
  ...ddl, ...accountDdl, '',
].join('\n\n');
writeFileSync('tests/fixtures/legacy-schema.sql', output);
console.log(`Extracted ${found.size + accountDdl.length} empty tables; ${ddl.length + accountDdl.length} DDL statements.`);
