
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerModule,
} from '@nestjs/throttler';

import appConfig from './config/app.config.js';
import authConfig from './config/auth.config.js';
import databaseConfig from './config/database.config.js';
import storageConfig from './config/storage.config.js';
import firebaseConfig from './config/firebase.config.js';

import { validateEnvironment } from './config/env.validation.js';

import { ClientThrottlerGuard } from './common/guards/client-throttler.guard.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';

// Nixtla price prediction module
import { PricePredictionModule } from './price-prediction/price-prediction.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      load: [
        appConfig,
        databaseConfig,
        authConfig,
        storageConfig,
        firebaseConfig,
      ],
      validate: validateEnvironment,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),

    PrismaModule,
    HealthModule,
    AuthModule,
    PricePredictionModule,
  ],

  providers: [
    {
      provide: APP_GUARD,
      useClass: ClientThrottlerGuard,
    },
  ],
})
export class AppModule {}
