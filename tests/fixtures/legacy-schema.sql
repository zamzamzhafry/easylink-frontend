-- TEST ONLY: empty legacy schema snapshot; not a production migration.

-- Extracted from April 2026 dump + standalone-account DDL in parent repo.

-- No source rows, passwords, devices, database selection or view definers.

-- Import only into an explicitly isolated test schema.

CREATE TABLE `scanlog_events` (
  `id` bigint(20) NOT NULL,
  `source_event_key` varchar(191) NOT NULL,
  `device_sn` varchar(64) NOT NULL,
  `event_time` datetime NOT NULL,
  `pin_raw` varchar(32) NOT NULL,
  `verify_mode` int(11) DEFAULT NULL,
  `io_mode` int(11) DEFAULT NULL,
  `workcode` varchar(32) DEFAULT NULL,
  `payload_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payload_json`)),
  `ingested_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_attendance_note` (
  `id` int(11) NOT NULL,
  `pin` varchar(12) NOT NULL,
  `tanggal` date NOT NULL,
  `status` enum('normal','terlambat','pulang_awal','tidak_hadir','lembur','lainnya') NOT NULL DEFAULT 'normal',
  `catatan` text DEFAULT NULL,
  `manual_hours` decimal(6,2) DEFAULT NULL,
  `is_manual_approved` tinyint(1) NOT NULL DEFAULT 0,
  `updated_by` varchar(100) DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_device` (
  `No` int(11) NOT NULL,
  `server_IP` text NOT NULL,
  `server_port` text NOT NULL,
  `device_sn` text NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `tb_employee_group` (
  `karyawan_id` int(11) NOT NULL,
  `group_id` int(11) NOT NULL,
  `assigned_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_group` (
  `id` int(11) NOT NULL,
  `nama_group` varchar(100) NOT NULL,
  `deskripsi` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_group_schedule` (
  `id` int(11) NOT NULL,
  `group_id` int(11) NOT NULL,
  `tanggal_awal` date NOT NULL,
  `tanggal_akhir` date NOT NULL,
  `shift_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_karyawan` (
  `id` int(11) NOT NULL,
  `nama` text DEFAULT NULL,
  `pin` text DEFAULT NULL,
  `awal_kontrak` text DEFAULT NULL,
  `akhir_kontrak` text DEFAULT NULL,
  `nip` text DEFAULT NULL,
  `foto` text DEFAULT NULL,
  `isDeleted` tinyint(1) NOT NULL DEFAULT 0,
  `deletedAt` datetime DEFAULT NULL,
  `isActiveDuty` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_karyawan_auth` (
  `karyawan_id` int(11) NOT NULL,
  `nip` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `last_login_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_karyawan_roles` (
  `id` int(11) NOT NULL,
  `karyawan_id` int(11) NOT NULL,
  `role_key` enum('admin','hr','group_leader','scheduler','viewer') NOT NULL,
  `group_id` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_scanlog` (
  `sn` varchar(50) NOT NULL,
  `pin` varchar(12) NOT NULL,
  `scan_date` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `verifymode` int(11) NOT NULL,
  `iomode` int(11) NOT NULL,
  `workcode` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `tb_scanlog_hidden` (
  `id` int(11) NOT NULL,
  `pin` varchar(12) NOT NULL,
  `scan_at` datetime NOT NULL,
  `sn` varchar(100) DEFAULT '',
  `iomode` int(11) NOT NULL DEFAULT 0,
  `workcode` int(11) NOT NULL DEFAULT 0,
  `reason` varchar(255) DEFAULT NULL,
  `hidden_by` varchar(12) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `hidden_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_scanlog_review_mutation_audit` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `action` varchar(32) NOT NULL,
  `pin` varchar(32) NOT NULL,
  `scan_at` datetime NOT NULL,
  `sn` varchar(64) NOT NULL,
  `iomode` int(11) NOT NULL,
  `workcode` int(11) NOT NULL,
  `tag_status` enum('late','acceptable','invalid') DEFAULT NULL,
  `note` varchar(255) DEFAULT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `actor_pin` varchar(32) NOT NULL,
  `acted_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_scanlog_review_tag` (
  `pin` varchar(32) NOT NULL,
  `scan_at` datetime NOT NULL,
  `sn` varchar(64) NOT NULL,
  `iomode` int(11) NOT NULL,
  `workcode` int(11) NOT NULL,
  `status` enum('late','acceptable','invalid') NOT NULL,
  `note` varchar(255) DEFAULT NULL,
  `tagged_by` varchar(32) NOT NULL,
  `tagged_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_scanlog_safe_batches` (
  `id` bigint(20) NOT NULL,
  `source_sdk` varchar(40) NOT NULL,
  `sn` varchar(64) NOT NULL,
  `requested_from` date DEFAULT NULL,
  `requested_to` date DEFAULT NULL,
  `status` varchar(20) NOT NULL,
  `pulled_count` int(11) NOT NULL DEFAULT 0,
  `inserted_count` int(11) NOT NULL DEFAULT 0,
  `error_message` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `finished_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_scanlog_safe_events` (
  `id` bigint(20) NOT NULL,
  `source_event_key` varchar(191) NOT NULL,
  `source_sdk` varchar(40) NOT NULL,
  `sn` varchar(64) NOT NULL,
  `pin` varchar(32) NOT NULL,
  `scan_at` datetime NOT NULL,
  `scan_date` date NOT NULL,
  `scan_time` time NOT NULL,
  `verifymode` int(11) DEFAULT NULL,
  `iomode` int(11) DEFAULT NULL,
  `workcode` varchar(32) DEFAULT NULL,
  `raw_payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`raw_payload`)),
  `batch_id` bigint(20) DEFAULT NULL,
  `imported_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_schedule` (
  `id` int(11) NOT NULL,
  `karyawan_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `shift_id` int(11) NOT NULL,
  `catatan` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_schedule_revision_requests` (
  `id` int(11) NOT NULL,
  `requester_karyawan_id` int(11) NOT NULL,
  `group_id` int(11) NOT NULL,
  `revision_type` enum('create','edit','delete') NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `reviewed_by_karyawan_id` int(11) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `review_note` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_shift_type` (
  `id` int(11) NOT NULL,
  `nama_shift` varchar(50) NOT NULL,
  `jam_masuk` time DEFAULT NULL,
  `jam_keluar` time DEFAULT NULL,
  `next_day` tinyint(1) NOT NULL DEFAULT 0,
  `is_paid` tinyint(1) NOT NULL DEFAULT 1,
  `jam_kerja` decimal(4,2) DEFAULT NULL,
  `color_hex` varchar(7) DEFAULT '#6B7280',
  `icon_key` varchar(30) DEFAULT NULL,
  `needs_scan` tinyint(1) NOT NULL DEFAULT 1,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `tb_user` (
  `sn` varchar(50) NOT NULL,
  `pin` varchar(12) NOT NULL,
  `nama` text NOT NULL,
  `pwd` text NOT NULL,
  `rfid` text NOT NULL,
  `privilege` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `tb_user_group_access` (
  `id` int(11) NOT NULL,
  `pin` varchar(12) NOT NULL,
  `group_id` int(11) NOT NULL,
  `can_schedule` tinyint(1) NOT NULL DEFAULT 1,
  `can_dashboard` tinyint(1) NOT NULL DEFAULT 1,
  `is_leader` tinyint(1) NOT NULL DEFAULT 0 COMMENT '1 = group leader (can edit schedule), 0 = regular member (read-only)',
  `is_approved` tinyint(1) NOT NULL DEFAULT 0,
  `approved_by` varchar(12) DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE `scanlog_events`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `source_event_key` (`source_event_key`),
  ADD KEY `idx_scanlog_device_time` (`device_sn`,`event_time`,`id`),
  ADD KEY `idx_scanlog_pin_time` (`pin_raw`,`event_time`,`id`);

ALTER TABLE `tb_attendance_note`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_note` (`pin`,`tanggal`);

ALTER TABLE `tb_device`
  ADD PRIMARY KEY (`No`);

ALTER TABLE `tb_employee_group`
  ADD PRIMARY KEY (`karyawan_id`),
  ADD KEY `fk_eg_group` (`group_id`);

ALTER TABLE `tb_group`
  ADD PRIMARY KEY (`id`);

ALTER TABLE `tb_group_schedule`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_gs_group` (`group_id`),
  ADD KEY `fk_gs_shift` (`shift_id`);

ALTER TABLE `tb_karyawan`
  ADD PRIMARY KEY (`id`);

ALTER TABLE `tb_karyawan_auth`
  ADD PRIMARY KEY (`karyawan_id`),
  ADD UNIQUE KEY `nip` (`nip`);

ALTER TABLE `tb_karyawan_roles`
  ADD PRIMARY KEY (`id`),
  ADD KEY `karyawan_id` (`karyawan_id`);

ALTER TABLE `tb_scanlog`
  ADD KEY `idx_usr_scandate` (`scan_date`,`pin`,`sn`);

ALTER TABLE `tb_scanlog_hidden`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_scan_hidden` (`pin`,`scan_at`,`sn`,`iomode`,`workcode`),
  ADD KEY `idx_scan_hidden_pin_date` (`pin`,`scan_at`);

ALTER TABLE `tb_scanlog_review_mutation_audit`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_review_mutation_lookup` (`pin`,`scan_at`,`sn`,`iomode`,`workcode`),
  ADD KEY `idx_review_mutation_action_time` (`action`,`acted_at`);

ALTER TABLE `tb_scanlog_review_tag`
  ADD PRIMARY KEY (`pin`,`scan_at`,`sn`,`iomode`,`workcode`);

ALTER TABLE `tb_scanlog_safe_batches`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_safe_batch_sn_created` (`sn`,`created_at`);

ALTER TABLE `tb_scanlog_safe_events`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_safe_source_event` (`source_event_key`),
  ADD KEY `idx_safe_sn_scanat` (`sn`,`scan_at`),
  ADD KEY `idx_safe_pin_scanat` (`pin`,`scan_at`),
  ADD KEY `idx_safe_date_pin` (`scan_date`,`pin`),
  ADD KEY `idx_safe_batch` (`batch_id`);

ALTER TABLE `tb_schedule`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sched` (`karyawan_id`,`tanggal`),
  ADD KEY `fk_sched_shift` (`shift_id`);

ALTER TABLE `tb_schedule_revision_requests`
  ADD PRIMARY KEY (`id`),
  ADD KEY `requester_karyawan_id` (`requester_karyawan_id`),
  ADD KEY `reviewed_by_karyawan_id` (`reviewed_by_karyawan_id`);

ALTER TABLE `tb_shift_type`
  ADD PRIMARY KEY (`id`);

ALTER TABLE `tb_user`
  ADD PRIMARY KEY (`pin`,`sn`) USING BTREE;

ALTER TABLE `tb_user_group_access`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_user_group_access` (`pin`,`group_id`),
  ADD KEY `idx_user_group_pin` (`pin`),
  ADD KEY `idx_user_group_group` (`group_id`);

ALTER TABLE `scanlog_events`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_attendance_note`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_device`
  MODIFY `No` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_group`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_group_schedule`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_karyawan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_karyawan_roles`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_scanlog_hidden`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_scanlog_review_mutation_audit`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_scanlog_safe_batches`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_scanlog_safe_events`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_schedule`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_schedule_revision_requests`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_shift_type`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_user_group_access`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `tb_karyawan_auth`
  ADD CONSTRAINT `tb_karyawan_auth_ibfk_1` FOREIGN KEY (`karyawan_id`) REFERENCES `tb_karyawan` (`id`) ON DELETE CASCADE;

ALTER TABLE `tb_karyawan_roles`
  ADD CONSTRAINT `tb_karyawan_roles_ibfk_1` FOREIGN KEY (`karyawan_id`) REFERENCES `tb_karyawan` (`id`) ON DELETE CASCADE;

ALTER TABLE `tb_scanlog_safe_events`
  ADD CONSTRAINT `fk_safe_batch` FOREIGN KEY (`batch_id`) REFERENCES `tb_scanlog_safe_batches` (`id`) ON DELETE SET NULL;

ALTER TABLE `tb_schedule_revision_requests`
  ADD CONSTRAINT `tb_schedule_revision_requests_ibfk_1` FOREIGN KEY (`requester_karyawan_id`) REFERENCES `tb_karyawan` (`id`),
  ADD CONSTRAINT `tb_schedule_revision_requests_ibfk_2` FOREIGN KEY (`reviewed_by_karyawan_id`) REFERENCES `tb_karyawan` (`id`);

CREATE TABLE IF NOT EXISTS `auth_accounts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `login_id` varchar(80) NOT NULL,
  `display_name` varchar(120) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role_key` enum('admin','hr','scheduler','viewer') NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_auth_accounts_login_id` (`login_id`),
  KEY `idx_auth_accounts_role_key` (`role_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `auth_account_group_scope` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `account_id` int(11) NOT NULL,
  `group_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_auth_account_group_scope` (`account_id`,`group_id`),
  KEY `idx_auth_account_group_scope_group_id` (`group_id`),
  CONSTRAINT `fk_auth_account_group_scope_account`
    FOREIGN KEY (`account_id`) REFERENCES `auth_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_auth_account_group_scope_group`
    FOREIGN KEY (`group_id`) REFERENCES `tb_group` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

