import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { UnverifiedEmails } from './unverified-emails.js';
import { JwtStrategy } from './jwt.strategy.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';

@Module({ imports: [PrismaModule, PassportModule, JwtModule.register({})], controllers: [AuthController], providers: [AuthService, UnverifiedEmails, JwtStrategy, JwtAuthGuard], exports: [AuthService, JwtAuthGuard] })
export class AuthModule {}
