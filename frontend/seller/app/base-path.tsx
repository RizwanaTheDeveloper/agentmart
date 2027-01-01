'use client';
import { useEffect } from 'react';

// The seller app is served under /seller on the shared port, so root-relative API calls need that prefix.
// Next.js adds the prefix to links and assets itself; this covers plain fetch and XMLHttpRequest calls to /api/.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function BasePath() {
  useEffect(() => {
    if (!BASE) return;
    const w = window as any;
    if (w.__basePathPatched) return;
    w.__basePathPatched = true;
    const prefix = (url: string) => (url.startsWith('/api/') ? BASE + url : url);
    const nativeFetch = window.fetch.bind(window);
    window.fetch = ((input: any, init?: any) => (typeof input === 'string' ? nativeFetch(prefix(input), init) : nativeFetch(input, init))) as typeof window.fetch;
    const nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: any[]) {
      return (nativeOpen as any).call(this, method, typeof url === 'string' ? prefix(url) : url, ...rest);
    } as typeof XMLHttpRequest.prototype.open;
  }, []);
  return null;
}
