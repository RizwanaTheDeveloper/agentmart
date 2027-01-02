import { planningHandler } from './planning';
// Standalone HTTP server for the native apps: the buyer routes, the seller workspace and the research lookup.
// It replaces the Next.js seller web app, which used to host the same shared handlers.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createBuyerHandler } from '../routes/buyer';
import { createWorkspaceHandler } from '../routes/workspace';
import { createResearchHandler } from '../routes/research';
import { createAccountDeleteHandler } from '../routes/account';
import type { BackendBindings, GetSellerIdentity } from '../types';
import { PostgresDatabase, PostgresDocuments, createPool } from './render-postgres.mjs';
import { userFromBearer } from './bearer-session';

// The shared handlers ask for the signed-in seller without a request argument, so the request's
// Authorization header travels with the call through AsyncLocalStorage.
const currentAuthorization = new AsyncLocalStorage<string | null>();

export type SellerApiConfig = {
  databaseUrl?: string;
  authApiUrl: string;
  documentKey?: string;
  buyerOrigins?: string[];
  fetcher?: typeof fetch;
};

export function createSellerApi(config: SellerApiConfig) {
  const pool = config.databaseUrl ? createPool(config.databaseUrl) : undefined;
  const DB = pool ? new PostgresDatabase(pool) : undefined;
  const BUCKET = pool ? new PostgresDocuments(pool) : undefined;
  const bindings: BackendBindings = { DB, BUCKET, DOCUMENT_KEY: config.documentKey, BUYER_ORIGINS: config.buyerOrigins?.join(',') };

  const getSeller: GetSellerIdentity = () =>
    userFromBearer(currentAuthorization.getStore() ?? null, config.authApiUrl, config.fetcher);

  const buyer = createBuyerHandler(DB, {
    seller: getSeller,
    documents: { bucket: BUCKET, key: config.documentKey },
    origins: config.buyerOrigins,
    accountApi: config.authApiUrl,
  });
  const workspace = createWorkspaceHandler(bindings, getSeller);
  const research = createResearchHandler(getSeller);
  const deleteAccount = createAccountDeleteHandler(DB, { accountApi: config.authApiUrl, seller: getSeller, fetcher: config.fetcher });

  async function route(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/health') return Response.json({ ok: true });
    if (pathname === '/api/planning') return planningHandler(request);
    const notFound = () => Response.json({ error: 'Not found.' }, { status: 404 });
    if (pathname === '/api/buyer' || pathname.startsWith('/api/buyer/')) return (await buyer(request)) ?? notFound();
    if (pathname === '/api/workspace') return (request.method === 'POST' ? await workspace.POST(request) : await workspace.GET()) ?? notFound();
    if (pathname === '/api/research') return (await research(request)) ?? notFound();
    if (pathname === '/api/app-auth/delete' && request.method === 'POST') return await deleteAccount(request);
    return notFound();
  }

  return {
    handle: (request: Request) => currentAuthorization.run(request.headers.get('authorization'), () => route(request)),
    close: () => pool?.end(),
  };
}

async function readBody(req: IncomingMessage): Promise<Uint8Array | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return chunks.length ? new Uint8Array(Buffer.concat(chunks)) : undefined;
}

function toWebRequest(req: IncomingMessage, body: Uint8Array | undefined, publicOrigin: string): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach(item => headers.append(name, item));
    else headers.set(name, value);
  }
  return new Request(new URL(req.url ?? '/', publicOrigin), { method: req.method, headers, body: body as BodyInit | undefined });
}

export function startSellerApiServer(port: number, host = '0.0.0.0', config: SellerApiConfig, fetcher?: typeof fetch) {
  const api = createSellerApi({ ...config, fetcher });
  // The Seller Studio on the web calls these routes from the browser with a bearer token, so allow the listed buyer origins (BUYER_ORIGINS).
  const allowedOrigins = new Set(config.buyerOrigins ?? []);
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const requestOrigin = req.headers.origin;
      const allowed = typeof requestOrigin === 'string' && allowedOrigins.has(requestOrigin);
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS' && allowed) { res.statusCode = 204; res.end(); return; }
      const origin = `http://${req.headers.host ?? 'localhost'}`;
      const body = await readBody(req);
      const response = await api.handle(toWebRequest(req, body, origin));
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'Server error.' }));
      console.error(error instanceof Error ? error.message : error);
    }
  });
  return new Promise<typeof server>(resolve => server.listen(port, host, () => resolve(server)));
}
