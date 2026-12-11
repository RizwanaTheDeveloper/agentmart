import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_AUTH_MODE: 'agentmart' },
  serverExternalPackages: ['pg'],
  // Development only: let a phone on the same Wi-Fi load the dev server's scripts (otherwise Seller Studio stays on its loading screen).
  allowedDevOrigins: ['10.96.160.49', '10.*.*.*', '192.168.*.*', '172.16.*.*', '172.17.*.*', '172.18.*.*', '172.19.*.*', '172.2*.*.*', '172.30.*.*', '172.31.*.*', '*.local'],
};

export default nextConfig;
