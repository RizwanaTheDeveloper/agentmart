import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HttpExceptionFilter } from '../../dist/common/filters/http-exception.filter.js';

function capture(error, route = '/api/v1/auth/login') {
  const logs = [];
  const filter = new HttpExceptionFilter();
  filter.logger.error = message => logs.push(message);
  let status, body;
  const response = {
    status(value) { status = value; return this; },
    json(value) { body = value; },
  };
  filter.catch(error, { switchToHttp: () => ({
    getRequest: () => ({ method: 'POST', path: '/api/v1/auth/login',
      originalUrl: '/api/v1/auth/login?token=query-secret', body: { password: 'body-secret' },
      ...(route ? { route: { path: route } } : {}) }),
    getResponse: () => response,
  }) });
  return { logs, status, body };
}

test('Prisma failures log the code and handler while keeping secrets out of logs and responses', () => {
  const error = new Prisma.PrismaClientKnownRequestError('query-value-secret', {
    code: 'P2022', clientVersion: '6.19.0',
    meta: { modelName: 'User', column: 'agentmart.User.phone',
      target: 'constraint-value-secret', database_error: 'postgresql://user:password@host/db' },
  });
  const { logs, status, body } = capture(error);
  assert.equal(status, 500);
  assert.equal(body.message, 'Internal server error');
  assert.equal(logs.length, 1);
  assert.match(logs[0], /P2022/);
  assert.match(logs[0], /POST/);
  assert.match(logs[0], /\/api\/v1\/auth\/login/);
  assert.match(logs[0], /agentmart.User.phone/);
  assert.match(logs[0], /Check migrations/);
  assert.doesNotMatch(JSON.stringify({ logs, body }), /secret|postgresql|password/);
  assert.doesNotMatch(JSON.stringify(body), /P2022|User|phone/);
});

test('unmatched handlers and unexpected metadata do not leak raw request or error details', () => {
  const error = new Prisma.PrismaClientKnownRequestError('private-error', {
    code: 'P2002', clientVersion: '6.19.0',
    meta: { modelName: 'User\nprivate-metadata', column: 'private value', table: 'x'.repeat(129) },
  });
  const { logs } = capture(error, null);
  assert.match(logs[0], /unmatched route/);
  assert.doesNotMatch(logs[0], /private|secret|modelName|column|table/);
});

test('unknown errors stay generic and deliberate unavailability retains its message', () => {
  const unknown = capture(new Error('private-error'));
  assert.equal(unknown.status, 500);
  assert.doesNotMatch(JSON.stringify(unknown), /private-error/);
  const unavailable = capture(new ServiceUnavailableException('Authentication database is not configured.'));
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.body.message, 'Authentication database is not configured.');
  assert.deepEqual(unavailable.logs, []);
});
