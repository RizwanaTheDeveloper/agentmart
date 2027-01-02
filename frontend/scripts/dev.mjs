import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

// Starts the AgentMart app (buyer and seller together, one native Seller Studio) on the web.
const frontend = new URL('../', import.meta.url);
const expoArgs = process.argv.slice(2);
const buyerPort = Number(process.env.BUYER_PORT || 8081);
const app = {
  name: 'AgentMart',
  cwd: new URL('./', frontend),
  cli: new URL('node_modules/expo/bin/cli', frontend),
  dependency: new URL('node_modules/expo/package.json', frontend),
  args: ['start', '--go', '--web', '--port', String(buyerPort), ...expoArgs],
  stdin: 'inherit',
};

function isListening(port, host) {
  return new Promise(resolve => {
    const socket = net.createConnection({ port, host });
    const finish = listening => { socket.destroy(); resolve(listening); };
    socket.setTimeout(1500, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function checkPort(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error(`Invalid frontend port: ${port}`);
  // Windows may allow a second bind on loopback even while a wildcard listener owns the port. Probe IPv4 and IPv6 first.
  const listeners = await Promise.all(['127.0.0.1', '::1'].map(host => isListening(port, host)));
  if (listeners.some(Boolean)) throw Error(`A server is already listening at http://localhost:${port}. Open the existing AgentMart app there, or stop it before restarting.`);
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', () => reject(Error(`Port ${port} is already in use. Stop the existing app first.`)));
    server.listen({ port, host: '0.0.0.0', exclusive: true }, () => server.close(resolve));
  });
}

try {
  try { await access(app.dependency); }
  catch { throw Error(`${app.name} dependencies are missing. Run npm install in frontend/.`); }
  await checkPort(buyerPort);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

console.log(`\nStarting AgentMart:\n  App: http://localhost:${buyerPort}\n\nScan Expo's QR code on your phone, or open the address above in a browser.\n`);

const child = spawn(process.execPath, [fileURLToPath(app.cli), ...app.args], {
  cwd: fileURLToPath(app.cwd),
  env: { ...process.env },
  stdio: [app.stdin, 'inherit', 'inherit'],
  detached: process.platform !== 'win32',
});

let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  await new Promise(resolve => {
    if (!child.pid || child.exitCode !== null) { resolve(); return; }
    if (process.platform === 'win32') {
      // Kill only the process tree started by this launcher, including Metro workers.
      const cleanup = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      cleanup.once('close', resolve);
      cleanup.once('error', resolve);
    } else {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already exited. */ }
      resolve();
    }
  });
  process.exit(code);
}

process.on('SIGINT', () => void stop(0));
process.on('SIGTERM', () => void stop(0));
child.once('error', error => { console.error(`${app.name}: ${error.message}`); void stop(1); });
child.once('exit', (code, signal) => {
  if (!stopping) {
    console.log(`${app.name} stopped${signal ? ` (${signal})` : ''}.`);
    void stop(code || 1);
  }
});
