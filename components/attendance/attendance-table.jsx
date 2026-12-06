'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react';
import { memo, useCallback, useMemo } from 'react';
import { useAppLocale, useAppViewMode } from '@/components/app-shell';
import DataTable from '@/components/ui/data-table';
import { STATUS_MAP } from '@/lib/attendance-helpers';
import { getUIText } from '@/lib/localization/ui-texts';
import { compactDateDayLabel } from '@/lib/schedule-helpers';
import { shiftClassName } from '@/lib/shift-helpers';

function AttendanceTable({
  loading,
  error,
  rows,
  onEdit,
  holidayMap = {},
  showReviewDetails = true,
}) {
  const { locale } = useAppLocale();
  const resolvedLocale = locale === 'id' ? 'id' : 'en';
  const viewMode = useAppViewMode();
  const t = useCallback((path) => getUIText(path, resolvedLocale), [resolvedLocale]);
  const columns = useMemo(
    () => [
      {
        key: 'date',
        header: t('attendancePage.table.date'),
        render: (row) => {
          const date = String(row.scan_date || '').slice(0, 10);
          const holiday = holidayMap[date];
          const weekday = new Date(`${date}T00:00:00`).getDay();
          const now = new Date();
          const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const tone = holiday
            ? 'text-rose-600 dark:text-rose-300'
            : weekday === 0
              ? 'text-rose-600 dark:text-rose-300'
              : weekday === 5
                ? 'text-emerald-600 dark:text-emerald-300'
                : date === today
                  ? 'text-cyan-600 dark:text-cyan-300'
                  : 'text-muted-foreground';
          return date ? (
            <div
              title={holiday?.name ? `${date} - ${holiday.name}` : date}
              className="font-mono text-xs"
            >
              <div>{compactDateDayLabel(date, resolvedLocale === 'id' ? 'id-ID' : 'en-US')}</div>
              <div className={tone}>{holiday?.name || date}</div>
            </div>
          ) : (
            '-'
          );
        },
      },
      {
        key: 'name',
        header: t('attendancePage.table.name'),
        render: (row) =>
          row.karyawan_id ? (
            <Link
              href={`/employees/${row.karyawan_id}`}
              className="font-medium text-foreground hover:text-primary"
            >
              {row.nama}
            </Link>
          ) : (
            <span className="font-medium">{row.nama}</span>
          ),
      },
      {
        key: 'group',
        header: t('attendancePage.table.group'),
        render: (row) => row.nama_group || '-',
      },
      {
        key: 'shift',
        header: t('attendancePage.table.shift'),
        render: (row) =>
          row.nama_shift ? (
            <span
              className={`inline-flex rounded border px-2 py-0.5 text-xs ${shiftClassName(row.nama_shift)}`}
            >
              {row.nama_shift}
            </span>
          ) : (
            '-'
          ),
      },
      ...[
        { key: 'in', field: 'masuk', scheduled: 'jam_masuk', flag: 'terlambat', label: 'late' },
        {
          key: 'out',
          field: 'keluar',
          scheduled: 'jam_keluar',
          flag: 'pulang_awal',
          label: 'earlyLeave',
        },
      ].map(({ key, field, scheduled, flag, label }) => ({
        key,
        header: t(`attendancePage.table.${key}`),
        render: (row) => (
          <div className="font-mono text-xs">
            <div className="inline-flex items-center gap-1.5">
              {row[field] ?? '-'}
              {row.flags?.includes(flag) && (
                <AlertTriangle
                  className="h-3 w-3 text-amber-500"
                  aria-label={t(`attendancePage.table.${label}`)}
                />
              )}
            </div>
            {row[scheduled] && (
              <div className="text-muted-foreground">
                {t('attendancePage.table.schedule')}: {row[scheduled].slice(0, 5)}
              </div>
            )}
          </div>
        ),
      })),
      {
        key: 'duration',
        header: t('attendancePage.table.duration'),
        render: (row) => row.durasi_label || '-',
      },
      {
        key: 'status',
        header: t('attendancePage.table.status'),
        render: (row) => {
          const status = STATUS_MAP[row.computed_status] ?? STATUS_MAP.lainnya;
          const Icon = row.computed_status === 'normal' ? CheckCircle2 : AlertTriangle;
          return (
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${status.cls}`}
            >
              <Icon className="h-3 w-3" />
              {status.label}
            </span>
          );
        },
      },
      ...(showReviewDetails
        ? [
            {
              key: 'review',
              header: t('attendancePage.table.review'),
              render: (row) =>
                t(
                  `attendancePage.table.${row.reviewed_status === 'reviewed' ? 'reviewed' : row.reviewed_status === 'pending' ? 'pending' : 'notRequired'}`
                ),
            },
            {
              key: 'note',
              header: t('attendancePage.table.note'),
              render: (row) => <span className="break-words">{row.note_catatan || '-'}</span>,
            },
            {
              key: 'action',
              header: '',
              mobileLabel: t('attendancePage.table.noteAction'),
              render: (row) =>
                onEdit ? (
                  <button
                    type="button"
                    onClick={() => onEdit(row)}
                    className="btn-outline min-h-0 px-2.5 py-1.5 text-xs"
                  >
                    <Pencil className="h-3 w-3" />
                    {t('attendancePage.table.noteAction')}
                  </button>
                ) : null,
            },
          ]
        : []),
    ],
    [holidayMap, onEdit, resolvedLocale, showReviewDetails, t]
  );

  return (
    <DataTable
      columns={columns}
      rows={rows}
      loading={loading}
      error={error}
      view={viewMode}
      rowKey={(row) => `${row.pin}-${row.scan_date}`}
      loadingLabel={t('attendancePage.table.loading')}
      emptyLabel={t('attendancePage.table.noRecords')}
    />
  );
}

export default memo(AttendanceTable);
