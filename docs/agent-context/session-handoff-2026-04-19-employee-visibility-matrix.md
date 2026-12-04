# Session Handoff - Employee-Side Visibility Matrix

## Status

This is the current non-admin visibility map for the attendance/performance
area. It is meant to be read with
`docs/learning/role-capability-matrix.md`, but focuses on what employees see.

## Sidebar visibility

- **Dashboard `/`:** admins only; others redirect to attendance.
- **Schedule `/`:** admins, group leaders, and dashboard-scoped employees can
  read; schedule mutations require schedule-management capability.
- **Attendance `/attendance`:** admins, leaders, and scoped employees.
- **Attendance review:** admin-only page and API.
- **Performance:** admins and users with `can_dashboard`.
- **Employees, groups, shifts, users, scanlog:** admin only.
- **Machine:** admin control; direct non-admin access shows health summary only.

## What the employee-facing path feels like

For a non-admin with dashboard access, the practical journey is:

1. Visiting `/` redirects non-admin users to `/attendance`.
2. Use Attendance for daily summaries. Attendance notes are currently admin-only.
3. Attendance Review is admin-only and is not part of the employee-facing workflow.
4. Use Performance if the account also has dashboard capability.

## Access rules behind the UI

- `canAccessAttendance(auth)` allows `admin`, `group_leader`, and
  employee-style accounts with attendance/dashboard scope.
- `canManageAttendanceNotes(auth)` is admin-only.
- `canAccessRawAttendance(auth)` is admin only.
- `canAccessAttendanceReviewQueue(auth)` delegates to the admin-only
  raw-attendance capability.
- `canAccessScheduleView(auth)` includes admins, schedule/dashboard capability,
  and canonical employees. Mutations use `canManageSchedule(auth)`.
- `GET /api/performance` is `admin` or `can_dashboard`.
- `GET /api/machine` and `POST /api/machine` remain admin only.
- `GET /api/machine/status` is authenticated access for a non-sensitive
  health summary.

## Employee-side takeaways

- Attendance is the main employee-visible work surface.
- Performance is secondary and requires dashboard access.
- Machine control, scanlog sync, and raw review mutations are hidden from
  employees.

## Source anchors

- `lib/authz/authorization-adapter.ts`
- `components/sidebar.jsx`
- `app/page.jsx`
- `app/attendance/page.jsx`
- `app/attendance/review/page.jsx`
- `app/performance/page.jsx`
