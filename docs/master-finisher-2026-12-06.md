# EasyLink Master Finisher

## Status dan tujuan

- Tanggal: 2026-12-06.
- Status: keputusan produk di bawah disetujui pemilik; implementasi bertahap
  belum dimulai. Aturan perhitungan dan kontrak sinkronisasi masih perlu disahkan.
- Sumber: arahan pemilik, kode saat ini, ADR aktif, dan dogfood lokal.
- Tujuan: aplikasi operasional absensi yang mudah dipakai per unit, akurat
  mencocokkan scan dengan shift, dan tetap dapat dipercaya ketika fetch gagal.
- Bukan rewrite sekaligus. Pertahankan SDK fallback, batas LAN/VPN, audit,
  data historis, dan jalur rollback.

## Interpretasi produk

Alur utama:

1. Mesin menghasilkan scan mentah dengan identitas perangkat dan PIN.
2. Ingestion menyimpan scan secara duplicate-safe dengan jejak batch.
3. Mapping perangkat menghubungkan scan ke pegawai, bukan ke akun login.
4. Jadwal menentukan shift pegawai pada tanggal kerja.
5. Rekonsiliasi membandingkan scan dengan jendela shift dan aturan kerja.
6. Ketua unit mengajukan klarifikasi pengecualian; HRD/admin memverifikasi.
7. Operator mengekspor hasil dengan konteks filter dan status data.

**Keputusan dari pemilik:** akses akun terpisah dari data absensi dan dibuat
per unit. Akun operator tidak wajib menjadi pegawai yang memiliki scan.

**Keputusan disahkan:** unit adalah group beserta anggotanya (`tb_group` dan
membership yang ada). Ketua unit bertanggung jawab atas jadwal unit tersebut.
Tidak perlu membuat domain unit baru yang menduplikasi group.

**Keputusan disahkan:** jadwal bulanan awal dan setiap revisinya wajib mendapat
approval HRD/admin sebelum diterbitkan/berlaku. Klarifikasi absensi merupakan
alur berbeda, dengan keputusan akhir HRD/admin.

## Batas domain yang harus jelas

| Domain | Identitas dan tanggung jawab |
| --- | --- |
| Akun aplikasi | Login, password, status aktif, akses dan audit tindakan |
| Unit | Batas akses organisasi, bukan identitas mesin |
| Pegawai | Data orang yang dijadwalkan dan dinilai absensinya |
| Identitas perangkat | Mapping `(device_sn, pin)` ke pegawai |
| Scan mentah | Timestamp dan sumber; tidak ditimpa oleh koreksi operator |
| Jadwal | Pegawai, tanggal kerja, shift dan versi/perubahan |
| Hasil perhitungan | Baseline scan-vs-shift dan alasan anomali |
| Hasil review | Koreksi manusia, alasan, aktor, waktu dan persetujuan |

Jangan menggunakan `tb_user.privilege` sebagai kewenangan akun aplikasi baru.
Jangan menggunakan `auth.pin = login_id` untuk join data absensi operator.
Hubungan akun-ke-pegawai opsional dan eksplisit; tidak ditentukan dari kesamaan
Login ID, NIP, atau PIN. Pemilik memilih akun operasional per unit untuk kemudahan
akses; akun pegawai mandiri tidak termasuk scope tahap ini. Akun HRD/admin dan
akses laporan manajemen tetap terpisah dari akun unit.

Audit harus merekam account ID, unit, perubahan, waktu dan approval. Jika akun
unit dipakai bersama, audit hanya membuktikan akun unit, bukan individu pemakai.
Nama pengaju/PIC dapat dicatat sebagai keterangan, tetapi bukan identitas yang
terverifikasi. Akun approver terpisah wajib dipertahankan; jangan memberi akun
unit kemampuan menyetujui pengajuannya sendiri.

## Bukti dan celah saat ini

### Temuan runtime terkonfirmasi

1. **P0 UI mobile:** pada viewport 390 px, konten utama hanya 150 px dan
   document melebar ke 530 px. Sidebar tetap memakan ruang kiri.
   Anchor: `components/app-shell.jsx:261`, `components/sidebar.jsx:164`.
2. **P1 desktop:** Admin Ops terbuka pada sesi admin baru dan menampilkan
   backdrop yang meredupkan/menutup pekerjaan utama.
   Anchor: `components/app-shell.jsx:51`,
   `components/right-ops-sidebar.jsx:265`.
