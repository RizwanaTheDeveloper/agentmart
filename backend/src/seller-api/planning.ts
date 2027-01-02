// Public CRDA plot details for the web buyer and seller pages. The APCRDA map server answers browsers with a repeated
// Access-Control-Allow-Origin header, which they refuse, so this server asks instead. Only the layers and fields listed in
// master-plan/api.ts can be requested.
import { planningRequest } from '../../../frontend/buyer/src/master-plan/api';

const headers = { 'Access-Control-Allow-Origin': '*' };
// The same plot is often opened several times in a row: answers are kept for 5 minutes.
const kept = new Map<string, { until: number; data: unknown }>();

export async function planningHandler(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const number = (name: string) => query.has(name) ? Number(query.get(name)) : undefined;
  const input = { action: query.get('action') || '', layer: query.get('layer') || '', code: (query.get('code') || '').slice(0, 100), lat: number('lat'), lon: number('lon') };
  const key = JSON.stringify(input), known = kept.get(key);
  if (known && known.until > Date.now()) return Response.json(known.data, { headers });
  try {
    const data = await planningRequest(input as any, AbortSignal.timeout(18000));
    if (kept.size >= 200) kept.clear();
    kept.set(key, { until: Date.now() + 300000, data });
    return Response.json(data, { headers });
  } catch (error) {
    const message = error instanceof Error && error.name === 'Error' ? error.message : 'APCRDA could not be reached. Try again.';
    return Response.json({ error: message }, { status: 502, headers });
  }
}
