import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const healthSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('doctordm-api'),
  version: z.string(),
  time: z.iso.datetime(),
});
class HealthDto extends createZodDto(healthSchema) {}

@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  @Get()
  @ApiOkResponse({ type: HealthDto, description: 'The API process is running.' })
  check(): z.infer<typeof healthSchema> {
    return {
      status: 'ok',
      service: 'doctordm-api',
      version: process.env.npm_package_version ?? '0.0.0',
      time: new Date().toISOString(),
    };
  }
}
