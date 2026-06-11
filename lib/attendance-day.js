/**
 * Canonical attendance computation seam.
 *
 * See:
 *   - docs/adr/0002-attendance-status-overnight-unification.md (Accepted)
 *   - docs/adr/0003-attendance-route-db-status-source.md (Accepted)
 *   - docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md
 *
 * Scope (grill Round 1b, hardened): scan pairing -> status classification ->
 * icon inference -> canonical attendance-day shape. Shift resolution stays in
 * the caller, but the NORMALIZED, overnight-aware shift context is passed in
 * (grill Round 3a). The module is pure of I/O.
 *
 * Status vocabulary (ADR-0002):
 *   normal | terlambat | pulang_awal | tidak_hadir | double_punch
 */

// Single canonical lateness/early-leave threshold (ADR-0002 Consequences).
// No route keeps its own copy. A future stricter rule passes an override in
// the input contract instead of re-copying this literal.
export const LATE_THRESHOLD_MINUTES = 15;

export const SHIFT_ICON_MAP = {
  sun: '☀️',
  sunset: '🌇',
  moon: '🌙',
  briefcase: '💼',
  bed: '🛌',
  plane: '✈️',
  star: '⭐',
  shield: '🛡️',
};

export function inferShiftIconKey(name) {
  const normalized = String(name ?? '').toLowerCase();
  if (normalized.includes('pagi')) return 'sun';
  if (normalized.includes('siang')) return 'sunset';
  if (normalized.includes('malam')) return 'moon';
  if (normalized.includes('middle')) return 'briefcase';
  if (normalized.includes('libur')) return 'bed';
  if (normalized.includes('cuti')) return 'plane';
  if (normalized.includes('non')) return 'shield';
  return 'star';
}

export function shiftIcon(shift) {
  const key = shift?.icon_key || inferShiftIconKey(shift?.nama_shift);
  return SHIFT_ICON_MAP[key] ?? SHIFT_ICON_MAP.star;
}

export function toMinutes(timeValue) {
  if (timeValue == null || timeValue === '') return null;
  const [hh = '0', mm = '0'] = String(timeValue).split(':');
  const h = Number.parseInt(hh, 10);
  const m = Number.parseInt(mm, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function classifyAttendanceStatus(
  { firstScan, lastScan, shiftIn, shiftOut, nextDay = false, scanCount = 0 } = {},
  thresholdMinutes = LATE_THRESHOLD_MINUTES
) {
  if (!firstScan || !lastScan) return 'tidak_hadir';

  const inM = toMinutes(firstScan);
  const outM = toMinutes(lastScan);
  const shiftInM = toMinutes(shiftIn);
  let shiftOutM = toMinutes(shiftOut);

  let status = 'normal';

  if (shiftInM != null && inM != null && inM - shiftInM > thresholdMinutes) {
    status = 'terlambat';
  }

  if (shiftOutM != null && outM != null) {
    // Overnight normalization (ADR-0002): every caller inherits the wrap.
    if (nextDay && shiftOutM < 12 * 60) shiftOutM += 24 * 60;
    const adjustedOut = nextDay && outM < 12 * 60 ? outM + 24 * 60 : outM;
    if (status === 'normal' && shiftOutM - adjustedOut > thresholdMinutes) {
      status = 'pulang_awal';
    }
  }

  if (Number(scanCount || 0) > 2 && status === 'normal') status = 'double_punch';

  return status;
}

function resolveHoliday(holidayMap, dateKey) {
  if (!holidayMap || !dateKey) return null;
  const entry = holidayMap[dateKey] ?? holidayMap[String(dateKey).slice(0, 10)];
  if (!entry) return null;
  if (typeof entry === 'string') return { name: entry };
  return entry;
}

export function computeAttendanceDay({
  employee = {},
  date,
  shift = {},
  scans = [],
  holidayMap = null,
  options = {},
} = {}) {
  const dateKey = String(date || '').slice(0, 10);
  const thresholdMinutes = Number.isFinite(options.thresholdMinutes)
    ? options.thresholdMinutes
    : LATE_THRESHOLD_MINUTES;

  const punchTimes = Array.isArray(scans)
    ? scans.map((value) => String(value || '').slice(0, 8)).filter(Boolean)
    : [];
  const scanCount = punchTimes.length;
  const firstScan = scanCount > 0 ? punchTimes[0] : null;
  const lastScan = scanCount > 0 ? punchTimes[punchTimes.length - 1] : null;

  const nextDay = Number(shift?.next_day ?? 0) === 1 || shift?.next_day === true;
  const shiftIn = shift?.jam_masuk ?? null;
  const shiftOut = shift?.jam_keluar ?? null;

  const holiday = resolveHoliday(holidayMap, dateKey);

  const status = classifyAttendanceStatus(
    { firstScan, lastScan, shiftIn, shiftOut, nextDay, scanCount },
    thresholdMinutes
  );

  return {
    employee: {
      pin: employee?.pin ?? null,
      nama: employee?.nama ?? null,
      nama_group: employee?.nama_group ?? null,
    },
    date: dateKey,
    shift: {
      nama_shift: shift?.nama_shift ?? null,
      icon_key: shift?.icon_key || inferShiftIconKey(shift?.nama_shift),
      icon: shiftIcon(shift),
      jam_masuk: shiftIn,
      jam_keluar: shiftOut,
      next_day: nextDay,
    },
    status,
    flags: status === 'normal' ? [] : [status],
    punch_times: punchTimes,
    scan_count: scanCount,
    first_scan: firstScan,
    last_scan: lastScan,
    holiday: holiday ? { name: holiday.name ?? null } : null,
  };
}

export function toQuickSummaryRow(attendanceDay, options = {}) {
  if (!attendanceDay) return null;
  const emptyCell = options.emptyCellLabel || '-';
  const employee = attendanceDay.employee || {};
  const punchText =
    Array.isArray(attendanceDay.punch_times) && attendanceDay.punch_times.length > 0
      ? attendanceDay.punch_times.map((t) => String(t).slice(0, 5)).join(' | ')
      : emptyCell;

  return {
    employee_name: employee.nama || `PIN ${employee.pin ?? '-'}`,
    employee_pin: employee.pin ?? '-',
    employee_group: employee.nama_group || options.emptyGroupLabel || 'Ungrouped',
    date: attendanceDay.date,
    status: attendanceDay.status,
    total_punches: attendanceDay.scan_count ?? 0,
    punches: punchText,
  };
}
