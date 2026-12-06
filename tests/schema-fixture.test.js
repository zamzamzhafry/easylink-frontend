import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const schema = readFileSync(new URL('./fixtures/legacy-schema.sql', import.meta.url), 'utf8');

test('legacy schema fixture contains DDL only, no data or environment selection', () => {
  const withoutComments = schema.replace(/^--.*$/gm, '');
  const statements = withoutComments.split(';').map(value => value.trim()).filter(Boolean);
  assert.equal(statements.length, 61);
  for (const statement of statements) assert.match(statement, /^(CREATE TABLE|ALTER TABLE) /);
  assert.doesNotMatch(withoutComments, /\b(?:INSERT\s+INTO|REPLACE\s+INTO|DROP\s|USE\s|DEFINER\s*=|CREATE\s+DATABASE)\b/i);
  assert.doesNotMatch(withoutComments, /AUTO_INCREMENT\s*=\s*\d+/i);
});

test('schema preserves standalone account scope and employee-bound legacy approval', () => {
  assert.match(schema, /CREATE TABLE IF NOT EXISTS `auth_accounts`/);
  assert.match(schema, /UNIQUE KEY `uq_auth_account_group_scope` \(`account_id`,`group_id`\)/);
  assert.match(schema, /FOREIGN KEY \(`account_id`\) REFERENCES `auth_accounts`/);
  assert.match(schema, /CREATE TABLE `tb_schedule_revision_requests`/);
  assert.match(schema, /`requester_karyawan_id` int\(11\) NOT NULL/);
  assert.match(schema, /FOREIGN KEY \(`requester_karyawan_id`\) REFERENCES `tb_karyawan`/);
});

test('schema retains device composite key and one employee-day schedule key', () => {
  assert.match(schema, /ALTER TABLE `tb_user`\s+ADD PRIMARY KEY \(`pin`,`sn`\)/);
  assert.match(schema, /ADD UNIQUE KEY `uq_sched` \(`karyawan_id`,`tanggal`\)/);
  assert.match(schema, /ALTER TABLE `tb_employee_group`\s+ADD PRIMARY KEY \(`karyawan_id`\)/);
});
