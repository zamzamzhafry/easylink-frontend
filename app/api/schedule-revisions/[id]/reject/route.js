import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthContextFromCookies } from '@/lib/auth-session';

export async function POST(request, { params }) {
  try {
    const auth = await getAuthContextFromCookies();
    if (!auth || (!auth.is_admin && !auth.is_hr)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized to reject.' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const note = typeof body?.note === 'string' ? body.note.slice(0, 1000) : null;

    const connection = await pool.getConnection();

    try {
      await connection.query(
        `
      UPDATE tb_schedule_revision_requests 
      SET status = 'rejected', reviewed_by_karyawan_id = ?, reviewed_at = NOW(), review_note = ?
      WHERE id = ? AND status = 'pending'
    `,
        [auth.karyawan_id, note, id]
      );
    } finally {
      connection.release();
    }

    return NextResponse.json({ ok: true, message: 'Rejected successfully.' });
  } catch (error) {
    console.error('schedule-revisions reject error:', error);
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 });
  }
}
