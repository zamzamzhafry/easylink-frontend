# Handoff: F1/F2 audit, DB test sandbox, UI overhaul plan

## Baca dulu

1. `AGENTS.md`
2. `docs/agent-context/current-project-context.md`
3. `docs/master-finisher-2026-12-06.md`
4. `docs/agent-context/f2-readiness-audit-2026-12-06.md`
5. `docs/research/sql-discovery-2026-12-06.md`
6. `docs/testing-sqlite-sandbox.md`
7. `docs/ui-smoke-2026-12-06.md`
8. Plan overhaul (di luar repo):
   `C:\Users\TECH NEWB\.opencode\plan\easylink-ui-overhaul.md`

## Keadaan worktree saat handoff

- Repo: `C:\Users\TECH NEWB\.enowx-app\worktrees\easylink-frontend-0b24a977\improvement-2`
- Branch aktif: `improvement/2`, HEAD `76d6acb`, working tree bersih.
- Branch overhaul `improvement/easylink-ui-overhaul` sudah dibuat menunjuk ke
  commit handoff ini; belum ada perubahan kode. Sesi berikutnya mulai dengan
  `git switch improvement/easylink-ui-overhaul`.
- Parent repo: `E:/Project/easylink-frontend` (branch `sync/ai-knowledge-2026-06-07`).
- Worktree lain: `merge/easylink-hrd-v2` di `easylink-hrd-merge-20261205`.
- Production preview lokal: `127.0.0.1:3000` (build `next start`).
- 7 stash graph rebuild sengaja dipertahankan (`git stash list`); jangan drop.

## Commit sesi ini

| Commit | Isi |
| --- | --- |
| `fb02988` | stabilkan shell mobile/tablet dan refresh attendance |
| `faa2405` | retained Quick Summaries + fetch paginated Users/Scan Log |
| `ed3fc13` | audit read-only kesiapan F2 (approval/schema) |
| `c3c473b` | fixture schema historis tanpa data pribadi |
| `b1fb3d5` | SQLite in-memory sandbox dua unit + HR |
| `e00738f` | login dummy via UI + Chrome DevTools, fix logout cache |
| `76d6acb` | smoke 14 halaman, tab, unduhan Excel/PDF, fix 3 bug |

## Hasil verifikasi

- `npm test`: 101 pass (90 unit + schema fixture + 8 SQLite integration).
- Browser: 68 checks pass (all-page smoke, sandbox login/CDP, theme/visibility).
- `npm run typecheck` dan `npm run build`: pass.
- Lint: 0 error, 1 warning lama dependency spread pada hook pagination.
- Bug nyata yang ditemukan dan diperbaiki: `useRef` hilang di Schedule (crash),
  overflow selector Scan Log mobile, `applyPlugin(jsPDF)` untuk AutoTable,
  cache sesi lama setelah logout yang memantulkan login ke `/`.

## Batas yang TIDAK boleh diklaim

- Auth MySQL/SDK nyata, dashboard authenticated server-side, dan mesin belum diuji.
- SQLite sandbox adalah backend test-only; bukan bukti paritas MySQL.
- `legacy-schema.sql` snapshot April, bukan schema production terkini.
- Approval jadwal di endpoint lama masih placeholder status-only; belum menerapkan
  jadwal. Pengajuan revisi masih butuh akun terkait pegawai.
- Aturan bisnis belum disahkan: jendela scan, finalisasi tidak hadir, revisi
  retroaktif, publikasi otomatis vs manual, KPI/cutoff laporan.
- Smoke UI memakai fixture kosong; layout terisi, sebagian besar aksi modal, dan
  isi ekspor belum dibuktikan.
- Tidak ada migrasi, seed, deploy, operasi mesin, atau sinkronisasi VM.

## Keputusan desain yang sudah disetujui pemilik

- Arah: elegan dan tenang; teal tetap aksen; light dan dark sama-sama tema penuh.
- Kunjungan pertama mengikuti preferensi sistem/browser. Selector:
  **Ikuti sistem · Terang · Gelap**; pilihan manual diingat.
- Demo mode **ditolak**.
- Bantuan ringkas Bahasa Indonesia tersedia konsisten di setiap halaman.
- Tutorial spotlight opsional (dim area lain) dengan tooltip per langkah,
  Kembali/Lanjut/Lewati/Selesai, keyboard, Escape, reduced-motion.
- Modal bantuan boleh merender komponen contoh interaktif yang tidak menulis data.
- Motion: chart/bar masuk/berubah singkat; bukan animasi dekoratif atau massal.
- Skeleton mengikuti struktur; refresh mempertahankan data terakhir dan menandai
  stale bila gagal. Empty/loading/stale/error/forbidden harus berbeda.

## Langkah pertama sesi berikutnya

1. `git switch improvement/easylink-ui-overhaul` (sudah dibuat dari commit
   handoff; jangan merge/push otomatis).
2. Phase 0 plan: inventaris shell/tema/komponen/state, screenshot 390/768/1024/1440
   light+dark, catat font loading, token, dan warning runtime.
3. Phase 1: token semantik light/dark, mode awal `system`, selector tiga opsi
   dengan persistensi, type scale + tabular numerals, hindari font remote.
4. Lanjut Phase 2 (shell, Help modal, tour primitive, skeleton/error/stale).
5. Setiap slice: unit test + smoke + screenshot review; commit terpisah.

## Perintah uji

```text
npm test
npm run test:db
npm run test:ui:smoke
npm run test:db:browser
npm run typecheck
npm run build
```

## Gotcha teknis

- `*.sql` di-ignore; fixture di-unignore eksplisit. Jangan blanket unignore dump.
- Helper yang dipakai bersama node test dan Playwright harus `.cjs` (bukan `.js`),
  karena package belum `"type": "module"`.
- Jangan jalankan `typecheck`/`build` paralel dengan dev/preview yang memakai
  `.next`; hasil bisa bentrok. Stop server, build, lalu start ulang.
- Playwright sandbox memakai password acak in-memory; jangan cetak, simpan, atau
  masukkan ke screenshot/trace. Cookie sandbox terpisah (`easylink_sandbox`).
- Sandbox proxy hanya meneruskan GET UI lokal; API tetap di SQLite dan tidak
  pernah ke MySQL/production.
- Setelah ubah file kode, jalankan `npx graphify hook-rebuild`; hasil graph
  di-stash, bukan dicampur ke commit fitur.
- Panduan enowX: jalankan `"$ENOWX_BIN" guide` di awal sesi.

## Catatan untuk pemilik

- Perlu diputuskan sebelum implementasi F2: definisi KPI manajemen, kontrak
  sinkronisasi VM/prototype, dan aturan rekonsiliasi shift.
- Perlu kredensial/DB target private bila ingin membuktikan schema dan auth nyata.
- Overhaul UI tidak mengubah auth/schema/aturan absensi; itu pekerjaan terpisah.
