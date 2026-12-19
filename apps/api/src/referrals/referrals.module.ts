import { Global, Module } from '@nestjs/common';
import { SalesModule } from '../sales/sales.module';
import { ReferralsAdminController, ReferralsController } from './referrals.controller';
import { ReferralsService } from './referrals.service';

/** Refer-a-friend (docs/referrals.md). Global so sign-up and claim approval can report to it. */
@Global()
@Module({
  imports: [SalesModule],
  controllers: [ReferralsController, ReferralsAdminController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
