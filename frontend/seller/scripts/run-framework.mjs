import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';

const [command, ...args] = process.argv.slice(2);
if (!['dev', 'build'].includes(command)) throw Error('Expected dev or build.');
nextEnv.loadEnvConfig(process.cwd(), command === 'dev');
process.env.NEXT_PUBLIC_AUTH_MODE = 'agentmart';
const cli = new URL('../node_modules/next/dist/bin/next', import.meta.url);
const hasPort = args.some(arg => arg === '--port' || arg === '-p' || arg.startsWith('--port='));
process.argv = [process.execPath, fileURLToPath(cli), command, '--webpack',
  ...(command === 'dev' && !hasPort ? ['--port', '5173'] : []), ...args];
await import(cli.href);
