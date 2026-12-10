/**
 * Automated emails to listings. Each sequence is a list of steps with a delay before each
 * step. Content is factual (counts DoctorDM measured) and every email carries an unsubscribe
 * link. Sequences are off until a manager switches them on in Sales settings, and a daily cap
 * limits volume. Nothing here is a paid ranking or a promise about search position (rule 4).
 */
export type SequenceCode = 'CLAIM_INVITE' | 'MONTHLY_RESULTS';

export type EmailFacts = {
  listingName: string;
  profileUrl: string;
  claimUrl: string;
  unsubscribeUrl: string;
  views30: number;
  views90: number;
  leads30: number;
  leadsAll: number;
  whatsappClicks30: number;
};

type Step = {
  delayDays: number;
  build: (f: EmailFacts) => { subject: string; text: string } | null;
};

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const footer = (f: EmailFacts) =>
  `\n\n—\nDoctorDM, a healthcare information directory by Psyber Technologies.\nYou receive this because ${f.listingName} is listed on DoctorDM. Stop these emails: ${f.unsubscribeUrl}`;

export const SEQUENCES: Record<
  SequenceCode,
  { label: string; repeatEveryDays?: number; steps: Step[] }
> = {
  CLAIM_INVITE: {
    label: 'Claim invitation (unclaimed listings with patient enquiries)',
    steps: [
      {
        delayDays: 0,
        build: (f) => ({
          subject: `${n(f.leadsAll, 'patient')} asked about ${f.listingName} on DoctorDM`,
          text: `Hello,\n\n${n(f.leadsAll, 'patient')} asked to be contacted by ${f.listingName} through DoctorDM${f.views90 ? `, and your profile was viewed ${n(f.views90, 'time')} in the last 90 days` : ''}.\n\nClaim your free profile to see these requests, reply to patients and keep your details correct:\n${f.claimUrl}\n\nYour public profile: ${f.profileUrl}${footer(f)}`,
        }),
      },
      {
        delayDays: 3,
        build: (f) => ({
          subject: `Patients are waiting to hear from ${f.listingName}`,
          text: `Hello,\n\nA reminder that patients have asked about ${f.listingName} on DoctorDM (${n(f.leadsAll, 'request')} so far). Claiming your profile is free and takes a few minutes:\n${f.claimUrl}${footer(f)}`,
        }),
      },
      {
        delayDays: 7,
        build: (f) => ({
          subject: `Last reminder: claim ${f.listingName} on DoctorDM`,
          text: `Hello,\n\nThis is our last reminder. ${f.listingName}'s DoctorDM profile is unclaimed${f.leadsAll ? ` and has ${n(f.leadsAll, 'patient request')}` : ''}. Claim it here:\n${f.claimUrl}\n\nIf you would rather not hear from us, use the link below.${footer(f)}`,
        }),
      },
    ],
  },
  MONTHLY_RESULTS: {
    label: 'Monthly results report (claimed listings)',
    repeatEveryDays: 30,
    steps: [
      {
        delayDays: 0,
        // Nothing to report: skip this month rather than send an empty email.
        build: (f) =>
          f.views30 + f.leads30 + f.whatsappClicks30 === 0
            ? null
            : {
                subject: `Your DoctorDM results: ${n(f.views30, 'profile view')}, ${n(f.leads30, 'patient enquiry', 'patient enquiries')}`,
                text: `Hello,\n\nHere is what DoctorDM did for ${f.listingName} in the last 30 days:\n\n• Profile views: ${f.views30}\n• WhatsApp clicks: ${f.whatsappClicks30}\n• Patient enquiries: ${f.leads30}\n\nSee your enquiries and keep your profile up to date in your dashboard. Your public profile: ${f.profileUrl}${footer(f)}`,
              },
      },
    ],
  },
};
