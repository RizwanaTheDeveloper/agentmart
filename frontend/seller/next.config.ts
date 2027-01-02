import type { NextConfig } from "next";
import { version } from "./package.json";

// Websites that may show Seller Studio inside their own page and hand it a sign-in token: the buyer website(s) in BUYER_ORIGINS.
// Read when the app is built. In development any local address may.
const hosts = (process.env.BUYER_ORIGINS || '').split(',').map(origin => origin.trim()).filter(origin => /^https?:\/\/[^\s;,'"/]+$/.test(origin));

// On Render the seller app is its own service at the root URL (the buyer app and keep-alive call /api/health there),
// so it has no base path. Locally it lives under /seller on the shared port (see frontend/dev-gateway.mjs).
const onRender = process.env.AGENTMART_RUNTIME === 'render';
const basePath = onRender ? '' : '/seller';

const nextConfig: NextConfig = {
  ...(basePath ? { basePath } : {}),
  env: { NEXT_PUBLIC_AUTH_MODE: 'agentmart', NEXT_PUBLIC_SELLER_VERSION: version, NEXT_PUBLIC_HOST_ORIGINS: hosts.join(','), NEXT_PUBLIC_BASE_PATH: basePath },
  async headers() {
    if (process.env.NODE_ENV !== 'production') return [];
    return [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: ['frame-ancestors', "'self'", ...hosts].join(' ') }] }];
  },
  serverExternalPackages: ['pg'],
  // Development only: let a phone on the same Wi-Fi load the dev server's scripts (otherwise Seller Studio stays on its loading screen).
  allowedDevOrigins: ['10.96.160.49', '10.*.*.*', '192.168.*.*', '172.16.*.*', '172.17.*.*', '172.18.*.*', '172.19.*.*', '172.2*.*.*', '172.30.*.*', '172.31.*.*', '*.local'],
};

export default nextConfig;
