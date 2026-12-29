import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearerToken, userFromBearer } from '../app/bearer-session.ts';

const API = 'https://accounts.example.test/api/v1';
const seller = { id: 'u1', email: 'seller@example.test', name: ' Asha ', role: 'SELLER' };

// A fake account service: returns the given status and body, and records each call.
function accountService(status, body) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { fetcher, calls };
}

test('accepts a live seller token and maps it to the cookie-session user shape', async () => {
  const { fetcher, calls } = accountService(200, { user: seller });
  const user = await userFromBearer('Bearer abc.def-ghi_jkl', API, fetcher);
  assert.deepEqual(user, { userId: 'app_u1', email: 'seller@example.test', displayName: 'Asha', fullName: 'Asha' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${API}/auth/me`);
  assert.equal(calls[0].auth, 'Bearer abc.def-ghi_jkl');
});

test('rejects a buyer account token', async () => {
  const { fetcher } = accountService(200, { user: { ...seller, role: 'BUYER' } });
  assert.equal(await userFromBearer('Bearer abc', API, fetcher), null);
});

test('rejects an expired or revoked token', async () => {
  const { fetcher } = accountService(401, { message: 'Unauthorized' });
  assert.equal(await userFromBearer('Bearer abc', API, fetcher), null);
});

test('rejects an account response without a usable id or email', async () => {
  for (const user of [{ ...seller, id: '' }, { ...seller, id: 7 }, { ...seller, email: undefined }]) {
    const { fetcher } = accountService(200, { user });
    assert.equal(await userFromBearer('Bearer abc', API, fetcher), null, JSON.stringify(user));
  }
});

test('treats a non-JSON account response as no session', async () => {
  const { fetcher } = accountService(200, 'not json');
  assert.equal(await userFromBearer('Bearer abc', API, fetcher), null);
});

test('treats an unreachable account service as no session', async () => {
  const fetcher = async () => { throw new TypeError('fetch failed'); };
  assert.equal(await userFromBearer('Bearer abc', API, fetcher), null);
});

test('does not call the account service without a configured address', async () => {
  const { fetcher, calls } = accountService(200, { user: seller });
  assert.equal(await userFromBearer('Bearer abc', '', fetcher), null);
  assert.equal(calls.length, 0);
});

test('parses only well-formed Bearer headers', () => {
  assert.equal(bearerToken('Bearer abc.def'), 'abc.def');
  assert.equal(bearerToken('Basic dXNlcjpwYXNz'), null);
  assert.equal(bearerToken('Bearer '), null);
  assert.equal(bearerToken('Bearer a b'), null);
  assert.equal(bearerToken('Bearer a\nb'), null);
  assert.equal(bearerToken(null), null);
  assert.equal(bearerToken(`Bearer ${'a'.repeat(4097)}`), null);
  assert.equal(bearerToken(`Bearer ${'a'.repeat(4096)}`), 'a'.repeat(4096));
});
