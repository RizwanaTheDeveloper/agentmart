import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { isInternalCall } from './internal-call.js';

// Counts attempts per person. Seller Studio's server signs sellers in on their behalf, so all of them arrive from one address:
// when the call carries the shared INTERNAL_API_KEY, the seller's own address (sent by that server) is counted instead.
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Request): Promise<string> {
    const client = request.get('x-client-address')?.trim();
    if (client && client.length <= 64 && isInternalCall(request)) return client;
    return request.ip || 'unknown';
  }
}
