'use client';

import { Button } from '@doctordm/ui';
import { Cookie } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import {
  type ConsentChoice,
  onConsentSettingsOpened,
  openConsentSettings,
  saveConsent,
  useConsent,
} from '@/lib/consent';

/**
 * Cookie banner. Nothing optional loads until the visitor chooses: "Reject" is as easy as
 * "Accept", and each purpose can be chosen on its own (DPDP Act 2023: free, specific, informed
 * consent that is as easy to withdraw as to give).
 */
export function CookieConsent({ advertising = false }: { advertising?: boolean }) {
  const consent = useConsent();
  const [open, setOpen] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const [choice, setChoice] = useState<ConsentChoice>({
    analytics: false,
    recordings: false,
    advertising: false,
  });
  const titleId = useId();

  useEffect(
    () =>
      onConsentSettingsOpened(() => {
        setOpen(true);
        setDetailed(true);
      }),
    [],
  );

  useEffect(() => {
    if (consent)
      setChoice({
        analytics: consent.analytics,
        recordings: consent.recordings,
        advertising: consent.advertising,
      });
  }, [consent]);

  // Server render, or already decided and not reopened: show nothing.
  if (consent === undefined || (consent !== null && !open)) return null;

  function decide(c: ConsentChoice) {
    saveConsent(c);
    setOpen(false);
    setDetailed(false);
  }

  return (
    <section
      role="region"
      aria-labelledby={titleId}
      data-clarity-mask="True"
      className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4"
    >
      <div className="mx-auto max-w-3xl rounded-2xl border bg-background p-5 shadow-2xl sm:p-6">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-semibold text-secondary">
              Cookies on DoctorDM
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              We use essential cookies to keep you signed in and the site secure. With your
              permission we also use Google Analytics to count visits and Microsoft Clarity to see
              how pages are used, so we can improve DoctorDM.
              {advertising
                ? ' On our pages for doctors and clinics only, the Meta Pixel helps us show DoctorDM ads to healthcare professionals. Patient search and profile pages never use it.'
                : ' We never use them for advertising.'}{' '}
              Account and staff pages are never measured. You can change your choice at any time
              from &ldquo;Cookie settings&rdquo; at the bottom of every page.{' '}
              <Link href="/privacy/" className="text-primary underline-offset-2 hover:underline">
                Privacy
              </Link>
            </p>

            {detailed && (
              <fieldset className="mt-4 space-y-3">
                <legend className="sr-only">Choose cookies</legend>
                <Option
                  label="Essential"
                  description="Sign-in, security and remembering this choice. Always on."
                  checked
                  disabled
                />
                <Option
                  label="Analytics (Google Analytics)"
                  description="Counts visits and searches, without your name or contact details."
                  checked={choice.analytics}
                  onChange={(v) => setChoice((c) => ({ ...c, analytics: v }))}
                />
                <Option
                  label="Session recordings (Microsoft Clarity)"
                  description="Records clicks and scrolling with all text hidden, to find confusing pages."
                  checked={choice.recordings}
                  onChange={(v) => setChoice((c) => ({ ...c, recordings: v }))}
                />
                {advertising && (
                  <Option
                    label="Advertising (Meta Pixel)"
                    description="Only on pages for doctors and clinics: tells Meta (Facebook, Instagram) that you visited, so we can measure and show our ads to professionals."
                    checked={choice.advertising}
                    onChange={(v) => setChoice((c) => ({ ...c, advertising: v }))}
                  />
                )}
              </fieldset>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => decide({ analytics: true, recordings: true, advertising })}
              >
                Accept all
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => decide({ analytics: false, recordings: false, advertising: false })}
              >
                Reject all
              </Button>
              {detailed ? (
                <Button size="sm" variant="outline" onClick={() => decide(choice)}>
                  Save my choices
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setDetailed(true)}>
                  Choose
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Option({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[var(--primary)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <label htmlFor={id} className="text-sm">
        <span className="font-medium text-secondary">{label}</span>
        <span className="block text-muted-foreground">{description}</span>
      </label>
    </div>
  );
}

/** Footer link that reopens the banner so the visitor can change or withdraw consent. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openConsentSettings} className={className}>
      Cookie settings
    </button>
  );
}
