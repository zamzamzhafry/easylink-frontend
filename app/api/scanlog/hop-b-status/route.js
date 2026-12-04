import { buildHopBStatusResponse } from '@/lib/hop-b-status.js';
import { getAuthContextFromCookies } from '@/lib/auth-session';

export const dynamic = 'force-dynamic';

function jsonResponse(body, status) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET() {
  const auth = await getAuthContextFromCookies();
  if (!auth) {
    return jsonResponse({ status: 'error', code: 'AUTH_REQUIRED', message: 'Unauthorized' }, 401);
  }
  if (!auth.is_admin) {
    return jsonResponse({ status: 'error', code: 'FORBIDDEN', message: 'Admin only' }, 403);
  }

  try {
    const payload = await buildHopBStatusResponse();
    return jsonResponse(payload, 200);
  } catch (error) {
    return jsonResponse(
      {
        status: 'error',
        code: 'STATUS_QUERY_FAILED',
        message: 'Failed to read HOP B ingest status',
      },
      500
    );
  }
}
