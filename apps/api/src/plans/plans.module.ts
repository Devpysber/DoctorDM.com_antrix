import { ContactController } from './contact.controller';
import { Module } from '@nestjs/common';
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
  controllers: [
    ContactController,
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
