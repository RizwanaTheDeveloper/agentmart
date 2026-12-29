import { env } from '../../../lib/render-bindings.mjs';

export const dynamic = 'force-dynamic';

// The buyer app calls this from its own origin, so allow the origins listed in BUYER_ORIGINS.
function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.BUYER_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
}

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store', ...corsHeaders(request) };
  try {
    if (!env.DB) return Response.json({ status: 'not_ready' }, { status: 503, headers });
    await env.DB.prepare('SELECT 1').first();
    return Response.json({ status: 'ok' }, { headers });
  } catch { return Response.json({ status: 'not_ready' }, { status: 503, headers }); }
}
