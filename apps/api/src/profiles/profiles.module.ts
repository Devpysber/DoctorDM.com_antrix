import { Module } from '@nestjs/common';
import {
  ProfessionalDashboardController,
  ProfileChangesAdminController,
} from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  controllers: [ProfessionalDashboardController, ProfileChangesAdminController],
  providers: [ProfilesService],
})
export class ProfilesModule {}
