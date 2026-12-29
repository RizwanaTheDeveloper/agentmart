import { env } from '../../../lib/render-bindings.mjs';
import { getChatGPTUser } from '../../chatgpt-auth';
import { createWorkspaceHandler } from '../../../../../backend/src/routes/workspace';
import type { BackendBindings } from '../../../../../backend/src/types';
import { publicRequest } from '../../public-request';
export const dynamic = 'force-dynamic';
export function GET() { return createWorkspaceHandler(env as BackendBindings, getChatGPTUser).GET(); }
export function POST(request: Request) { return createWorkspaceHandler(env as BackendBindings, getChatGPTUser).POST(publicRequest(request)); }
