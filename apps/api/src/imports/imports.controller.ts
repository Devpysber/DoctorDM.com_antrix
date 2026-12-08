import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  adminListingsQuerySchema,
  googleSheetSchema,
  importAnalyzeSchema,
  importStartSchema,
} from '@doctordm/validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import type { AuthContext } from '../auth/auth.types';
import { CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { IMPORT_MAX_BYTES, ImportsService } from './imports.service';

class AnalyzeDto extends createZodDto(importAnalyzeSchema) {}
class StartDto extends createZodDto(importStartSchema) {}
class SheetDto extends createZodDto(
  googleSheetSchema.extend({ url: googleSheetSchema.shape.url.nullable() }),
) {}
class ListingsQuery extends createZodDto(adminListingsQuerySchema) {}
class RowsQuery extends createZodDto(
  z.object({
    outcome: z
      .enum([
        'CREATED',
        'MATCHED_EXISTING',
        'UPDATED_EXISTING',
        'DUPLICATE_IN_BATCH',
        'SKIPPED',
        'ERROR',
      ])
      .optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
  }),
) {}

const ID = ':id';

/** Admin listing import (PRD 19.9). Staff with listings.import only; enforced here, not in the UI. */
@ApiTags('admin')
@Controller('admin/imports')
@UseGuards(SessionGuard)
@RequirePermissions('listings.import')
export class ImportsAdminController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  list() {
    return this.imports.list();
  }

  @Get('fields')
  fields() {
    return this.imports.fields();
  }

  @Get('template.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="doctordm-import-template.csv"')
  template() {
    return this.imports.template();
  }

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  upload(
    @CurrentAuth() a: AuthContext,
    @UploadedFile() file: { buffer: Buffer; originalname: string; size: number } | undefined,
  ) {
    return this.imports.upload(a, file);
  }

  @Get('sheet')
  async sheet() {
    return { sheet: await this.imports.getSheet() };
  }

  @Put('sheet')
  async saveSheet(@CurrentAuth() a: AuthContext, @Body() body: SheetDto) {
    return { sheet: await this.imports.saveSheet(a, body.url) };
  }

  @Post('sheet/sync')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  syncSheet(@CurrentAuth() a: AuthContext) {
    return this.imports.syncSheet(a);
  }

  @Get(ID)
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.imports.get(id);
  }

  @Get(`${ID}/rows`)
  rows(@Param('id', ParseUUIDPipe) id: string, @Query() q: RowsQuery) {
    return this.imports.rows(id, q.outcome, q.page);
  }

  @Post(`${ID}/analyze`)
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  analyze(@Param('id', ParseUUIDPipe) id: string, @Body() body: AnalyzeDto) {
    return this.imports.analyze(id, body);
  }

  @Post(`${ID}/start`)
  @HttpCode(200)
  start(
    @CurrentAuth() a: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StartDto,
  ) {
    return this.imports.start(a, id, body);
  }

  @Post(`${ID}/resume`)
  @HttpCode(200)
  resume(@CurrentAuth() a: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.imports.resume(a, id);
  }

  @Post(`${ID}/cancel`)
  @HttpCode(200)
  cancel(@CurrentAuth() a: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.imports.cancel(a, id);
  }
}

/** Staff list of every directory record, newest first, for the admin "All listings" page. */
@ApiTags('admin')
@Controller('admin/listings')
@UseGuards(SessionGuard)
@RequirePermissions('listings.import')
export class ListingsAdminController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  list(@Query() q: ListingsQuery) {
    return this.imports.listings(q.q, q.kind, q.page);
  }
}
