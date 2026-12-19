import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CLAIM_DOCUMENT_MAX_BYTES,
  claimDecisionSchema,
  newInstitutionListingSchema,
  newListingApplicationSchema,
  oneTimeCodeSchema,
  startInstitutionClaimSchema,
  startProfessionalClaimSchema,
} from '@doctordm/validation';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import type { AuthContext } from '../auth/auth.types';
import { CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { ClaimsService } from './claims.service';

class StartClaimDto extends createZodDto(startProfessionalClaimSchema) {}
class StartInstitutionClaimDto extends createZodDto(startInstitutionClaimSchema) {}
class NewListingDto extends createZodDto(newListingApplicationSchema) {}
class NewInstitutionListingDto extends createZodDto(newInstitutionListingSchema) {}
class CodeDto extends createZodDto(oneTimeCodeSchema) {}
class DecisionDto extends createZodDto(claimDecisionSchema) {}
class DocumentTypeDto extends createZodDto(
  z.object({
    documentType: z.enum([
      'GOVERNMENT_ID',
      'REGISTRATION_CERTIFICATE',
      'DEGREE_CERTIFICATE',
      'AUTHORISATION_LETTER',
      'INSTITUTION_REGISTRATION',
      'OTHER',
    ]),
  }),
) {}
class ReviewQueueQuery extends createZodDto(
  z.object({
    status: z
      .enum([
        'SUBMITTED',
        'PENDING_CONTACT_VERIFICATION',
        'AWAITING_DOCUMENTS',
        'UNDER_REVIEW',
        'ADDITIONAL_INFORMATION_REQUIRED',
        'APPROVED',
        'REJECTED',
        'WITHDRAWN',
        'SUSPENDED',
      ])
      .optional(),
  }),
) {}

const REF = ':reference';

/** Claimant endpoints (PRD 7.3). Every route needs a session; a claimant sees only their own claims. */
@ApiTags('claims')
@Controller('claims')
@UseGuards(SessionGuard)
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Get('mine')
  mine(@CurrentAuth() a: AuthContext) {
    return this.claims.listForClaimant(a);
  }

  @Post('professional')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  start(@CurrentAuth() a: AuthContext, @Body() body: StartClaimDto) {
    return this.claims.startProfessionalClaim(a, body);
  }

  /** A clinic or hospital claim by an authorised representative (PRD 8.4). */
  @Post('institution')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  startInstitution(@CurrentAuth() a: AuthContext, @Body() body: StartInstitutionClaimDto) {
    return this.claims.startInstitutionClaim(a, body);
  }

  /** Doctor not yet listed: apply for a new listing. Same verification steps as a claim. */
  @Post('new-listing')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  startNewListing(@CurrentAuth() a: AuthContext, @Body() body: NewListingDto) {
    return this.claims.startNewListing(a, body);
  }

  /** Clinic or hospital not yet listed: register it. Same verification steps as a claim. */
  @Post('new-institution-listing')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  startNewInstitutionListing(
    @CurrentAuth() a: AuthContext,
    @Body() body: NewInstitutionListingDto,
  ) {
    return this.claims.startNewInstitutionListing(a, body);
  }

  @Get(REF)
  get(@CurrentAuth() a: AuthContext, @Param('reference') ref: string) {
    return this.claims.getForClaimant(a, ref);
  }

  @Post(`${REF}/contact/verify`)
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyContact(
    @CurrentAuth() a: AuthContext,
    @Param('reference') ref: string,
    @Body() body: CodeDto,
  ) {
    return this.claims.verifyContact(a, ref, body.code);
  }

  @Post(`${REF}/contact/resend`)
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resend(@CurrentAuth() a: AuthContext, @Param('reference') ref: string) {
    await this.claims.resendContactCode(a, ref);
    return { ok: true };
  }

  @Post(`${REF}/documents`)
  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: CLAIM_DOCUMENT_MAX_BYTES, files: 1 } }),
  )
  upload(
    @CurrentAuth() a: AuthContext,
    @Param('reference') ref: string,
    @Body() body: DocumentTypeDto,
    @UploadedFile() file: { buffer: Buffer; originalname: string; size: number } | undefined,
  ) {
    return this.claims.addDocument(a, ref, body.documentType, file);
  }

  @Post(`${REF}/submit`)
  @HttpCode(200)
  submit(@CurrentAuth() a: AuthContext, @Param('reference') ref: string) {
    return this.claims.submitForReview(a, ref);
  }

  @Post(`${REF}/withdraw`)
  @HttpCode(200)
  withdraw(@CurrentAuth() a: AuthContext, @Param('reference') ref: string) {
    return this.claims.withdraw(a, ref);
  }
}

/** Staff review (PRD 7.7, 13.5). Permissions are checked in the API, not only in the UI. */
@ApiTags('admin')
@Controller('admin/claims')
@UseGuards(SessionGuard)
export class ClaimsAdminController {
  constructor(private readonly claims: ClaimsService) {}

  @Get()
  @RequirePermissions('claims.review')
  list(@Query() q: ReviewQueueQuery) {
    return this.claims.listForReview(q.status);
  }

  @Get(REF)
  @RequirePermissions('claims.review')
  get(@Param('reference') ref: string) {
    return this.claims.getForReview(ref);
  }

  @Get(`${REF}/documents/:documentId`)
  @RequirePermissions('claims.documents.read')
  async document(
    @CurrentAuth() a: AuthContext,
    @Param('reference') ref: string,
    @Param('documentId') documentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const doc = await this.claims.openDocument(a, ref, z.uuid().parse(documentId));
    res.set({
      'Content-Type': doc.mimeType,
      'Content-Disposition': `inline; filename="${doc.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    });
    return new StreamableFile(doc.stream);
  }

  @Post(`${REF}/decision`)
  @HttpCode(200)
  @RequirePermissions('claims.review')
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('reference') ref: string,
    @Body() body: DecisionDto,
  ) {
    return this.claims.decide(a, ref, body);
  }
}
