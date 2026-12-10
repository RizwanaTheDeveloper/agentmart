import { env } from '../../../lib/render-bindings.mjs';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    if (!env.DB) return Response.json({ status: 'not_ready' }, { status: 503 });
    await env.DB.prepare('SELECT 1').first();
    return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ status: 'not_ready' }, { status: 503 }); }
}