3. **P1 auth transient:** mock `/api/auth/me` 429 dan 503 tidak mengalihkan URL,
   tetapi layar menampilkan `Redirecting to login...` tanpa retry. Dikonfirmasi
   lagi setelah reload dan pada production build.
   Anchor: `components/app-shell.jsx:236`, `hooks/use-auth-session.js:99`.
4. **P1 fetch absensi:** mock 503 pada attendance menghasilkan tampilan
   `No records in range`; tidak ada banner error persisten pada area data.
   Anchor: `app/attendance/page.jsx:321`.
5. **P2 kosong:** pagination menampilkan `Showing 1-0 of 0`.
6. **P2 test:** guard mesin bekerja, tetapi `tests/machine.spec.ts:30` timeout
   karena hanya menunggu `**/login`, sedangkan redirect sah membawa `?next=`.

### Risiko dari inspeksi kode, belum dibuktikan dengan DB target

- Attendance berawal dari scan, sehingga hari terjadwal tanpa scan tidak muncul
  dari query ini: `app/api/attendance/route.js:307`.
- Scan dikelompokkan per tanggal kalender dengan MIN/MAX waktu, bukan instance
  shift lintas tengah malam: `app/api/attendance/route.js:309`.
- Attendance masih melewati early-leave pada `next_day` dan punya threshold
  lokal: `app/api/attendance/route.js:364`. ADR-0003 melindungi hasil review;
  itu bukan alasan menyembunyikan baseline yang tidak konsisten.
- Join mirror mesin menggunakan PIN saja, berisiko menggandakan/mencampur data
  ketika PIN sama ada pada beberapa perangkat: attendance baris 328 dan
  `app/api/schedule/route.js:107`.
- Attendance membaca semua baris dalam rentang dan menyusun chart/drilldown dari
  payload penuh: `app/api/attendance/route.js:355` dan baris 100.
- Schedule menjalankan tiga read berturut-turut serta memakai `DATE(scan_date)`
  dalam filter: `app/api/schedule/route.js:152` dan baris 177.
- Hook paginated menghapus data saat error, dan hasil respons lama masih bisa
  diterapkan jika fetch mengabaikan abort:
  `hooks/use-paginated-resource.js:90` dan baris 114.
- Matriks izin lama berbeda dari adapter aktif: note/review sekarang admin-only
  di `lib/authz/authorization-adapter.ts:50`. Dokumen lama bukan kontrak final.

## Desain pengalaman pengguna

### Struktur kerja

Navigasi utama operator:

- Ringkasan unit: kualitas/sumber data dan tugas yang perlu perhatian.
- Absensi: tanggal, pegawai, jadwal, aktual, status dan alasan.
- Jadwal shift: tampilan minggu/bulan dengan assignment massal yang terkontrol.
- Perlu review: pengecualian yang dapat ditindak sesuai capability.
- Rekap dan ekspor: hasil sesuai unit/periode dengan metadata yang jelas.

Menu admin terpisah: pegawai, unit, akun dan akses, mesin, ingestion, konfigurasi.
Nama `Users` harus dibedakan menjadi `Akun aplikasi` atau `Pengguna mesin`.
Raw JSON dan migration flags hanya muncul lewat panel diagnosis yang diminta.

### Layout robust

- Mobile: header ringkas, pemilih unit, drawer navigasi tertutup default; tidak
  ada margin sidebar desktop. Absensi menjadi kartu label/nilai.
- Tablet: navigasi rail atau drawer; filter bertumpuk tanpa overflow dokumen.
- Desktop: sidebar stabil; panel detail dibuka pengguna, bukan modal otomatis.
- Admin Ops tertutup default. Tampilkan badge masalah/sinkronisasi; buka detail
  saat diminta. Jika modal, fokus harus terkurung dan kembali ke tombol pemicu.
- Filter utama di satu toolbar: unit, periode, pegawai, status, refresh.
- Unit tunggal otomatis terpilih; pilihan unit hanya berisi scope yang sah.
- Default bahasa mengikuti operator; istilah bisnis konsisten, bukan jargon API.
- Gunakan token dan komponen bersama yang sudah ada, bukan instalasi design
  library baru. Permukaan solid, kontras tenang, aksen teal terbatas; kurangi
  blur, panel bersarang dan chart kosong yang menghabiskan ruang.

