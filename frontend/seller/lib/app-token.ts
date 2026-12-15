'use client';
// A fresh iSmart Realty app sign-in token for account changes (such as Change password). Inside the app (WebView) or the
// web preview frame, the host app is asked for a renewed token, since tokens last 15 minutes. Returns '' when Seller
// Studio was opened on its own in a browser.
export function freshAppToken(): Promise<string> {
  const w = window as unknown as { ReactNativeWebView?: { postMessage: (message: string) => void }; __AGENTMART_TOKEN__?: string };
  const native = w.ReactNativeWebView, framed = window.parent !== window;
  if (!native && !framed) return Promise.resolve('');
  return new Promise(resolve => {
    const finish = () => { window.removeEventListener('agentmart:token', finish); clearTimeout(timer); resolve(String(w.__AGENTMART_TOKEN__ || '')); };
    const timer = setTimeout(finish, 4000);
    window.addEventListener('agentmart:token', finish);
    // The web preview frame sends a renewed token whenever Seller Studio says it is ready.
    if (native) native.postMessage('agentmart:token-request'); else window.parent.postMessage('agentmart:ready', '*');
  });
}
