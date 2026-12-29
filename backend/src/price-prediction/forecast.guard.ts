import { ForbiddenException, Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { internalKey, isInternalCall } from '../common/guards/internal-call.js';

// Forecasts are paid for in coins on the Seller Studio server, which then calls this service. Anyone else is refused.
// Until INTERNAL_API_KEY is set on both servers, calls are still accepted (so forecasts keep working) and a warning is logged.
@Injectable()
export class ForecastGuard implements CanActivate {
  private readonly logger = new Logger(ForecastGuard.name);
  private warned = false;

  canActivate(context: ExecutionContext): boolean {
    if (internalKey().length < 32) {
      if (!this.warned) this.logger.warn('INTERNAL_API_KEY is not set (32 characters or more), so anyone can call the price forecast without paying.');
      this.warned = true;
      return true;
    }
    if (isInternalCall(context.switchToHttp().getRequest<Request>())) return true;
    throw new ForbiddenException('Price forecasts are available in the iSmart Realty app.');
  }
}
