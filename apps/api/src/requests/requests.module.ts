import { Module } from '@nestjs/common';
import { RequestsAdminController, RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

/** Report and privacy requests from the public, with the staff queue that answers them. */
@Module({
  controllers: [RequestsController, RequestsAdminController],
  providers: [RequestsService],
})
export class RequestsModule {}
