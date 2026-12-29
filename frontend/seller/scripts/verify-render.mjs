import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createPool, PostgresDatabase } from '../lib/render-postgres.mjs';

const root = path.resolve('outputs/render-test-' + randomUUID());
fs.mkdirSync(root, { recursive: true });
const pgBin = process.env.PG_BIN || 'C:/Program Files/PostgreSQL/18/bin';
function pg(command, args) {
  const result = spawnSync(path.join(pgBin, command + '.exe'), args, { encoding: 'utf8', windowsHide: true, ...(command === 'pg_ctl' ? { stdio: 'ignore' } : {}), timeout: 60000 });
  if (result.status !== 0) throw Error(`${command} failed: ${result.stderr || result.error?.message}`);
}
async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve)); return port;
}
let server, auth, pool, browser, started = false, logs = '';
try {
  const dbPort = await freePort(), webPort = await freePort();
  const data = path.join(root, 'data');
  pg('initdb', ['-D', data, '--auth=trust', '--username=agentmart_test', '--encoding=UTF8', '--locale=C', '--no-sync']);
  pg('pg_ctl', ['-D', data, '-l', path.join(root, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${dbPort} -c shared_buffers=16MB -c max_connections=20`, '-w', 'start']);
  started = true;
  const databaseUrl = `postgresql://agentmart_test@127.0.0.1:${dbPort}/postgres`;
  auth = http.createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    const user = { id: 'test-seller', email: 'seller@example.invalid', name: 'Test Seller', role: 'SELLER' };
    if (request.url === '/api/v1/auth/me') {
      if (request.headers.authorization === 'Bearer seller-test-token') return response.end(JSON.stringify({ user }));
      if (request.headers.authorization === 'Bearer buyer-test-token') return response.end(JSON.stringify({ user: { ...user, role: 'BUYER' } }));
    }
    if (request.url === '/api/v1/auth/login') {
      let body = ''; for await (const chunk of request) body += chunk;
      const input = JSON.parse(body);
      assert.equal(input.role, 'SELLER');
      if (input.email === user.email && input.password === 'test-seller-password') return response.end(JSON.stringify({ user, accessToken: 'seller-test-token' }));
    }
    response.statusCode = 401; response.end(JSON.stringify({ message: 'Email or password is incorrect.' }));
  });
  await new Promise(resolve => auth.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${webPort}`;
  server = spawn(process.execPath, ['scripts/render-server.mjs'], { windowsHide: true, env: {
    ...process.env, NODE_ENV: 'production', AGENTMART_RUNTIME: 'render', PORT: String(webPort), DATABASE_URL: databaseUrl,
    AUTH_API_URL: `http://127.0.0.1:${auth.address().port}/api/v1`, SESSION_SECRET: randomBytes(32).toString('base64'), DOCUMENT_KEY: randomBytes(32).toString('base64'),
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', chunk => { logs = (logs + chunk).slice(-30000); });
  server.stderr.on('data', chunk => { logs = (logs + chunk).slice(-30000); });
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch { /* Wait for startup. */ }
    if (server.exitCode !== null) break;
    await delay(250);
  }
  assert.ok(ready, 'Seller server failed to start: ' + logs);
  const send = (route, body, cookie = '', origin = base) => fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(base + '/api/workspace')).status, 401);
  assert.equal((await fetch(base + '/api/workspace', { headers: { 'oai-authenticated-user-id': 'forged', 'oai-authenticated-user-email': 'forged@example.invalid' } })).status, 401);
  assert.equal((await send('/api/app-session', { token: 'buyer-test-token' })).status, 403);
  assert.equal((await send('/api/app-auth/login', { email: 'seller@example.invalid', password: 'wrong' })).status, 401);
  const login = await send('/api/app-auth/login', { email: 'seller@example.invalid', password: 'test-seller-password' });
  assert.equal(login.status, 200);
  const cookieHeader = login.headers.get('set-cookie');
  assert.match(cookieHeader, /HttpOnly/); assert.match(cookieHeader, /Secure/);
  const cookie = cookieHeader.split(';')[0];
  assert.deepEqual(await login.json(), { ok: true });
  const workspace = await (await fetch(base + '/api/workspace', { headers: { Cookie: cookie } })).json();
  assert.equal(workspace.user.role, 'owner');
  assert.equal((await send('/api/workspace', { action: 'rename', name: 'Forged' }, cookie, 'https://other.invalid')).status, 403);
  const property = { title: 'Render test property', type: 'Plot', purpose: 'Sale', price: 7200000, area: 267, unit: 'sq yd', city: 'Amaravati', village: 'Thullur', status: 'Available', insights: {} };
  const made = await send('/api/workspace', { action: 'save', kind: 'property', data: property }, cookie);
  const madeBody = await made.json();
  assert.equal(made.status, 200, JSON.stringify(madeBody)); const { id } = madeBody;
  assert.equal((await send('/api/workspace', { action: 'publish', id, version: 1, published: true, authorized: true }, cookie)).status, 200);
  const listings = await (await fetch(base + '/api/buyer/listings?limit=100&offset=0')).json();
  assert.ok(listings.listings.some(p => p.id === id));
  assert.equal((await send('/api/workspace', { action: 'save', kind: 'property', id, version: 1, data: property }, cookie)).status, 409);
  const document = Buffer.from('%PDF-1.4 Render private document test');
  assert.equal((await send('/api/workspace', { action: 'document', propertyId: id, filename: 'test.pdf', label: 'Test', mime: 'application/pdf', data: document.toString('base64') }, cookie)).status, 200);
  const refreshed = await (await fetch(base + '/api/workspace', { headers: { Cookie: cookie } })).json();
  const record = refreshed.records.find(r => r.kind === 'document');
  assert.ok(record);
  const download = await send('/api/workspace', { action: 'download', id: record.id, version: record.version }, cookie);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), document);
  pool = createPool(databaseUrl);
  const bytes = await pool.query('SELECT data FROM seller_file_objects');
  assert.ok(!bytes.rows[0].data.includes(document));
  const db = new PostgresDatabase(pool);
  await assert.rejects(db.batch([
    db.prepare('INSERT INTO seller_workspaces(id,name,created) VALUES(?,?,?)').bind('rollback', 'Test', 'now'),
    db.prepare('INSERT INTO seller_workspaces(id,name,created) VALUES(?,?,?)').bind('rollback', 'Duplicate', 'now'),
  ]));
  assert.equal(await db.prepare('SELECT id FROM seller_workspaces WHERE id=?').bind('rollback').first(), null);
  const native = await send('/api/app-session', { token: 'seller-test-token' });
  assert.equal(native.status, 200);
  console.log('PASS real HTTP + isolated Postgres: login, role checks, spoofed identity, CSRF, property publication, optimistic updates, encrypted documents, batch rollback, APK token exchange');
  if (!process.argv.includes('--skip-browser')) {
    const { chromium, expect } = await import('@playwright/test');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base);
    await page.getByLabel('Seller email', { exact: true }).fill('seller@example.invalid');
    await page.getByLabel('Seller password', { exact: true }).fill('test-seller-password');
    await page.getByRole('button', { name: 'Sign in with AgentMart', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with AgentMart', exact: true })).toHaveCount(0);
    assert.ok(!page.url().includes('chatgpt'));
    await page.locator('.sidebar nav').getByRole('button', { name: 'Properties', exact: true }).click();
    const propertySegments = page.getByRole('group', { name: 'Filter properties by status' });
    await expect(propertySegments).toBeVisible();
    assert.equal(await propertySegments.locator('.segmented-selector-count').count(), 4);
    await propertySegments.getByRole('button', { name: /Published/ }).click();
    await expect(propertySegments.getByRole('button', { name: /Published/ })).toHaveAttribute('aria-pressed', 'true');
    await propertySegments.getByRole('button', { name: /All properties/ }).click();
    await expect(propertySegments.getByRole('button', { name: /All properties/ })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.sidebar nav').getByRole('button', { name: 'Map', exact: true }).click();
    const mapSegments = page.getByRole('group', { name: 'Filter map by listing status' });
    await expect(mapSegments).toBeVisible();
    assert.equal(await mapSegments.locator('.segmented-selector-count').count(), 3);
    await mapSegments.getByRole('button', { name: /Private drafts/ }).click();
    await expect(mapSegments.getByRole('button', { name: /Private drafts/ })).toHaveAttribute('aria-pressed', 'true');
    await mapSegments.getByRole('button', { name: /All properties/ }).click();
    await expect(mapSegments.getByRole('button', { name: /All properties/ })).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.mobile-nav').getByRole('button', { name: 'Properties', exact: true }).click();
    await expect(propertySegments).toBeVisible();
    assert.ok(await propertySegments.evaluate(element => element.scrollWidth > element.clientWidth), 'Property selector should scroll horizontally on a phone.');
    await propertySegments.getByRole('button', { name: /Available/ }).click();
    await expect(propertySegments.getByRole('button', { name: /Available/ })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => propertySegments.getByRole('button', { name: /Available/ }).evaluate(element => {
      const container = element.parentElement.getBoundingClientRect();
      const button = element.getBoundingClientRect();
      return button.left >= container.left - 1 && button.right <= container.right + 1;
    })).toBe(true);
    console.log('PASS production seller browser login opens the authenticated workspace');
  }
} finally {
  await browser?.close(); await pool?.end();
  if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once('exit', resolve)); }
  if (auth) { auth.closeAllConnections(); await new Promise(resolve => auth.close(resolve)); }
  if (started) pg('pg_ctl', ['-D', path.join(root, 'data'), '-m', 'fast', '-w', 'stop']);
}
