import { Card } from '@doctordm/ui';
import { CheckCircle2, Circle, Rocket } from 'lucide-react';

export type OnboardingInput = {
  professionalTitle: string | null;
  about: string | null;
  registrations: { lastCheck: { result: string } | null }[];
  qualifications: unknown[];
  affiliations: { consultationHours: unknown }[];
};

export type OnboardingStep = { label: string; done: boolean; href: string };

/** The getting-started steps after approval, in the order a new doctor should do them. */
export function onboardingSteps(d: OnboardingInput): OnboardingStep[] {
  const hasPractice = d.affiliations.length > 0;
  return [
    { label: 'Create your account and verify your email', done: true, href: '#overview' },
    {
      label: 'Registration checked against the council register',
      done: d.registrations.some((r) => r.lastCheck?.result === 'CONFIRMED'),
      href: '#verification',
    },
    {
      label: 'Add a professional title, like "Consultant Cardiologist"',
      done: Boolean(d.professionalTitle),
      href: '#profile',
    },
    {
      label: 'Write a short introduction about your practice',
      done: Boolean(d.about),
      href: '#profile',
    },
    {
      label: 'Add your qualifications',
      done: d.qualifications.length > 0,
      href: '#corrections',
    },
    {
      label: 'Add the hospital or clinic where you practise',
      done: hasPractice,
      href: '#practice',
    },
    {
      label: 'Add consultation hours for each place you practise',
      done: hasPractice && d.affiliations.every((a) => Boolean(a.consultationHours)),
      href: '#practice',
    },
  ];
}

export function onboardingPercent(steps: OnboardingStep[]) {
  return Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
}

export function OnboardingChecklist({ steps }: { steps: OnboardingStep[] }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const percent = onboardingPercent(steps);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Rocket className="size-4 text-primary" aria-hidden /> Get your profile ready for patients
        </h2>
        <span className="text-sm text-muted-foreground">
          {done} of {steps.length} done
        </span>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Profile setup progress"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <ol className="mt-4 space-y-2 text-sm">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-2.5">
            {s.done ? (
              <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Done" />
            ) : (
              <Circle className="size-4 shrink-0 text-muted-foreground" aria-label="To do" />
            )}
            {s.done ? (
              <span className="text-muted-foreground line-through decoration-border">
                {s.label}
              </span>
            ) : (
              <a href={s.href} className="font-medium text-primary hover:underline">
                {s.label}
              </a>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
