# F1 checkpoint: shell dan Daily Attendance

## Scope selesai

- Mobile drawer tertutup default, Escape/focus-return dan keyboard containment.
- Konten mobile tanpa margin sidebar; desktop tetap bisa collapse sidebar.
- Admin Ops tertutup default untuk preference baru, opt-in dan focus containment.
- Auth 429/5xx menampilkan error/retry, bukan pesan redirect palsu.
- Daily Attendance mempertahankan hasil sukses saat refresh gagal pada filter
  sama. Filter baru tidak menampilkan data sukses filter sebelumnya.
- Respons lama diabaikan melalui request generation; timestamp hanya freshness
  tampilan, bukan freshness mesin.
- Attendance memakai shared DataTable dan shared view-mode context: cards mobile,
  table desktop, pilihan global langsung diterapkan. Review tetap admin-only.
- Empty pagination dimulai nol dan halaman efektif dibatasi jumlah halaman.
- Guard test mesin menerima query `?next=` pada URL login yang sah.

## Bukti

- 90 unit tests pass; typecheck dan production build pass.
- Lint: 0 error, satu warning lama dependency spread hook paginated.
- 18 browser checks pass pada production lokal: scope navigation, guard nyata
  tanpa login, Escape, view mode, retained rows/retry, initial error, stale-response
  race, 390/768/1024/1440 px dark/light, auth 429/503 recovery, theme dan XLSX.
- Tujuh dogfood scenarios ulang tanpa uncaught page exception. Mobile document
  390 px dan main 390 px, sebelumnya document 530 px dan main 150 px.
- Bukti screenshot/JSON di temp `easylink-f1-dogfood/`; test artifacts di
  `easylink-f1-tests/`. Semua data authenticated adalah fixture, bukan DB nyata.
- Production preview localhost:3000. Tidak membuat akun, seed, migrasi atau deploy.

## Belum selesai / next slice

### Checkpoint lanjutan

- Quick Summaries di Attendance/Schedule kini menyimpan hasil sukses pada filter
  sama, mengabaikan respons lama, menampilkan stale/retry/timestamp dan kartu mobile.
- Chart absensi kosong tidak lagi dirender sebagai panel besar.
- Users/Scan Log memakai resource key dan request-generation/abort guard pada
  shared pagination. Refresh gagal pada key sama mempertahankan hasil sukses.
- 23 production-local browser checks pass, termasuk Quick Summaries retained
  punches/mobile, Scan Log retained refresh/retry, Users initial retry dan
  pesan error sesi Bahasa Indonesia. 90 unit tests, typecheck/build tetap pass.
- Catatan di bawah adalah status checkpoint awal, superseded untuk fitur di atas.

- Quick Summaries dan halaman lain masih punya reset data saat refresh error.
- Bahasa Indonesia dan navigasi route/mobile dengan fixture lengkap perlu
  pemeriksaan lanjutan. Jangan klaim seluruh F1 selesai.
- Empty chart masih mengambil ruang; hierarki analytics opsional perlu polish.
- Retry auth manual; konsumsi Retry-After/backoff belum ditambahkan.
- Login/SDK/DB/unit isolation nyata belum diuji. F2 tetap memerlukan audit schema.
- Graph hook-rebuild berhasil (1343 nodes sebelum final edits); portable-check
  gagal karena graph.html lama berisi absolute paths. Generated graph changes
  dipreservasi terpisah, tidak dicampur commit fitur dan tidak dihapus.
- Stash `pre-finisher: preserve guide and prior test state` jangan pop/drop.

## Referensi

- [Master Finisher](../master-finisher-2026-12-06.md)
- [Keputusan unit dan approval](../adr/0004-unit-access-and-approval-workflows.md)
- File runtime: `components/app-shell.jsx`, `components/sidebar.jsx`,
  `components/right-ops-sidebar.jsx`, `app/attendance/page.jsx`,
  `components/attendance/attendance-table.jsx`.
- Regression guards: `tests/ui-visibility-theme.spec.ts`, `tests/machine.spec.ts`.