### Data dan status yang terlihat

- Pisahkan `data diterima dari mesin`, `data berhasil dihitung`, dan `tampilan
  diperbarui`. Timestamp render bukan bukti mesin baru saja disinkronkan.
- Initial loading: skeleton sesuai layout, bukan halaman kosong berkepanjangan.
- Refresh: data lama tetap terlihat dengan indikator memperbarui.
- Error awal: banner persisten dengan retry; jangan tampilkan hasil nol sukses.
- Error refresh: label data lama/stale, waktu hasil terakhir, retry.
- Kosong: jelaskan tidak ada jadwal, belum ada scan, filter tak cocok, atau tidak
  punya scope; keempatnya bukan keadaan yang sama.
- 401: login ulang. 403: akses ditolak. 429: retry sesuai jeda yang dibatasi.
  Network/5xx: pulihkan data, bukan logout.
- `normal`, `terlambat`, `pulang_awal`, `tidak_hadir`, `double_punch` tetap
  vocabulary baseline. `scan belum lengkap`, `belum ada jadwal` dan `mapping
  belum ada` merupakan alasan/kualitas data sampai aturan bisnis disahkan.
- Tampilkan jadwal, scan aktual, baseline, hasil review dan alasan di detail
  pegawai-hari. Koreksi tidak menghilangkan provenance scan asli.

## Akses akun per unit

Target: identitas akun aplikasi dan daftar scope unit, dengan capability per
tindakan. Tetap selaras dengan role canonical ADR-0001, bukan membuat role baru
untuk setiap menu.

| Aktor | Scope | Tindakan target |
| --- | --- | --- |
| Admin | Global yang diberikan eksplisit | Akun, unit, mesin dan konfigurasi |
| Akun unit / ketua | Satu unit | Draft, pengajuan, klarifikasi, baca, ekspor |
| HRD/admin | Scope yang diberikan | Approval jadwal/revisi dan klarifikasi |
| Manajemen | Scope laporan | Dashboard dan laporan read-only |

Approval dan laporan adalah capability target, bukan klaim fitur telah tersedia.
HRD tidak otomatis mendapat semua kontrol mesin atau pengelolaan akun hanya
karena memiliki kemampuan approval. Akun unit tidak mendapat izin koreksi final.
Manajemen tidak otomatis mendapat data individual di luar scope laporan.

Semua filter, lookup, detail, ekspor, job dan write harus memeriksa scope di
server. UI menyembunyikan menu bukan pengamanan. Cache tidak boleh dibagikan
lintas akun/unit tanpa scope dan versi policy dalam key. Perubahan akses harus
membatalkan hasil cached dan menyegarkan sesi. Jangan otomatis mematikan lane
legacy atau menghapus tabel sebelum audit dan migrasi disetujui.

## Dua alur approval yang disahkan

### Jadwal bulanan awal dan revisi

1. Ketua menyusun draft unit untuk satu bulan: assignment, shift, catatan dan
   validasi konflik/kelengkapan sebelum pengajuan.
2. Pengajuan mengunci snapshot versi yang akan dinilai HRD/admin.
3. HRD/admin melihat perubahan, memberi alasan penolakan atau menyetujui.
4. Hanya snapshot approved yang diterbitkan dan dipakai sebagai jadwal efektif.
   Draft/pending/rejected tidak boleh mengubah rekonsiliasi atau laporan resmi.
5. Revisi dibuat sebagai versi baru dengan diff terhadap versi terbit. Jadwal
   approved lama tetap berlaku sampai revisi approved dan diterbitkan.
6. Cegah stale approval: bila draft berubah atau baseline versi berbeda, approval
   lama tidak boleh diterapkan diam-diam. Perlu revalidasi/pengajuan baru.
7. Simpan pengaju, unit, bulan, versi, diff, approver, alasan, waktu dan tanggal
   efektif. Revisi retroaktif memerlukan penilaian dampak pada hasil/report.

Status bisnis target: `draft -> submitted -> approved -> published`, atau
`submitted -> rejected -> draft baru`. Approval wajib mendahului publikasi;
apakah publikasi otomatis setelah approval atau langkah terpisah masih terbuka.
Status ini desain target, bukan kontrak schema saat ini.

### Klarifikasi absensi

