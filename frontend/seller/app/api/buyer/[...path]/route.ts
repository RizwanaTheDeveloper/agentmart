import { env } from '../../../../lib/render-bindings.mjs';
import { createBuyerHandler } from '../../../../../../backend/src/routes/buyer';
import { layoutService } from '../../../../../../backend/src/lib/layout-solver';
import { authApiFor } from '../../../app-session';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { publicRequest } from '../../../public-request';

export const dynamic = 'force-dynamic';
function handle(request: Request) {
  const bindings = env;
  const host = request.headers.get('host') || new URL(request.url).host;
  return createBuyerHandler(bindings.DB, { seller: getChatGPTUser, documents: { bucket: bindings.BUCKET, key: (bindings as { DOCUMENT_KEY?: string }).DOCUMENT_KEY }, origins: bindings.BUYER_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean), accountApi: authApiFor(env as any, host) || undefined, layout: layoutService })(publicRequest(request));
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const OPTIONS = handle;
