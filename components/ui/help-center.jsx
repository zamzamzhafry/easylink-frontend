'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Filter, Table2 } from 'lucide-react';
import ModalShell from '@/components/ui/modal-shell';
import usePersistedPreference from '@/hooks/use-persisted-preference';

const TOUR_KEY = 'easylink:v1:help-tour-completed';
const TOUR_STEPS = [
  {
    selector: '.app-shell-main h1',
    title: 'Kenali halaman',
    description: 'Judul menunjukkan halaman dan pekerjaan utama di sini.',
  },
  {
    selector: '.app-shell-main input[type="date"], .app-shell-main select',
    title: 'Atur cakupan',
    description: 'Pilih periode dan filter sebelum membaca hasil.',
  },
  {
    selector: '.app-shell-main .table-shell, .app-shell-main table, .app-shell-main [role="table"]',
    title: 'Baca hasil',
    description: 'Periksa jadwal, data, dan status. Jika kosong, cek filter dan status pemuatan.',
  },
];

function ExampleFilter() {
  const [filter, setFilter] = useState('Semua');
  const [selected, setSelected] = useState('');
  const rows = [
    { name: 'Contoh Pegawai A', status: 'Terlambat' },
    { name: 'Contoh Pegawai B', status: 'Normal' },
  ].filter((row) => filter === 'Semua' || row.status === filter);
  return (
    <div className="space-y-3 rounded-lg border border-border bg-background p-3">
      <label htmlFor="help-example-filter" className="flex items-center gap-2 text-sm font-medium">
        <Filter className="h-4 w-4 text-primary" />
        Contoh filter
        <select
          id="help-example-filter"
          className="ml-auto max-w-36 rounded-md border border-input bg-card px-2 py-1 text-xs"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option>Semua</option>
          <option>Normal</option>
          <option>Terlambat</option>
        </select>
      </label>
      <div className="space-y-2" aria-live="polite">
        {rows.map((row) => (
          <button
            key={row.name}
            type="button"
            onClick={() => setSelected(row.name)}
            aria-pressed={selected === row.name}
            className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-muted aria-pressed:bg-accent"
          >
            <span>{row.name}</span>
            <span className="rounded-full border border-border px-2 py-0.5">{row.status}</span>
          </button>
        ))}
      </div>
      {selected && (
        <p className="text-xs text-muted-foreground" role="status">
          Contoh dipilih: {selected}. Tidak ada data yang disimpan.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Ilustrasi saja · tidak mengubah data aplikasi
      </p>
    </div>
  );
}

function GuidedTour({ onFinish }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const tooltipRef = useRef(null);
  const step = TOUR_STEPS[index];

  const measure = useCallback(() => {
    const target = document.querySelector(step.selector);
    if (!target) {
      setRect(null);
      return false;
    }
    const bounds = target.getBoundingClientRect();
    setRect({ top: bounds.top, left: bounds.left, width: bounds.width, height: bounds.height });
    return true;
  }, [step.selector]);

  useLayoutEffect(() => {
    if (!measure()) {
      if (index < TOUR_STEPS.length - 1) setIndex((current) => current + 1);
      else onFinish(false);
      return undefined;
    }
    const target = document.querySelector(step.selector);
    target?.setAttribute('data-tour-active', 'true');
    target?.setAttribute('aria-current', 'step');
    const previous = document.activeElement;
    tooltipRef.current?.focus();
    const update = () => measure();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      target?.removeAttribute('data-tour-active');
      target?.removeAttribute('aria-current');
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [index, measure, onFinish, step.selector]);

  useEffect(() => {
    const keydown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onFinish(false);
      }
      if (event.key === 'ArrowRight' && index < TOUR_STEPS.length - 1)
        setIndex((value) => value + 1);
      if (event.key === 'ArrowLeft' && index > 0) setIndex((value) => value - 1);
      if (event.key === 'Tab') {
        const nodes = [...(tooltipRef.current?.querySelectorAll('button:not([disabled])') || [])];
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [index, onFinish]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[80]" data-testid="guided-tour">
      {rect ? (
        <>
          <button
            type="button"
            aria-label="Tutup panduan"
            className="pointer-events-auto fixed left-0 top-0 w-full bg-[hsl(var(--shadow-surface)/0.58)]"
            style={{ height: Math.max(0, rect.top - 8) }}
            onClick={() => onFinish(false)}
          />
          <button
            type="button"
            aria-label="Tutup panduan"
            className="pointer-events-auto fixed bottom-0 left-0 w-full bg-[hsl(var(--shadow-surface)/0.58)]"
            style={{ top: rect.top + rect.height + 8 }}
            onClick={() => onFinish(false)}
          />
          <button
            type="button"
            aria-label="Tutup panduan"
            className="pointer-events-auto fixed left-0 bg-[hsl(var(--shadow-surface)/0.58)]"
            style={{
              top: rect.top - 8,
              width: Math.max(0, rect.left - 8),
              height: rect.height + 16,
            }}
            onClick={() => onFinish(false)}
          />
          <button
            type="button"
            aria-label="Tutup panduan"
            className="pointer-events-auto fixed right-0 bg-[hsl(var(--shadow-surface)/0.58)]"
            style={{
              top: rect.top - 8,
              left: rect.left + rect.width + 8,
              height: rect.height + 16,
            }}
            onClick={() => onFinish(false)}
          />
          <div
            aria-hidden="true"
            className="tour-spotlight pointer-events-none fixed rounded-lg"
            style={{
              top: rect.top - 5,
              left: rect.left - 5,
              width: rect.width + 10,
              height: rect.height + 10,
            }}
          />
        </>
      ) : (
        <button
          type="button"
          aria-label="Tutup panduan"
          className="pointer-events-auto fixed inset-0 bg-[hsl(var(--shadow-surface)/0.58)]"
          onClick={() => onFinish(false)}
        />
      )}
      <section
        ref={tooltipRef}
        tabIndex={-1}
        role="dialog"
        aria-labelledby="tour-title"
        aria-describedby="tour-description"
        className="tour-card pointer-events-auto fixed bottom-5 left-1/2 z-[82] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xl md:bottom-auto md:top-1/2 md:-translate-y-1/2"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Table2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Langkah {index + 1} dari {TOUR_STEPS.length}
            </p>
            <h2 id="tour-title" className="mt-0.5 font-semibold">
              {step.title}
            </h2>
            <p id="tour-description" className="mt-1 text-sm text-muted-foreground">
              {step.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onFinish(false)}
            className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
          >
            Lewati
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-muted-foreground">
            {index + 1}/{TOUR_STEPS.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((value) => Math.max(0, value - 1))}
              className="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-40"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() =>
                index === TOUR_STEPS.length - 1 ? onFinish(true) : setIndex((value) => value + 1)
              }
              className="rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
            >
              {index === TOUR_STEPS.length - 1 ? 'Selesai' : 'Lanjut'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function HelpCenter({ locale = 'id', pathname = '/', launcherRef, onTourChange }) {
  const [open, setOpen] = useState(false);
  const [tour, setTour] = useState(false);
  const [tourCompleted, setTourCompleted] = usePersistedPreference(
    TOUR_KEY,
    false,
    (value) => typeof value === 'boolean'
  );
  const id = locale === 'id';
  const help = id
    ? {
        title: 'Bantuan halaman',
        intro: pathname.startsWith('/attendance')
          ? 'Bandingkan jadwal, scan, dan status sebelum menindaklanjuti.'
          : pathname.startsWith('/schedule')
            ? 'Rencanakan shift unit. Jadwal berlaku setelah disetujui dan diterbitkan.'
            : pathname === '/report' || pathname === '/analytics' || pathname === '/performance'
              ? 'Pilih cakupan dan periode. Periksa status pemuatan sebelum mengekspor.'
              : 'Gunakan navigasi dan filter untuk menemukan pekerjaan yang diperlukan.',
        primary:
          'Fokus pada cakupan, status data, lalu tindakan utama. Contoh di bawah hanya ilustrasi.',
      }
    : {
        title: 'Page help',
        intro: pathname.startsWith('/attendance')
          ? 'Compare schedules, punches, and status before taking action.'
          : pathname.startsWith('/schedule')
            ? 'Plan unit shifts. Schedules take effect after approval and publication.'
            : pathname === '/report' || pathname === '/analytics' || pathname === '/performance'
              ? 'Choose scope and period. Check data status before exporting.'
              : 'Use navigation and filters to find the task you need.',
        primary:
          'Check scope and data status before taking the primary action. The example below is illustrative only.',
      };

  const finishTour = useCallback(
    (completed) => {
      setTour(false);
      onTourChange?.(false);
      if (completed) setTourCompleted(true);
      requestAnimationFrame(() => launcherRef?.current?.focus());
    },
    [launcherRef, onTourChange, setTourCompleted]
  );

  useEffect(() => {
    if (!open && !tour) return undefined;
    const keydown = (event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        setOpen(false);
        requestAnimationFrame(() => launcherRef?.current?.focus());
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [open, tour, launcherRef]);

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={id ? 'Bantuan halaman' : 'Page help'}
        title={id ? 'Bantuan halaman' : 'Page help'}
        className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CircleHelp className="h-4 w-4 shrink-0 text-primary" />
        <span>{id ? 'Bantuan' : 'Help'}</span>
      </button>
      {open && (
        <ModalShell
          title={help.title}
          subtitle={help.intro}
          closeLabel={id ? 'Tutup bantuan' : 'Close help'}
          maxWidth="max-w-lg"
          returnFocusRef={launcherRef}
          onClose={() => setOpen(false)}
        >
          <p className="-mt-2 mb-4 text-sm text-muted-foreground">{help.primary}</p>
          <ExampleFilter />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {tourCompleted
                ? id
                  ? 'Panduan sudah pernah dibuka.'
                  : 'You have viewed this guide before.'
                : id
                  ? 'Ingin melihat langkah di halaman ini?'
                  : 'Want a short page walkthrough?'}
            </p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onTourChange?.(true);
                setTour(true);
              }}
              className="rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
            >
              {id ? 'Mulai panduan' : 'Start guide'}
            </button>
          </div>
        </ModalShell>
      )}
      {tour && <GuidedTour onFinish={finishTour} />}
    </>
  );
}