1. Ketua unit mengajukan pegawai-hari bermasalah dengan alasan dan bukti:
   lupa scan, gangguan mesin, dinas/izin, atau salah pencocokan shift.
2. HRD/admin menilai jadwal terbit, scan asli, baseline dan keterangan.
3. Approval menghasilkan hasil verifikasi terpisah; rejection mempertahankan
   hasil sebelumnya. Riwayat keputusan tidak dihapus.
4. Jangan mengubah scan mentah, membuat scan palsu, atau menyetujui koreksi
   otomatis hanya karena ada keterangan. Revisi jadwal bukan pengganti alur ini.

## Lingkungan prototype dan sinkronisasi

**Informasi dari pemilik, belum diverifikasi:** tersedia mesin production/VM
dan prototype interaktif untuk feedback dengan sampel group dan HRD; lingkungan
tersebut belum online/terhubung dan nantinya akan disinkronkan.

- Catat URL/host, versi aplikasi, schema, sumber data dan pemilik setiap
  lingkungan sebelum menyentuh VM. Jangan menganggap prototype = production.
- Prototype memakai sampel yang jelas berlabel, akun unit dan approver terpisah.
  Feedback dan approval contoh tidak dianggap approval production.
- Bedakan sinkronisasi kode/config, referensi group/pegawai, ingestion scan,
  jadwal approved dan hasil klarifikasi; jangan menyamakan semuanya dengan
  copy DB.
- Tentukan source of truth dan arah per domain sebelum menulis sync. Hindari
  dua penulis aktif pada jadwal/approval tanpa conflict policy.
- Gunakan ID stabil, batch idempotent, checkpoint/ack, validasi versi dan audit.
  Perubahan lama tidak boleh menimpa approval baru. Konflik harus terlihat.
- Jangan menyalin password/session atau sampel akun ke production tanpa proses
  provisioning yang disetujui. Jangan menyamakan data contoh dengan pegawai nyata.
- Sinkronisasi ke target, seed akun dan deploy tetap perlu persetujuan operasi
  yang spesifik; izin commit lokal bukan izin mengubah VM/database.

## Laporan HRD dan manajemen

Kebutuhan disahkan: Excel, PDF, dashboard laporan dan statistik untuk HRD serta
manajemen atasnya. Semua menggunakan definisi hasil dan filter yang sama.

- HRD: rekap pegawai/unit/periode, jadwal vs aktual, keterlambatan, pulang awal,
  ketidakhadiran, scan tidak lengkap, klarifikasi pending/approved dan riwayat
  revisi. Pisahkan jam terjadwal, aktual dan jam koreksi yang disetujui.
- Manajemen: ringkasan lintas unit sesuai izin, tren bulanan, penyelesaian review,
  kualitas/kelengkapan data dan perbandingan unit dengan denominator jelas.
- Excel: detail yang bisa dianalisis, sheet ringkasan dan metadata; batas
  filter/scope berlaku juga pada seluruh baris ekspor, bukan halaman saat ini.
- PDF: rekap siap cetak dengan unit, periode, versi jadwal, timestamp/snapshot,
  status verifikasi, legenda dan penomoran halaman.
- Dashboard: drilldown dari statistik ke detail yang diizinkan, bukan tiga
  perhitungan independen untuk dashboard/Excel/PDF.
- Persentase tidak hadir harus menyebut denominator hari kerja terjadwal yang
  telah final. Belum ada jadwal, data mesin stale atau review pending tidak
  diam-diam dihitung sebagai tidak hadir final.
- Jika data belum final, tampilkan label provisional. Export/dashboard resmi
  harus menjelaskan cutoff dan snapshot; late ingestion memerlukan versi hasil.

Definisi KPI, cakupan manajemen, aturan cutoff, dan contoh format laporan perlu
ditinjau pemilik melalui prototype sebelum dianggap kontrak final.

## Rekonsiliasi absensi yang benar

1. Bangun kandidat pegawai-hari dari jadwal/kalender kerja, bukan scan saja.
2. Tentukan instance shift dengan tanggal kerja, awal/akhir datetime dan zona
   waktu bisnis; shift malam melewati hari berikutnya.
3. Ambil scan berdasarkan jendela shift yang disahkan. Jangan memasangkan hanya
   MIN/MAX jam kalender; scan tidak boleh dipakai dua shift tanpa aturan eksplisit.
