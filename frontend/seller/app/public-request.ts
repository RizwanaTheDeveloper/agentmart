import { env } from '../lib/render-bindings.mjs';

// Next's custom Node server can expose its internal bind address in Request.url.
// Restore the public origin before the shared handlers enforce same-origin writes.
export function publicRequest(request: Request) {
  if ((env as Record<string, unknown>).APP_RUNTIME !== 'render') return request;
  const url = new URL(request.url);
  const external = process.env.RENDER_EXTERNAL_URL;
  const origin = external ? new URL(external).origin : `http://${request.headers.get('host') || url.host}`;
  return new Request(new URL(url.pathname + url.search, origin), request);
}
