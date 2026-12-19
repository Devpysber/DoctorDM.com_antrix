import { Injectable, Logger } from '@nestjs/common';
import type { LeadSource, Prisma } from '@doctordm/database';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProspectsService, type ListingRef } from './prospects.service';

/**
 * What happens in the CRM when a patient enquires about a listing (callback or WhatsApp): the
 * listing's prospect gets a system activity and a fresh score, and its salesperson is told.
 * Failures here never fail the patient's request.
 */
@Injectable()
export class SalesHooksService {
  private readonly logger = new Logger(SalesHooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly prospects: ProspectsService,
    private readonly mail: MailService,
  ) {}

  async onPatientLead(
    ref: ListingRef | null,
    source: LeadSource,
    opts: { notifyManagers: boolean },
  ) {
    if (!ref) return;
    try {
      if (opts.notifyManagers) await this.notifyManagers(ref);
      const id = await this.prospects.ensure(ref);
      const p = await this.prisma.db.salesProspect.update({
        where: { id },
        data: {
          activities: {
            create: {
              type: 'SYSTEM',
              note: `New patient enquiry via ${source === 'WHATSAPP' ? 'WhatsApp' : 'Book / Get callback'}`,
              meta: { event: 'patient_lead', source },
            },
          },
        },
        select: {
          stage: true,
          owner: { select: { email: true, deletedAt: true } },
          institution: { select: { name: true } },
          professional: { select: { fullName: true } },
        },
      });
      await this.prospects.rescore([id]);
      if (p.owner && !p.owner.deletedAt && p.stage !== 'DO_NOT_CONTACT') {
        const name = p.institution?.name ?? p.professional?.fullName ?? 'a listing';
        await this.mail.send({
          to: p.owner.email,
          subject: `New patient enquiry for ${name}`,
          text: `A patient just enquired about ${name} on DoctorDM. It is a good moment to call them about their profile.\n\nOpen the prospect: ${loadEnv().WEB_ORIGIN}/admin/crm/prospect/?id=${id}`,
        });
      }
    } catch (e) {
      this.logger.error(`Sales hook failed: ${(e as Error).message}`);
    }
  }

  /**
   * Referral events on a listing (it joined through an invite, or it invites peers): a system
   * activity on its CRM prospect, so sales can see advocates and new sign-ups worth a call about
   * ads and marketing services. Failures never fail the caller.
   */
  async onReferral(ref: ListingRef | null, note: string, meta: Prisma.InputJsonValue) {
    if (!ref) return;
    try {
      const id = await this.prospects.ensure(ref);
      await this.prisma.db.salesActivity.create({
        data: { prospectId: id, type: 'SYSTEM', note: note.slice(0, 2000), meta },
      });
    } catch (e) {
      this.logger.error(`Referral sales hook failed: ${(e as Error).message}`);
    }
  }

  /** Email the listing's managers, if it has any. No patient details in email. */
  private async notifyManagers(s: ListingRef) {
    const where: Prisma.UserWhereInput =
      s.kind === 'professional'
        ? { professionalAccess: { some: { professionalId: s.id, revokedAt: null } } }
        : {
            institutionAccess: {
              some: {
                institutionId: s.id,
                revokedAt: null,
                branchId: null,
                role: { in: ['OWNER', 'ADMIN'] },
              },
            },
          };
    const users = await this.prisma.db.user.findMany({
      where: { ...where, deletedAt: null },
      select: { email: true },
    });
    for (const u of users) {
      await this.mail.send({
        to: u.email,
        subject: 'A patient contacted you through DoctorDM WhatsApp',
        text: `A patient asked about you through DoctorDM's WhatsApp button. See their name and number in your dashboard: ${loadEnv().WEB_ORIGIN}/dashboard/${s.kind}/enquiries/`,
      });
    }
  }
}