4. Selesaikan mapping perangkat-ke-pegawai sebelum agregasi.
5. Bedakan belum lengkap, tidak hadir final, libur/cuti, jadwal belum tersedia,
   scan terlambat masuk ingestion, dan mapping tidak diketahui.
6. Jalankan baseline melalui seam yang ada; reviewed result tetap terpisah
   sesuai ADR-0003. Simpan alasan dan versi aturan bila memakai projection.
7. Recompute rentang terdampak ketika scan, jadwal atau review berubah. Lindungi
   koreksi manusia dari penimpaan ingestion/recompute.

Keputusan bisnis wajib sebelum implementasi: jendela scan sebelum/sesudah shift,
waktu finalisasi ketidakhadiran, toleransi, jeda/istirahat, split shift/lembur,
prioritas koreksi, dan pemilik persetujuan. Default toleransi saat ini 15 menit;
jangan ubah diam-diam.

## Fetch dan optimasi data

### Client

- Satu snapshot auth in-flight untuk seluruh shell/page. Tidak refetch karena
  setiap pergantian route. Force refresh hanya pada transisi akun/akses.
- Key data: akun/scope + unit + rentang + pegawai + status + sort + page + versi.
- Cancel request lama dan abaikan hasil bila request generation/filter berubah.
- Pisahkan initial loading dari refreshing; simpan sukses terakhir per key.
  Jangan menampilkan data unit sebelumnya di bawah filter unit baru.
- Debounce pencarian; dropdown lookup dibatasi/paged, bukan seluruh pegawai.
- Manual refresh dan invalidasi setelah mutasi/ingestion. Event yang tersedia
  boleh digunakan; polling hanya selama job aktif dengan batas dan fallback.
- Jangan fetch chart, tab tersembunyi atau raw diagnosis setiap mount.

### Server dan query

- Baseline dahulu: request count, waktu auth/query/serialisasi, payload bytes,
  P50/P95, timeout dan row count pada dataset yang sama.
- Attendance read terkomposisi untuk tabel + summary ringan + metadata filter.
  Chart/detail berat lazy. Hindari satu response raksasa yang menggandakan rows
  sebagai drilldown; summary global filter tidak dihitung dari page saja.
- Pagination/filter/sort server-side dengan batas rentang dan ukuran halaman.
- Lookup unit/pegawai/shift/holiday reusable dan scoped; hindari per-row query.
- Evaluasi predicate timestamp setengah-terbuka untuk rentang tanggal bisnis;
  ukur dengan EXPLAIN sebelum perubahan index. Tidak menjalankan migrasi otomatis.
- Review PIN-only joins dan cardinality membership sebelum paralelisasi query.
- Paralelisasi hanya read independen setelah pool budget dan snapshot consistency
  dinilai. Jangan mengganti sequential menjadi fan-out buta.
- Jika baseline membuktikan agregasi masih mahal, tambah daily projection secara
  bertahap; shadow compare baseline dan reviewed result secara terpisah.
- Ekspor besar melalui job/chunked read, bukan payload seluruh dataset di browser.
  Job terikat scope, snapshot/filter dan waktu kadaluarsa.

Target awal yang perlu diukur: P95 hot read di bawah 500 ms pada LAN dan dataset
referensi yang disepakati. Ini target, bukan hasil benchmark sesi ini.

## Urutan master finisher

### F0 — Kontrak dan baseline

- [x] Sahkan unit=group, akun unit terpisah, approval jadwal dan dua alur terpisah.
- [ ] Sahkan cakupan laporan manajemen dan definisi KPI.
- [ ] Inventarisasi prototype/VM dan sahkan kontrak sinkronisasi per domain.
- [ ] Sahkan aturan rekonsiliasi shift dan data yang belum final.
- [ ] Audit mapping perangkat, cardinality group, lane login dan schema target.
- [x] Siapkan SQLite in-memory dengan sample dua unit/HR dan regression kontrak
  scope, proposal approval/publication, rollback dan klarifikasi terpisah.
- [ ] Catat baseline latency/query/payload di lingkungan private yang nyata.

Lulus: satu kontrak bisnis dan akses; tidak ada identitas implisit dari PIN.

### F1 — Pulihkan usability yang terkonfirmasi

