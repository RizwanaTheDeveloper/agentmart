import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

// Accounts made with a password have not proved that they own their email address. They are listed here until the owner signs in with Google.
// An account that is not listed is trusted, so accounts made before this list existed keep their password.
// The table is created the first time it is needed, because deployments do not run migrations.
@Injectable()
export class UnverifiedEmails {
  private ready: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  prepare(): Promise<void> {
    this.ready ??= this.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(174362802)');
      await tx.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS "UnverifiedEmail" ("userId" UUID NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UnverifiedEmail_pkey" PRIMARY KEY ("userId"), CONSTRAINT "UnverifiedEmail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE)');
    }, { maxWait: 15000, timeout: 20000 }).catch(error => { this.ready = null; throw error; });
    return this.ready;
  }

  async has(userId: string): Promise<boolean> {
    await this.prepare();
    return (await this.prisma.unverifiedEmail.count({ where: { userId } })) > 0;
  }
}
