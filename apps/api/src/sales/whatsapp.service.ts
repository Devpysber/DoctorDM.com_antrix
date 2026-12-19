import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { WhatsAppLeadInput } from '@doctordm/validation';
import { loadEnv } from '../common/config/env';
import { PrismaService } from '../prisma/prisma.service';
import { newRefCode, upsertPatientContact } from './contacts';
import type { ListingRef } from './prospects.service';
import { SalesHooksService } from './sales-hooks.service';
import { SalesSettingsService } from './sales-settings.service';
import { whatsappProvider } from './whatsapp.provider';

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;
/** At most this many WhatsApp leads per number per day (the number is not verified). */
const MAX_PER_DAY = 5;
const REF = /\bDDM-[2-9A-HJ-NP-Z]{6}\b/;

type InboundMessage = { from?: string; type?: string; text?: { body?: string } };
type InboundContact = { wa_id?: string; profile?: { name?: string } };
type WebhookBody = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: { contacts?: InboundContact[]; messages?: InboundMessage[] };
    }[];
  }[];
};

/**
 * Site-wide WhatsApp button. Before WhatsApp opens, the visitor leaves a name and mobile:
 * that creates (or updates) their patient contact and a lead, tied to the listing they were
 * looking at when there is one. The chat then opens with a message that quotes the listing and
 * a reference code, so staff can match the conversation to the lead.
 */
/** The pages for doctors and clinics (ads land here): the chat is about listing, not care. */
export function isProfessionalPage(pagePath: string | null | undefined): boolean {
  return /^\/(professionals|institutions|institution-registration|claim-profile)(\/|$)/.test(
    pagePath ?? '',
  );
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SalesSettingsService,
    private readonly hooks: SalesHooksService,
  ) {}

  async submit(input: WhatsAppLeadInput) {
    const number = (await this.settings.get()).whatsappNumber;
    if (!number) throw new ServiceUnavailableException('WhatsApp chat is not available right now.');
    // Honeypot filled: answer as if it worked so bots learn nothing.
    if (input.website)
      return {
        status: 'received' as const,
        ref: newRefCode(),
        url: whatsappProvider().chatLink(number, 'Hi DoctorDM'),
      };

    const db = this.prisma.db;
    let ref: ListingRef | null = null;
    let listingName: string | null = null;
    let listingUrl: string | null = null;
    const origin = (loadEnv().SITE_URL ?? loadEnv().WEB_ORIGIN).replace(/\/+$/, '');
    if (input.subjectType && input.slug) {
      if (input.subjectType === 'institution') {
        const i = await db.institution.findFirst({
          where: { slug: input.slug, ...PUBLIC },
          select: { id: true, name: true, type: true, slug: true },
        });
        if (!i) throw new NotFoundException('Listing not found.');
        ref = { kind: 'institution', id: i.id };
        listingName = i.name;
        listingUrl = `${origin}/${i.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${i.slug}/`;
      } else {
        const p = await db.professional.findFirst({
          where: { slug: input.slug, ...PUBLIC },
          select: { id: true, fullName: true, slug: true },
        });
        if (!p) throw new NotFoundException('Listing not found.');
        ref = { kind: 'professional', id: p.id };
        listingName = p.fullName;
        listingUrl = `${origin}/professional/${p.slug}/`;
      }
    }

    const today = await db.lead.count({
      where: {
        patientPhone: input.phone,
        source: 'WHATSAPP',
        createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (today >= MAX_PER_DAY)
      throw new HttpException(
        'You have already contacted us several times today. Please continue in WhatsApp.',
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const refCode = await db.$transaction(async (tx) => {
      const contact = await upsertPatientContact(tx, {
        phone: input.phone,
        name: input.name,
        email: input.email,
        source: 'WHATSAPP',
      });
      for (let attempt = 0; ; attempt++) {
        const code = newRefCode();
        const clash = await tx.lead.findUnique({ where: { refCode: code }, select: { id: true } });
        if (clash && attempt < 5) continue;
        await tx.lead.create({
          data: {
            ...(ref?.kind === 'institution' ? { institutionId: ref.id } : {}),
            ...(ref?.kind === 'professional' ? { professionalId: ref.id } : {}),
            source: 'WHATSAPP',
            contactId: contact.id,
            refCode: code,
            pagePath: input.pagePath ?? null,
            patientName: input.name,
            patientPhone: input.phone,
            need: input.need ?? null,
            consentAt: new Date(),
          },
        });
        return code;
      }
    });
    await this.hooks.onPatientLead(ref, 'WHATSAPP', { notifyManagers: true });

    const name = listingName?.replace(/^\[SAMPLE\]\s*/, '');
    const text = [
      `Hi DoctorDM, I'm ${input.name}.`,
      name
        ? `I'd like help with ${name}: ${listingUrl}`
        : isProfessionalPage(input.pagePath)
          ? `I'm a doctor / clinic and would like help with my free DoctorDM profile.`
          : `I need help finding healthcare.`,
      input.need ? input.need : null,
      `(Ref ${refCode})`,
    ]
      .filter(Boolean)
      .join('\n');
    return {
      status: 'received' as const,
      ref: refCode,
      url: whatsappProvider().chatLink(number, text),
    };
  }

  // ── Official API webhook (inactive until WHATSAPP_* variables are set) ─────────

  verifyWebhook(
    mode: string | undefined,
    token: string | undefined,
    challenge: string | undefined,
  ) {
    const expected = loadEnv().WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    if (!expected || mode !== 'subscribe' || token !== expected || !challenge)
      throw new NotFoundException();
    return challenge;
  }

  /**
   * Messages patients send to the official number become leads (with their contact), unless
   * the message quotes the reference of a lead the website already created.
   */
  async receive(body: WebhookBody) {
    if (body.object !== 'whatsapp_business_account') return { received: 0 };
    let received = 0;
    for (const entry of body.entry ?? [])
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') continue;
        const names = new Map(
          (change.value?.contacts ?? []).map((c) => [c.wa_id, c.profile?.name?.trim()]),
        );
        for (const m of change.value?.messages ?? []) {
          const digits = m.from ?? '';
          if (!/^91[6-9]\d{9}$/.test(digits)) continue;
          const phone = `+${digits}`;
          const text = m.type === 'text' ? (m.text?.body ?? '').trim() : '';
          const quoted = REF.exec(text)?.[0];
          if (quoted && (await this.prisma.db.lead.findUnique({ where: { refCode: quoted } })))
            continue;
          const recent = await this.prisma.db.lead.count({
            where: {
              patientPhone: phone,
              source: 'WHATSAPP',
              createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            },
          });
          if (recent >= MAX_PER_DAY) continue;
          const rawName = names.get(digits) ?? '';
          const name = rawName.length >= 2 ? rawName.slice(0, 120) : 'WhatsApp user';
          await this.prisma.db.$transaction(async (tx) => {
            const contact = await upsertPatientContact(tx, { phone, name, source: 'WHATSAPP' });
            await tx.lead.create({
              data: {
                source: 'WHATSAPP',
                contactId: contact.id,
                refCode: newRefCode(),
                patientName: name,
                patientPhone: phone,
                need: text ? text.slice(0, 300) : null,
                consentAt: new Date(),
              },
            });
          });
          received++;
        }
      }
    if (received) this.logger.log(`WhatsApp webhook: ${received} new lead(s)`);
    return { received };
  }
}
