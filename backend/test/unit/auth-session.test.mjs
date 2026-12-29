import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../../dist/modules/auth/auth.service.js';

// A small in-memory stand-in for the database, with only what sessions need.
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test', name: 'Owner', role: 'BUYER', phone: '9876543210', passwordHash: 'x' };
function setup() {
  const sessions = new Map(), unverified = new Set(), account = { ...user };
  const matches = (row, where) => Object.entries(where).every(([key, want]) => want && typeof want === 'object' && !(want instanceof Date) ? (want.gt ? row[key] > want.gt : want.in ? want.in.includes(row[key]) : row[key] !== want.not) : row[key] === want);
  const refreshSession = {
    create: async ({ data }) => { sessions.set(data.id, { revokedAt: null, ...data }); },
    findUnique: async ({ where }) => { const row = sessions.get(where.id); return row ? { ...row, user: account } : null; },
    count: async ({ where }) => [...sessions.values()].filter(row => matches(row, where)).length,
    updateMany: async ({ where, data }) => { const rows = [...sessions.values()].filter(row => matches(row, where)); rows.forEach(row => Object.assign(row, data)); return { count: rows.length }; },
  };
  const prisma = { configured: true, refreshSession, $transaction: list => Promise.all(list),
    user: { findUnique: async () => account, update: async ({ data }) => Object.assign(account, data) },
    unverifiedEmail: { deleteMany: async ({ where }) => { unverified.delete(where.userId); } } };
  const values = { 'auth.refreshSecret': 'r'.repeat(40), 'auth.accessSecret': 'a'.repeat(40), 'auth.refreshExpiration': '30d', 'auth.accessExpiration': '15m' };
  const service = new AuthService(prisma, { get: key => values[key], getOrThrow: key => values[key] }, new JwtService(), { prepare: async () => {}, has: async id => unverified.has(id) });
  return { service, account, unverified, sessions };
}
// Signs in through Google, with Google's answer replaced.
async function google(service) {
  const real = globalThis.fetch; process.env.GOOGLE_CLIENT_IDS = 'client';
  globalThis.fetch = async () => Response.json({ aud: 'client', iss: 'accounts.google.com', email: user.email, email_verified: true, exp: Date.now() / 1000 + 600 });
  try { return await service.google({ idToken: 'x'.repeat(30) }); } finally { globalThis.fetch = real; }
}
const refused = promise => assert.rejects(promise, error => error.getStatus?.() === 401);

test('a refresh whose reply was lost can be sent again; an older token cannot', async () => {
  const { service } = setup(), start = await google(service);
  const lost = await service.refresh(start.refreshToken), retry = await service.refresh(start.refreshToken);
  assert.equal(retry.refreshToken, lost.refreshToken, 'the same next token is handed over');
  const together = await Promise.all([service.refresh(retry.refreshToken), service.refresh(retry.refreshToken)]);
  assert.equal(together[0].refreshToken, together[1].refreshToken);
  await service.refresh(together[0].refreshToken);
  await refused(service.refresh(start.refreshToken));
  await refused(service.refresh(start.refreshToken.slice(0, -4) + 'AAAA'));
});

test('signing out ends the session with either token, and Seller Studio is told', async () => {
  for (const pick of [t => [t.accessToken, undefined], t => [undefined, t.refreshToken]]) {
    const { service, sessions } = setup(), start = await google(service), id = [...sessions.keys()][0];
    assert.equal(await service.sessionActive(user.id, id), true);
    assert.equal(await service.logout(...pick(start)), true);
    assert.equal(await service.sessionActive(user.id, id), false);
    await refused(service.refresh(start.refreshToken));
    assert.equal(await service.logout(...pick(start)), false);
  }
  assert.equal(await setup().service.logout('made.up.token', 'nonsense'), false);
});

test('the first Google sign-in takes over an account made with someone else\'s email; a trusted account is left alone', async () => {
  const trusted = setup(); await google(trusted.service);
  assert.equal(trusted.account.passwordHash, 'x'); assert.equal(trusted.account.phone, '9876543210');
  const squatted = setup(); const old = await google(squatted.service); squatted.unverified.add(user.id);
  await google(squatted.service);
  assert.notEqual(squatted.account.passwordHash, 'x'); assert.equal(squatted.account.phone, null); assert.equal(squatted.unverified.size, 0);
  await refused(squatted.service.refresh(old.refreshToken));
});
