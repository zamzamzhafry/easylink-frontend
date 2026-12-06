# ADR-0004: Unit Access and Approval Workflows

## Status

Accepted product decision; implementation pending.

## Date

2026-12-06

## Context

Pemilik menetapkan EasyLink sebagai aplikasi pencocokan scan mesin dengan jadwal
shift. Akses akun aplikasi harus terpisah dari data pegawai/mesin dan dibuat per
unit untuk kemudahan operasional. Unit adalah group dan para anggotanya.

## Decision

1. Gunakan group yang ada sebagai unit; jangan menduplikasi model unit.
2. Akun unit terpisah dari identitas pegawai dan `(device_sn, pin)`. Kesamaan
   login ID/NIP/PIN tidak memberikan hubungan atau izin otomatis.
3. Ketua unit menyusun jadwal bulanan awal dan mengajukan revisi. Keduanya wajib
   approval HRD/admin sebelum diterbitkan/berlaku. Draft/pending bukan jadwal efektif.
4. Jadwal approved lama berlaku selama revisi menunggu keputusan. Approval
   mengacu pada snapshot/version tertentu, dengan audit dan pemeriksaan konflik.
5. Klarifikasi absensi terpisah dari revisi jadwal. Ketua mengajukan alasan/bukti;
   HRD/admin memutuskan. Scan mentah dan baseline tetap dipertahankan; hasil
   verifikasi terpisah, selaras dengan ADR-0003.
6. Role canonical ADR-0001 tetap dipakai. Approval, laporan dan scope unit adalah
   capability, bukan alasan memberikan semua akses admin kepada HRD/ketua unit.
7. HRD/manajemen membutuhkan dashboard statistik, Excel dan PDF yang konsisten
   pada definisi KPI, filter, izin dan snapshot hasil.
8. Prototype memakai sampel group/unit dan HRD untuk feedback. Sinkronisasi ke
   lingkungan mesin/VM memerlukan kontrak source of truth per domain, validasi
   konflik dan persetujuan operasi; tidak dilakukan sebagai copy DB buta.

## Consequences

- Akun unit yang dipakai bersama tidak membuktikan identitas individu. Audit
  merekam akun/unit; nama PIC hanya keterangan. Approver menggunakan akun terpisah.
- Tidak ada akun pegawai mandiri baru dalam scope tahap ini.
- UI, lookup, API, ekspor, job dan cache semuanya harus mengikuti scope server.
- Legacy auth lane/tabel tidak dihapus tanpa audit, migrasi dan rollback.
- Format laporan, cutoff, publikasi otomatis vs manual, aturan rekonsiliasi dan
  detail sinkronisasi belum diputuskan. Jangan mengisi kekosongan sebagai fakta.

## References

- [Master Finisher](../master-finisher-2026-12-06.md)
- [ADR-0001](0001-auth-identity-resolution-and-capability-model.md)
- [ADR-0003](0003-attendance-route-db-status-source.md)
