import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ZodValidationPipe } from 'nestjs-zod';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { ClaimsModule } from './claims/claims.module';
import { InstitutionsModule } from './institutions/institutions.module';
import { ProfilesModule } from './profiles/profiles.module';
import { HealthModule } from './health/health.module';
import { ImportsModule } from './imports/imports.module';
import { MailModule } from './mail/mail.module';
import { PlansModule } from './plans/plans.module';
import { PrismaModule } from './prisma/prisma.module';
import { SalesModule } from './sales/sales.module';
import { SeoModule } from './seo/seo.module';
import { OccasionsModule } from './occasions/occasions.module';
import { ReferralsModule } from './referrals/referrals.module';
import { RequestsModule } from './requests/requests.module';
import { SmsModule } from './sms/sms.module';

@Module({
  imports: [
    // Baseline rate limit; stricter per-route limits are added to auth and claims.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      // Integration tests make many requests from one address; limits are covered by unit config.
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    PrismaModule,
    AuditModule,
    MailModule,
    SmsModule,
    HealthModule,
    AuthModule,
    ClaimsModule,
    ProfilesModule,
    SeoModule,
    ImportsModule,
    InstitutionsModule,
    PlansModule,
    SalesModule,
    OccasionsModule,
    ReferralsModule,
    RequestsModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
