import { Module } from '@nestjs/common';
import { SeoAdminController } from './seo.controller';
import { SeoService } from './seo.service';

@Module({
  controllers: [SeoAdminController],
  providers: [SeoService],
  exports: [SeoService],
})
export class SeoModule {}
