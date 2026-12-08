import { Module } from '@nestjs/common';
import { PrivateStorageService } from '../storage/private-storage.service';
import { ClaimsAdminController, ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';

@Module({
  controllers: [ClaimsController, ClaimsAdminController],
  providers: [ClaimsService, PrivateStorageService],
})
export class ClaimsModule {}
