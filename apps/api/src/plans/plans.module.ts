import { Module } from '@nestjs/common';
import { SalesModule } from '../sales/sales.module';
import {
  LeadsAdminController,
  LeadsController,
  LeadsDashboardController,
} from './leads.controller';
import { LeadsService } from './leads.service';
import {
  EnquiriesAdminController,
  EnquiriesController,
  PlanDashboardController,
  SubscriptionsAdminController,
} from './plans.controller';
import { PlansService } from './plans.service';

@Module({
  imports: [SalesModule],
  controllers: [
    PlanDashboardController,
    EnquiriesController,
    EnquiriesAdminController,
    SubscriptionsAdminController,
    LeadsController,
    LeadsDashboardController,
    LeadsAdminController,
  ],
  providers: [PlansService, LeadsService],
})
export class PlansModule {}
