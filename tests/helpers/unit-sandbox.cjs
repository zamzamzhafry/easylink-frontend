// Test-only relational harness. Not imported by app/lib runtime modules.
const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

function createUnitSandbox() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(readFileSync(resolve(__dirname, '../fixtures/unit-sandbox.sql'), 'utf8'));
    db.exec(`
      INSERT INTO tb_group VALUES (1, 'Sample Unit A'), (2, 'Sample Unit B');
      INSERT INTO auth_accounts VALUES (1, 'sample-unit-a', 'unit'),
        (2, 'sample-unit-b', 'unit'), (3, 'sample-hr', 'hr'), (4, 'sample-no-scope', 'unit');
      INSERT INTO auth_account_group_scope VALUES (1,1), (2,2), (3,1), (3,2);
      INSERT INTO tb_karyawan VALUES (11, 'Sample Employee A'), (22, 'Sample Employee B');
      INSERT INTO tb_employee_group VALUES (11,1), (22,2);
      INSERT INTO machine_identity VALUES ('sample-machine-a','7',11), ('sample-machine-b','7',22);
      INSERT INTO raw_scans VALUES (1,'sample-machine-a','7','2026-12-01T21:00:00+07:00'),
        (2,'sample-machine-a','7','2026-12-02T07:00:00+07:00'),
        (3,'sample-machine-b','7','2026-12-01T07:00:00+07:00');
    `);
  } catch (error) {
    db.close();
    throw error;
  }
  const get = (sql, ...params) => db.prepare(sql).get(...params);
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const scope = (accountId, groupId, role) => {
    const account = get('SELECT * FROM auth_accounts WHERE id = ?', accountId);
    if (
      !account ||
      (role && account.role_key !== role) ||
      !get(
        'SELECT 1 FROM auth_account_group_scope WHERE account_id = ? AND group_id = ?',
        accountId,
        groupId
      )
    ) {
      throw new Error('Forbidden scope or capability');
    }
  };
  const transaction = (operation) => {
    db.exec('BEGIN');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const audit = (account, group, action, entity) =>
    run(
      'INSERT INTO sandbox_audit(account_id, group_id, action, entity_id) VALUES (?,?,?,?)',
      account,
      group,
      action,
      entity
    );
  const version = (group, month) =>
    get('SELECT * FROM published_schedule WHERE group_id = ? AND month = ?', group, month)
      ?.version || 0;
  const validateRows = (group, month, rows) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(rows) || !rows.length)
      throw new Error('Invalid month or rows');
    const seen = new Set();
    return rows.map((row) => {
      const date = String(row.date || '');
      const key = `${row.employee_id}:${date}`;
      if (
        !get(
          'SELECT 1 FROM tb_employee_group WHERE karyawan_id = ? AND group_id = ?',
          row.employee_id,
          group
        ) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !date.startsWith(`${month}-`) ||
        Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
        new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date ||
        !['day', 'night'].includes(row.shift) ||
        seen.has(key)
      )
        throw new Error('Invalid or out-of-unit schedule row');
      seen.add(key);
      return { employee_id: row.employee_id, date, shift: row.shift };
    });
  };
  return {
    db,
    close: () => db.close(),
    submit(account, group, month, rows) {
      scope(account, group, 'unit');
      const payload = JSON.stringify(validateRows(group, month, rows));
      return transaction(() => {
        const result = run(
          "INSERT INTO schedule_proposals(group_id, month, requester_account_id, base_version, payload, status) VALUES (?,?,?,?,?,'submitted')",
          group,
          month,
          account,
          version(group, month),
          payload
        );
        const id = Number(result.lastInsertRowid);
        audit(account, group, 'schedule.submitted', id);
        return id;
      });
    },
    approve(account, id) {
      return transaction(() => {
        const proposal = get('SELECT * FROM schedule_proposals WHERE id = ?', id);
        if (!proposal) throw new Error('Not found');
        scope(account, proposal.group_id, 'hr');
        if (account === proposal.requester_account_id || proposal.status !== 'submitted')
          throw new Error('Invalid approval');
        if (version(proposal.group_id, proposal.month) !== proposal.base_version)
          throw new Error('Stale proposal');
        validateRows(proposal.group_id, proposal.month, JSON.parse(proposal.payload));
        run(
          "UPDATE schedule_proposals SET status = 'approved', approver_account_id = ? WHERE id = ?",
          account,
          id
        );
        audit(account, proposal.group_id, 'schedule.approved', id);
      });
    },
    publish(account, id) {
      return transaction(() => {
        const proposal = get('SELECT * FROM schedule_proposals WHERE id = ?', id);
        if (!proposal) throw new Error('Not found');
        scope(account, proposal.group_id, 'hr');
        if (
          proposal.status !== 'approved' ||
          version(proposal.group_id, proposal.month) !== proposal.base_version
        )
          throw new Error('Not approved or stale');
        validateRows(proposal.group_id, proposal.month, JSON.parse(proposal.payload));
        run(
          'INSERT INTO published_schedule VALUES (?,?,?,?,?) ON CONFLICT(group_id,month) DO UPDATE SET version=excluded.version, proposal_id=excluded.proposal_id, payload=excluded.payload',
          proposal.group_id,
          proposal.month,
          proposal.base_version + 1,
          id,
          proposal.payload
        );
        run("UPDATE schedule_proposals SET status = 'published' WHERE id = ?", id);
        audit(account, proposal.group_id, 'schedule.published', id);
      });
    },
    readSchedule(account, group, month) {
      scope(account, group);
      return (
        get('SELECT * FROM published_schedule WHERE group_id = ? AND month = ?', group, month) ||
        null
      );
    },
    clarify(account, group, employee, date, reason) {
      scope(account, group, 'unit');
      if (
        !get(
          'SELECT 1 FROM tb_employee_group WHERE karyawan_id=? AND group_id=?',
          employee,
          group
        ) ||
        !reason?.trim()
      )
        throw new Error('Invalid clarification');
      return transaction(() => {
        const result = run(
          "INSERT INTO attendance_clarifications(requester_account_id, group_id, employee_id, work_date, reason, status) VALUES (?,?,?,?,?,'submitted')",
          account,
          group,
          employee,
          date,
          reason
        );
        const id = Number(result.lastInsertRowid);
        audit(account, group, 'clarification.submitted', id);
        return id;
      });
    },
    decideClarification(account, id, approved, note) {
      return transaction(() => {
        const item = get('SELECT * FROM attendance_clarifications WHERE id=?', id);
        if (!item) throw new Error('Not found');
        scope(account, item.group_id, 'hr');
        if (item.status !== 'submitted' || !note?.trim()) throw new Error('Invalid decision');
        run(
          'UPDATE attendance_clarifications SET status=?, reviewer_account_id=?, decision_note=? WHERE id=?',
          approved ? 'approved' : 'rejected',
          account,
          note,
          id
        );
        audit(account, item.group_id, 'clarification.decided', id);
      });
    },
  };
}
module.exports = { createUnitSandbox };
