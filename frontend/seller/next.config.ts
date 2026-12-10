import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_AUTH_MODE: 'agentmart' },
  serverExternalPackages: ['pg'],
};

export default nextConfig;
