import { Module } from '@nestjs/common';
import {
  EnquiriesAdminController,
  EnquiriesController,
  PlanDashboardController,
  SubscriptionsAdminController,
} from './plans.controller';
import { PlansService } from './plans.service';

@Module({
  controllers: [
    PlanDashboardController,
    EnquiriesController,
    EnquiriesAdminController,
    SubscriptionsAdminController,
  ],
  providers: [PlansService],
})
export class PlansModule {}
