import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUnitSandbox } from './helpers/unit-sandbox.cjs';

const row = (shift = 'day') => [{ employee_id: 11, date: '2026-12-01', shift }];
function sandboxTest(name, run) {
  test(name, () => {
    const sandbox = createUnitSandbox();
    try {
      run(sandbox);
    } finally {
      sandbox.close();
    }
  });
}

sandboxTest('SQLite sandbox imports enforced schema and independent unit/HR accounts', ({ db }) => {
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM auth_accounts').get().n, 4);
  assert.equal(db.prepare('SELECT count(*) AS n FROM tb_karyawan').get().n, 2);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.throws(() => db.exec('INSERT INTO tb_employee_group VALUES (99,1)'), /FOREIGN KEY/);
});
sandboxTest('unit cannot read or submit another unit and no-scope account fails closed', (s) => {
  assert.throws(() => s.readSchedule(1, 2, '2026-12'), /Forbidden/);
  assert.throws(() => s.submit(1, 2, '2026-12', row()), /Forbidden/);
  assert.throws(() => s.submit(4, 1, '2026-12', row()), /Forbidden/);
  assert.throws(
    () => s.submit(1, 1, '2026-12', [{ employee_id: 22, date: '2026-12-01', shift: 'day' }]),
    /Invalid/
  );
});
sandboxTest('initial schedule is ineffective until HR approval and explicit publication', (s) => {
  const id = s.submit(1, 1, '2026-12', row());
  assert.equal(s.readSchedule(1, 1, '2026-12'), null);
  assert.throws(() => s.publish(3, id), /Not approved/);
  assert.throws(() => s.approve(1, id), /Forbidden/);
  s.approve(3, id);
  assert.equal(s.readSchedule(1, 1, '2026-12'), null);
  s.publish(3, id);
  assert.equal(s.readSchedule(1, 1, '2026-12').version, 1);
  assert.throws(() => s.publish(3, id), /Not approved/);
});
sandboxTest(
  'pending revision retains published schedule and stale competing proposal fails',
  (s) => {
    const first = s.submit(1, 1, '2026-12', row());
    s.approve(3, first);
    s.publish(3, first);
    const next = s.submit(1, 1, '2026-12', row('night'));
    const competing = s.submit(1, 1, '2026-12', row());
    assert.equal(JSON.parse(s.readSchedule(1, 1, '2026-12').payload)[0].shift, 'day');
    s.approve(3, next);
    s.publish(3, next);
    assert.equal(s.readSchedule(1, 1, '2026-12').version, 2);
    assert.throws(() => s.approve(3, competing), /Stale/);
    assert.equal(
      s.db.prepare('SELECT status FROM schedule_proposals WHERE id=?').get(competing).status,
      'submitted'
    );
  }
);
sandboxTest(
  'submitted snapshot is frozen and validation rejects invalid dates and duplicate cells',
  (s) => {
    const id = s.submit(1, 1, '2026-12', row());
    assert.throws(
      () => s.db.prepare('UPDATE schedule_proposals SET payload=? WHERE id=?').run('[]', id),
      /immutable/
    );
    assert.throws(() => s.submit(1, 1, '2026-12', [...row(), ...row()]), /Invalid/);
    assert.throws(
      () => s.submit(1, 1, '2026-02', [{ employee_id: 11, date: '2026-02-30', shift: 'day' }]),
      /Invalid/
    );
  }
);
sandboxTest('publication rollback preserves previous version if audit write fails', (s) => {
  const first = s.submit(1, 1, '2026-12', row());
  s.approve(3, first);
  s.publish(3, first);
  const next = s.submit(1, 1, '2026-12', row('night'));
  s.approve(3, next);
  s.db.exec(
    "CREATE TRIGGER fail_publish_audit BEFORE INSERT ON sandbox_audit WHEN NEW.action='schedule.published' BEGIN SELECT RAISE(ABORT,'Injected audit failure'); END;"
  );
  assert.throws(() => s.publish(3, next), /Injected/);
  assert.equal(s.readSchedule(1, 1, '2026-12').version, 1);
  assert.equal(
    s.db.prepare('SELECT status FROM schedule_proposals WHERE id=?').get(next).status,
    'approved'
  );
});
sandboxTest(
  'device serial disambiguates identical PINs and scan rows cannot be edited',
  ({ db }) => {
    const rows = db
      .prepare(
        'SELECT i.employee_id FROM raw_scans r JOIN machine_identity i ON i.sn=r.sn AND i.pin=r.pin ORDER BY r.id'
      )
      .all();
    assert.deepEqual(
      rows.map((r) => r.employee_id),
      [11, 11, 22]
    );
    assert.throws(() => db.exec("UPDATE raw_scans SET pin='other' WHERE id=1"), /immutable/);
    assert.throws(() => db.exec('DELETE FROM raw_scans WHERE id=1'), /immutable/);
  }
);
sandboxTest('clarification uses separate approval and leaves scans and schedule unchanged', (s) => {
  const scans = JSON.stringify(s.db.prepare('SELECT * FROM raw_scans ORDER BY id').all());
  const id = s.clarify(1, 1, 11, '2026-12-01', 'Synthetic missing-punch explanation');
  assert.throws(() => s.decideClarification(1, id, true, 'Sample approval'), /Forbidden/);
  s.decideClarification(3, id, true, 'Synthetic verification');
  assert.equal(s.readSchedule(1, 1, '2026-12'), null);
  assert.equal(JSON.stringify(s.db.prepare('SELECT * FROM raw_scans ORDER BY id').all()), scans);
  assert.equal(
    s.db.prepare('SELECT reviewer_account_id FROM attendance_clarifications WHERE id=?').get(id)
      .reviewer_account_id,
    3
  );
});
