import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { AutomationsService } from './automations.service';
import { DashboardService } from './dashboard.service';
import { ProspectsService } from './prospects.service';
import { SalesController, SalesManageController, SalesPublicController } from './sales.controller';
import { SalesHooksService } from './sales-hooks.service';
import { SalesSettingsService } from './sales-settings.service';
import { TeamService } from './team.service';
import { TrafficService } from './traffic.service';
import { WhatsAppService } from './whatsapp.service';

/** WhatsApp leads, traffic counts and DoctorDM's own sales CRM. */
@Module({
  controllers: [SalesPublicController, SalesController, SalesManageController],
  providers: [
    AiService,
    AutomationsService,
    DashboardService,
    ProspectsService,
    SalesHooksService,
    SalesSettingsService,
    TeamService,
    TrafficService,
    WhatsAppService,
  ],
  exports: [SalesHooksService],
})
export class SalesModule {}
