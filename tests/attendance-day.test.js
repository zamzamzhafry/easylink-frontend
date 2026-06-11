import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

const {
  LATE_THRESHOLD_MINUTES,
  toMinutes,
  inferShiftIconKey,
  classifyAttendanceStatus,
  computeAttendanceDay,
  toQuickSummaryRow,
} = await import('../lib/attendance-day.js');

const dayShift = { nama_shift: 'Pagi', jam_masuk: '08:00', jam_keluar: '17:00', next_day: 0 };
const nightShift = { nama_shift: 'Malam', jam_masuk: '22:00', jam_keluar: '06:00', next_day: 1 };

describe('classifyAttendanceStatus', () => {
  test('on-time day shift is normal', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '08:05',
        lastScan: '17:01',
        shiftIn: '08:00',
        shiftOut: '17:00',
      }),
      'normal'
    );
  });

  test('late beyond threshold is terlambat', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '08:20',
        lastScan: '17:00',
        shiftIn: '08:00',
        shiftOut: '17:00',
      }),
      'terlambat'
    );
  });

  test('exactly at threshold is not late', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '08:15',
        lastScan: '17:00',
        shiftIn: '08:00',
        shiftOut: '17:00',
      }),
      'normal'
    );
  });

  test('early leave is pulang_awal', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '08:00',
        lastScan: '16:30',
        shiftIn: '08:00',
        shiftOut: '17:00',
      }),
      'pulang_awal'
    );
  });

  test('no scans is tidak_hadir (absent)', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: null,
        lastScan: null,
        shiftIn: '08:00',
        shiftOut: '17:00',
      }),
      'tidak_hadir'
    );
  });

  test('more than two punches on an otherwise-normal day is double_punch', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '08:00',
        lastScan: '17:00',
        shiftIn: '08:00',
        shiftOut: '17:00',
        scanCount: 3,
      }),
      'double_punch'
    );
  });

  // ADR-0002 fix: overnight early-leave must be detected (was a bug in
  // performance/report which skipped early-leave on next_day shifts).
  test('night-shift early-leave is pulang_awal (ADR-0002 overnight wrap)', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '22:05',
        lastScan: '05:30',
        shiftIn: '22:00',
        shiftOut: '06:00',
        nextDay: true,
      }),
      'pulang_awal'
    );
  });

  test('night-shift on-time is normal across midnight', () => {
    assert.equal(
      classifyAttendanceStatus({
        firstScan: '22:03',
        lastScan: '06:02',
        shiftIn: '22:00',
        shiftOut: '06:00',
        nextDay: true,
      }),
      'normal'
    );
  });

  test('optional threshold override tightens lateness', () => {
    assert.equal(
      classifyAttendanceStatus(
        { firstScan: '08:06', lastScan: '17:00', shiftIn: '08:00', shiftOut: '17:00' },
        5
      ),
      'terlambat'
    );
  });
});

describe('toMinutes', () => {
  test('parses HH:MM and HH:MM:SS', () => {
    assert.equal(toMinutes('08:30'), 510);
    assert.equal(toMinutes('08:30:45'), 510);
  });
  test('returns null for empty/invalid', () => {
    assert.equal(toMinutes(''), null);
    assert.equal(toMinutes(null), null);
    assert.equal(toMinutes('xx:yy'), null);
  });
});

describe('inferShiftIconKey', () => {
  test('canonical mapping', () => {
    assert.equal(inferShiftIconKey('Pagi'), 'sun');
    assert.equal(inferShiftIconKey('Siang'), 'sunset');
    assert.equal(inferShiftIconKey('Malam'), 'moon');
    assert.equal(inferShiftIconKey('Middle'), 'briefcase');
    assert.equal(inferShiftIconKey('Libur'), 'bed');
    assert.equal(inferShiftIconKey('Cuti'), 'plane');
    assert.equal(inferShiftIconKey('Non-shift'), 'shield');
    assert.equal(inferShiftIconKey('Whatever'), 'star');
  });
});

describe('computeAttendanceDay — snapshot fixtures', () => {
  const employee = { pin: '1001', nama: 'Budi', nama_group: 'Ops' };

  test('FIXTURE night-shift-with-early-leave', () => {
    const day = computeAttendanceDay({
      employee,
      date: '2026-06-10',
      shift: nightShift,
      scans: ['22:05:00', '05:30:00'],
    });
    assert.equal(day.status, 'pulang_awal');
    assert.equal(day.shift.next_day, true);
    assert.equal(day.shift.icon_key, 'moon');
    assert.equal(day.scan_count, 2);
    assert.equal(day.first_scan, '22:05:00');
    assert.equal(day.last_scan, '05:30:00');
    assert.deepEqual(day.flags, ['pulang_awal']);
  });

  test('FIXTURE absent', () => {
    const day = computeAttendanceDay({ employee, date: '2026-06-10', shift: dayShift, scans: [] });
    assert.equal(day.status, 'tidak_hadir');
    assert.equal(day.scan_count, 0);
    assert.equal(day.first_scan, null);
    assert.deepEqual(day.flags, ['tidak_hadir']);
  });

  test('FIXTURE double-punch', () => {
    const day = computeAttendanceDay({
      employee,
      date: '2026-06-10',
      shift: dayShift,
      scans: ['08:00', '12:00', '17:00'],
    });
    assert.equal(day.status, 'double_punch');
    assert.equal(day.scan_count, 3);
  });

  test('holidayMap surfaces holiday name', () => {
    const day = computeAttendanceDay({
      employee,
      date: '2026-06-10',
      shift: dayShift,
      scans: [],
      holidayMap: { '2026-06-10': { name: 'Hari Raya' } },
    });
    assert.deepEqual(day.holiday, { name: 'Hari Raya' });
  });
});

describe('toQuickSummaryRow projection', () => {
  test('projects an attendance day onto the canonical row', () => {
    const day = computeAttendanceDay({
      employee: { pin: '1001', nama: 'Budi', nama_group: 'Ops' },
      date: '2026-06-10',
      shift: dayShift,
      scans: ['08:01:00', '17:02:00'],
    });
    const row = toQuickSummaryRow(day);
    assert.equal(row.employee_name, 'Budi');
    assert.equal(row.employee_pin, '1001');
    assert.equal(row.employee_group, 'Ops');
    assert.equal(row.status, 'normal');
    assert.equal(row.total_punches, 2);
    assert.equal(row.punches, '08:01 | 17:02');
  });

  test('falls back for missing name/group', () => {
    const row = toQuickSummaryRow(
      computeAttendanceDay({
        employee: { pin: '9' },
        date: '2026-06-10',
        shift: dayShift,
        scans: [],
      })
    );
    assert.equal(row.employee_name, 'PIN 9');
    assert.equal(row.employee_group, 'Ungrouped');
    assert.equal(row.punches, '-');
  });
});

describe('canonical constant', () => {
  test('LATE_THRESHOLD_MINUTES is 15', () => {
    assert.equal(LATE_THRESHOLD_MINUTES, 15);
  });
});
