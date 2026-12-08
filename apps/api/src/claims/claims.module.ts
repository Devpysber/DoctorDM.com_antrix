import { Module } from '@nestjs/common';
import { SeoModule } from '../seo/seo.module';
import { PrivateStorageService } from '../storage/private-storage.service';
import { ClaimsAdminController, ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';

@Module({
  imports: [SeoModule],
  controllers: [ClaimsController, ClaimsAdminController],
  providers: [ClaimsService, PrivateStorageService],
})
export class ClaimsModule {}
