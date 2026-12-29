import { env } from '../../../lib/render-bindings.mjs';
import { getChatGPTUser } from '../../chatgpt-auth';
import { createWorkspaceHandler } from '../../../../../backend/src/routes/workspace';
import type { BackendBindings } from '../../../../../backend/src/types';
import { publicRequest } from '../../public-request';
export const dynamic = 'force-dynamic';
// The app says which account it has signed in. A cookie left by the previous seller on the same device is refused,
// and the page then asks for a new one for the right account.
async function sameAccount(request: Request) {
  const wanted = request.headers.get('x-agentmart-account');
  const user = wanted ? await getChatGPTUser() : null;
  return !user || !user.userId.startsWith('app_') || user.userId === 'app_' + wanted;
}
const refused = () => Response.json({ error: 'Sign in to your seller workspace.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
export async function GET(request: Request) { return await sameAccount(request) ? createWorkspaceHandler(env as BackendBindings, getChatGPTUser).GET() : refused(); }
export async function POST(request: Request) { return !(await sameAccount(request)) ? refused() : createWorkspaceHandler(env as BackendBindings, getChatGPTUser).POST(publicRequest(request)); }