- [x] Perbaiki shell mobile/tablet dan responsive attendance shared rendering.
- [x] Tutup Admin Ops default; diagnosis opt-in dan akses keyboard benar.
- [x] Error auth dan Daily Attendance persisten dengan retry dan retained data.
- [ ] Terapkan retained data/stale/error ke Quick Summaries dan halaman lain.
- [x] UI overhaul direncanakan terpisah di plan; Phase 1 commit `9c01a13`,
  belum menandakan overhaul selesai.
  `C:\Users\TECH NEWB\.opencode\plan\easylink-ui-overhaul.md` dan branch
  `improvement/easylink-ui-overhaul`; jangan tandai overhaul selesai per subphase.
- [x] Phase 1 theme system: system/light/dark selector, preference migration,
  early theme bootstrap, light/dark semantic token foundation dan local-safe fonts.
- [x] Quick Summaries Attendance/Schedule: retained hasil, filter/request guard,
  kartu mobile, timestamp dan banner retry.
- [x] Users/Scan Log: retained fetch paginated berdasarkan resource key dan
  abaikan respons aborted/obsolete; Scan Log retry diverifikasi.
- [x] Ringkas chart kosong; verifikasi pesan sesi Bahasa Indonesia.
- [x] Smoke 14 halaman desktop/mobile dan API outage; tab Schedule/Profile,
  unduhan Analytics Excel/PDF dan login SQLite/DevTools. Lihat
  `docs/ui-smoke-2026-12-06.md` untuk batas fixture vs E2E backend.
- [x] Perbaiki empty pagination dan test redirect yang membawa query.
- [ ] Uji viewport 390, 768, 1024 dan 1440, dark/light dan bahasa operator.

Lulus: tidak ada horizontal overflow dokumen; konten tidak tertutup; fetch gagal
tidak menyamar menjadi sukses nol data atau redirect palsu.

### F2 — Akun/unit yang terisolasi

- [ ] Implementasikan mapping scope yang disahkan lewat migrasi additive bila perlu.
- [ ] Bedakan UI akun aplikasi dari mirror pengguna mesin.
- [ ] Guard lookup/detail/ekspor/write/job di server dengan capability dan unit.
- [ ] Audit perubahan akses dan invalidasi sesi/cache.
- [ ] Jalankan pengujian negatif dua unit, approver dan akun tanpa scope.
- [ ] Jadwal awal/revisi hanya efektif setelah approval dan publikasi.
- [ ] Klarifikasi absensi terpisah dengan keputusan HRD/admin dan audit.

Lulus: tidak ada data atau write lintas unit melalui URL, filter atau cache.

### F3 — Kebenaran shift end-to-end

- [ ] Tambahkan pegawai-hari terjadwal tanpa scan dan aturan finalisasi.
- [ ] Mapping SN/PIN yang tidak ambigu; instance shift lintas tanggal.
- [ ] Tampilkan baseline vs reviewed dengan provenance dan alasan.
- [ ] Fixture hari normal, terlambat, pulang awal, malam, scan tunggal, duplikat,
  tanpa jadwal, libur/cuti, pindah unit dan koreksi manusia.
- [ ] Bandingkan attendance, review, performance dan ekspor pada fixture sama.

Lulus: perbedaan hanya karena review eksplisit; tidak ada scan shift salah atau
koreksi hilang. Tidak mengganti reviewed source dengan pure classifier.

### F4 — Optimasi berdasarkan bukti

- [ ] Pagination/filter server, lookup scoped, stale-response guard dan dedup.
- [ ] Pisahkan payload tabel/summary dari detail berat dan tab tersembunyi.
- [ ] Ukur ulang EXPLAIN, query count, payload, P95 dan pool pressure.
- [ ] Projection shadow/cutover hanya jika baseline membuktikan kebutuhan.
- [ ] Ekspor bounded dan snapshot konsisten dengan filter/scope.
- [ ] Dashboard, Excel dan PDF HRD/manajemen memakai definisi/snapshot sama.

Lulus: target performance terukur tanpa perubahan hasil atau kebocoran akses.

### F5 — Release dan owner UAT

