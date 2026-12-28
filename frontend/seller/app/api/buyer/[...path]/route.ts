import { env } from '../../../../lib/render-bindings.mjs';
import { createBuyerHandler } from '../../../../../../backend/src/routes/buyer';
import { authApiFor } from '../../../app-session';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { publicRequest } from '../../../public-request';

export const dynamic = 'force-dynamic';
function handle(request: Request) {
  const bindings = env;
  const host = request.headers.get('host') || new URL(request.url).host;
  return createBuyerHandler(bindings.DB, { seller: getChatGPTUser, documents: { bucket: bindings.BUCKET, key: (bindings as { DOCUMENT_KEY?: string }).DOCUMENT_KEY }, origins: bindings.BUYER_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean), accountApi: authApiFor(env as any, host) || undefined,
    // Buyer plans and coins. PAYWALL_ENABLED=false turns the access limits off.
    paywall: (bindings as { PAYWALL_ENABLED?: string }).PAYWALL_ENABLED !== 'false',
    adminKey: (bindings as { ADMIN_API_KEY?: string }).ADMIN_API_KEY,
    razorpay: {
      keyId: (bindings as { RAZORPAY_KEY_ID?: string }).RAZORPAY_KEY_ID,
      keySecret: (bindings as { RAZORPAY_KEY_SECRET?: string }).RAZORPAY_KEY_SECRET,
      webhookSecret: (bindings as { RAZORPAY_WEBHOOK_SECRET?: string }).RAZORPAY_WEBHOOK_SECRET,
    } })(publicRequest(request));
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const OPTIONS = handle;
