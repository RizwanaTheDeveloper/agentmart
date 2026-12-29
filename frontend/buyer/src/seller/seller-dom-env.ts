// Set up before Seller Studio's modules load inside the DOM component.
// Its API calls are same-origin paths ("/api/..."); here the page is not served by the seller server, so they are
// handed to the app, which sends them (and holds the session cookie).
export type BridgeRequest = { path: string; method: string; headers: Record<string, string>; body: string | null };
export type BridgeResponse = { status: number; headers: Record<string, string>; body: string };

let send: ((request: BridgeRequest) => Promise<BridgeResponse>) | null = null;
export function setBridge(next: typeof send) { send = next; }

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

if (typeof window !== 'undefined') {
  // Next.js inlines these for the web build (see seller/next.config.ts).
  process.env.NEXT_PUBLIC_AUTH_MODE = 'agentmart';
  const direct = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || !send) return direct(input, init);
    // Request turns any body (JSON text, FormData with files) into bytes and sets the matching content type.
    const request = new Request('http://seller.invalid/', { method: init?.method || 'GET', headers: init?.headers, body: init?.body });
    const bytes = new Uint8Array(await request.arrayBuffer());
    const reply = await send({ path: input, method: request.method, headers: Object.fromEntries(request.headers), body: bytes.length ? toBase64(bytes) : null });
    const data = Uint8Array.from(atob(reply.body), c => c.charCodeAt(0));
    return new Response([204, 205, 304].includes(reply.status) ? null : data, { status: reply.status, headers: reply.headers });
  };
}