- [ ] Semua regression tests, typecheck, lint dan build lulus.
- [ ] Dogfood production lokal dan target private dengan akun unit nyata.
- [ ] Runbook rollback, env contract dan dokumentasi akses mutakhir.
- [ ] Feedback prototype memakai sampel group/unit dan HRD yang berlabel.
- [ ] Sinkronisasi target terverifikasi setelah kontrak dan operasi disetujui.
- [ ] Owner UAT: operator menyusun shift, memeriksa hasil mesin malam, review,
  mengekspor dan membuktikan data unit lain tidak dapat dibuka.

Pemilik mengizinkan checkpoint commit pekerjaan ini dan pekerjaan berikutnya
dalam master finisher sampai final/stable. Commit terarah per slice yang selesai
dan diverifikasi; bukan izin push/deploy, migrasi atau seed target otomatis.
Stash memakai path eksplisit dan pesan jelas; jangan menyembunyikan perubahan
tak terkait atau mengganti commit tervalidasi dengan stash. Owner UAT dicatat
terpisah, bukan diklaim selesai dari mock. Item keputusan yang disahkan boleh
ditandai selesai tanpa mengklaim implementasinya selesai.

## Bukti dogfood sesi ini

UI overhaul branch `improvement/easylink-ui-overhaul`: Phase 1 theme foundations
validated locally (system/light/dark selector, legacy preference migration,
anti-flash bootstrap, semantic tokens, local system font stack). 101 unit tests,
71 production-local browser checks, standalone typecheck and build pass. See
`docs/agent-context/ui-overhaul-phase0-1-baseline.md`. SQLite-login/CDP E2E is
intermittent under combined load and is not included in the 71 browser count.
Phase 2 adds global contextual Help, a safe local interactive example, optional
keyboard/Escape spotlight tour, shared focus-managed modal, and reduced-motion
skeletons. Browser smoke 73 pass; unit 101 pass; build/typecheck pass; lint has
one existing pagination warning. SQLite-login/CDP test remains intermittent.

SQLite sandbox: lihat `docs/testing-sqlite-sandbox.md`. Engine testing lokal
berjalan tanpa server DB; harness test-only belum terhubung ke endpoint aplikasi.
Historical MariaDB fixture tetap terpisah dan belum dibuktikan import engine.

- `npm test`: 90 lulus.
- `npm run typecheck`: lulus.
- `npm run lint`: 0 error, 1 warning dependency spread pada hook paginated.
- `npm run build`: lulus; warning `experimental.esmExternals` masih ada.
- UI browser fixture suite: 5 lulus (nav scope, Escape, theme persistence, XLSX).
- Guard tanpa login: redirect nyata benar; satu test lama gagal matcher URL.
- Tujuh skenario manual browser automation dijalankan pada dev lalu production:
  guard nyata, auth 429/503, attendance kosong/error/mobile dan login mobile.
- Tidak ada uncaught page exception pada tujuh skenario tersebut.
- Graphify summary/review-delta dan RTK bekerja. Metadata graph menunjukkan HEAD
  analisis lama walaupun `stale=false`; jangan mengklaim graph mutakhir.
- Screenshot dan JSON bukti:
  `C:/Users/TECH NEWB/AppData/Local/Temp/opencode/easylink-dogfood-20261206/`.
- Script reproduksi di temp: `easylink-dogfood-20261206.cjs`.

Belum diuji: login akun nyata, DB/SDK target, hasil real shift, mutasi/review,
latency target, isolation lintas unit dan job ingestion sebenarnya. Tidak ada
DB lokal yang listen pada port 3306 atau credential EasyLink di vault sesi ini.
Tidak membuat akun/seed, tidak deploy, tidak mengubah kode aplikasi. Dokumen
keputusan/plan akan di-checkpoint commit sesuai izin pemilik setelah validasi.

## Keputusan pemilik yang masih dibutuhkan

1. Publikasi otomatis setelah approval atau tombol terpisah? Siapa penerbitnya?
2. Jendela pengajuan bulan, cutoff dan aturan revisi retroaktif?
3. Aturan shift malam, scan tunggal, libur/cuti dan finalisasi absent yang sah?
4. Scope HRD/manajemen, definisi KPI dan format laporan contoh?
5. Detail lingkungan prototype/VM, source of truth dan arah sync per domain?

Rekomendasi: lanjut F1 untuk usability dengan checkpoint tervalidasi. Keputusan
produk di atas sudah sah; audit schema dan aturan perhitungan/sinkronisasi yang
masih terbuka tetap menjadi gate sebelum cutover domain terkait.
