import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Hosted PostgreSQL (Render) serves a certificate the default pg verification rejects, which fails every query with Prisma error P1011.
// sslmode=require/prefer/allow means encrypt without verifying the certificate; verify-ca/verify-full keep full verification.
function poolConfig(url: string) {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get('sslmode');
  const config: { connectionString: string; connectionTimeoutMillis: number; ssl?: { rejectUnauthorized: boolean } | false } = { connectionString: url, connectionTimeoutMillis: 30_000 };
  if (mode && ['require', 'prefer', 'allow', 'no-verify'].includes(mode)) {
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('sslrootcert');
    config.connectionString = parsed.toString();
    config.ssl = { rejectUnauthorized: false };
  } else if (mode === 'disable') {
    config.ssl = false;
  }
  return config;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly configured: boolean;
  private readonly logger = new Logger(PrismaService.name);

  constructor(config: ConfigService) {
    const url = config.get<string>('database.url');
    // Preserve Prisma's schema selection: pg does not interpret the URL's schema parameter.
    const schema = url ? new URL(url).searchParams.get('schema') || 'public' : 'public';
    super(url ? {
      adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 30_000 }, { schema }),
    } : {});
    this.configured = Boolean(url);
  }

  async onModuleInit(): Promise<void> {
    if (this.configured) await this.$connect();
    else this.logger.warn('DATABASE_URL is unset. Liveness is available; database readiness will return HTTP 503.');
  }

  async onModuleDestroy(): Promise<void> { await this.$disconnect(); }

  async isHealthy(): Promise<boolean> {
    if (!this.configured) return false;
    try { await this.$queryRaw`SELECT 1`; return true; }
    catch { return false; }
  }
}
