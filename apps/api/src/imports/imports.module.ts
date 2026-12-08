import { Module } from '@nestjs/common';
import { ImportsAdminController, ListingsAdminController } from './imports.controller';
import { ImportsService } from './imports.service';

@Module({
  controllers: [ImportsAdminController, ListingsAdminController],
  providers: [ImportsService],
})
export class ImportsModule {}
