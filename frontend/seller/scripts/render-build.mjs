import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'build', '--webpack'], {
  env: { ...process.env, NODE_ENV: 'production', AGENTMART_RUNTIME: 'render', NEXT_PUBLIC_AUTH_MODE: 'agentmart', NEXT_TELEMETRY_DISABLED: '1' },
  stdio: 'inherit', windowsHide: true,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
