import { Catch, HttpException, HttpStatus, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

const prismaHints: Record<string, string> = {
  P2002: 'Unique constraint failed.',
  P2003: 'Foreign key constraint failed.',
  P2021: 'Table missing. Check migrations and the DATABASE_URL schema.',
  P2022: 'Column missing. Check migrations and the generated Prisma client.',
  P2024: 'Database connection pool timed out.',
  P2025: 'Required record was not found.',
  P2028: 'Transaction timed out. The database may be waking up or slow.',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    if (error instanceof HttpException) {
      status = error.getStatus();
      const payload = error.getResponse();
      message = typeof payload === 'string' ? payload : (payload as { message?: string | string[] }).message || error.message;
    } else if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
      status = HttpStatus.PAYLOAD_TOO_LARGE; message = 'Request body exceeds 64 KiB.';
    } else if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.parse.failed') {
      status = HttpStatus.BAD_REQUEST; message = 'Invalid JSON body.';
    }
    // Nest's own message for an unknown address repeats the address; a 404 raised by a handler keeps its explanation.
    if (status === HttpStatus.NOT_FOUND && (typeof message !== 'string' || /^Cannot [A-Z]+ /.test(message) || message === 'Not Found')) message = 'Route not found.';
    const deliberate = error instanceof HttpException && status === HttpStatus.SERVICE_UNAVAILABLE && typeof message === 'string';
    if (status >= 500 && !deliberate) {
      message = 'Internal server error';
      // Route templates identify the handler without logging URL parameters,
      // query strings, request bodies, or Prisma messages containing query values.
      const route = typeof request.route?.path === 'string' ? request.route.path : '[unmatched route]';
      const details: Record<string, string> = { method: request.method, route };
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        details.prismaCode = error.code;
        for (const key of ['modelName', 'table', 'column']) {
          const value = error.meta?.[key];
          if (typeof value === 'string' && value.length <= 128 && /^[\w."()]+$/.test(value)) details[key] = value;
        }
        if (prismaHints[error.code]) details.hint = prismaHints[error.code];
      }
      this.logger.error(`Request failed (${error instanceof Error ? error.name : 'UnknownError'}). ${JSON.stringify(details)}`);
    }
    response.status(status).json({ statusCode: status, message, path: request.path, timestamp: new Date().toISOString() });
  }
}
