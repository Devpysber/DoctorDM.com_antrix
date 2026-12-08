import { Module } from '@nestjs/common';
import { InstitutionsModule } from '../institutions/institutions.module';
import {
  ProfessionalDashboardController,
  ProfileChangesAdminController,
} from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [InstitutionsModule],
  controllers: [ProfessionalDashboardController, ProfileChangesAdminController],
  providers: [ProfilesService],
})
export class ProfilesModule {}
