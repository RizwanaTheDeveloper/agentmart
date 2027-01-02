// One port for both apps, run from production builds:
//   http://localhost:8081/buyer/* -> static buyer web export (frontend/buyer/dist-web)
//   http://localhost:8081/seller/* -> seller web app (Next.js production server, port 5173)
// Build first: `npm run build` in frontend/seller, and `npx expo export --platform web --output-dir dist-web` in frontend/buyer.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.GATEWAY_PORT || 8081);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BUYER_DIR = path.join(ROOT, 'buyer', 'dist-web');
const SELLER = { host: '127.0.0.1', port: Number(process.env.SELLER_PORT || 5173) };

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.gif': 'image/gif', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

function serveBuyer(req, res) {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  // The router expects /buyer to be stripped from the address; static files are under dist-web.
  const rel = pathname.replace(/^\/buyer\/?/, '');
  const file = path.join(BUYER_DIR, rel);
  // Serve real files; anything else (client-side routes) gets index.html, like the router expects.
  const isFile = rel && file.startsWith(BUYER_DIR) && fs.existsSync(file) && fs.statSync(file).isFile();
  const target = isFile ? file : path.join(BUYER_DIR, 'index.html');
  if (!fs.existsSync(target)) {
    res.writeHead(503, { 'Content-Type': 'text/plain' });
    return res.end('The buyer app is not built. Run: npx expo export --platform web --output-dir dist-web (in frontend/buyer).');
  }
  const headers = { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream' };
  if (rel.startsWith('_expo/') || rel.startsWith('assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  // Compress text assets (the bundle is several MB) when the browser accepts gzip.
  const compressible = /^(text\/|application\/(javascript|json))|image\/svg/.test(headers['Content-Type']);
  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  headers['Vary'] = 'Accept-Encoding';
  if (compressible && acceptsGzip) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(target);
  if (headers['Content-Encoding'] === 'gzip') stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
  else stream.pipe(res);
}

function proxySeller(req, res) {
  const upstream = http.request({ ...SELLER, method: req.method, path: req.url, headers: { ...req.headers, host: `${SELLER.host}:${SELLER.port}` } }, up => {
    res.writeHead(up.statusCode || 502, up.headers);
    up.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end(`The seller server is not running on port ${SELLER.port}.`);
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://x').pathname;
  if (pathname === '/seller' || pathname.startsWith('/seller/')) return proxySeller(req, res);
  // The buyer app lives only under /buyer. Other addresses (/, /login, ...) redirect there.
  if (pathname !== '/buyer' && !pathname.startsWith('/buyer/')) {
    res.writeHead(302, { Location: '/buyer' + (pathname === '/' ? '' : pathname) + new URL(req.url, 'http://x').search });
    return res.end();
  }
  return serveBuyer(req, res);
});

// The seller's Next.js server may use websockets; pass upgrades through to it.
server.on('upgrade', (req, socket, head) => {
  const pathname = new URL(req.url, 'http://x').pathname;
  if (!(pathname === '/seller' || pathname.startsWith('/seller/'))) return socket.destroy();
  const upstream = net.connect(SELLER.port, SELLER.host, () => {
    const headers = Object.entries({ ...req.headers, host: `${SELLER.host}:${SELLER.port}` }).map(([k, v]) => `${k}: ${v}`);
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
    if (head?.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  const close = () => { upstream.destroy(); socket.destroy(); };
  upstream.on('error', close);
  socket.on('error', close);
});


server.listen(PORT, '0.0.0.0', () => {
  console.log(`Gateway on http://localhost:${PORT}  (buyer: /buyer static, seller: /seller -> ${SELLER.port})`);
});
