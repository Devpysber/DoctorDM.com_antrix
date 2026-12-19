'use client';

import { Button, Card } from '@doctordm/ui';
import type { SeoSettings } from '@doctordm/validation';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { api, ApiError, fieldErrors as issuesOf } from '@/lib/client-api';

type Loaded = {
  settings: SeoSettings;
  updatedAt: string | null;
  siteUrl: string | null;
  indexNow: {
    lastSubmittedAt: string | null;
    lastResult: { submitted: number; statuses: number[]; error?: string } | null;
  };
};

function ExternalButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-secondary hover:border-primary/40 hover:text-primary"
    >
      {children} <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[var(--primary)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block text-sm font-semibold text-secondary">{label}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

function Section({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{intro}</p>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

/** Search integrations (PRD 21, 22): search console verification, analytics and indexing. */
export default function SeoSettingsPage() {
  const router = useRouter();
  const [data, setData] = useState<Loaded | null>(null);
  const [form, setForm] = useState<SeoSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Loaded>('/admin/seo/settings')
      .then((d) => {
        setData(d);
        setForm(d.settings);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/seo/');
        else setError(err instanceof ApiError ? err.message : 'Could not load settings.');
      });
  }, [router]);

  const set = <K extends keyof SeoSettings>(k: K, v: SeoSettings[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(e: FormEvent, section: string) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    setFieldErrors({});
    try {
      const d = await api<Loaded>('/admin/seo/settings', { method: 'PUT', json: form });
      setData(d);
      setForm(d.settings);
      setSaved(section);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save.');
      setFieldErrors(issuesOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitNow() {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const r = await api<{ siteUrl: string | null; result: Loaded['indexNow']['lastResult'] }>(
        '/admin/seo/indexnow',
        { method: 'POST', json: {} },
      );
      if (!r.siteUrl) setError('SITE_URL is not set on the server, so nothing was submitted.');
      else if (r.result?.error) setError(`IndexNow could not be reached: ${r.result.error}`);
      else setSaved(`indexnow:${r.result?.submitted ?? 0}`);
      const d = await api<Loaded>('/admin/seo/settings');
      setData(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit.');
    } finally {
      setBusy(false);
    }
  }

  const SavedNote = ({ section }: { section: string }) =>
    saved === section ? (
      <span role="status" className="inline-flex items-center gap-1 text-sm text-green-700">
        <CheckCircle2 className="h-4 w-4" /> Saved. Live on the site within a minute.
      </span>
    ) : null;

  if (!form || !data)
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Search integrations</h1>
        <FormError message={error} />
        {!error && <p className="text-muted-foreground">Loading…</p>}
      </div>
    );

  const site = data.siteUrl ?? 'your site';
  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Search integrations</h1>
        <p className="mt-2 text-muted-foreground">
          Connect Google Search Console and Bing Webmaster Tools so doctor, clinic and hospital
          profiles get discovered and indexed quickly, and see how people find DoctorDM.
        </p>
      </div>
      <FormError message={error} />

      <div className="grid gap-6 md:grid-cols-2">
        <Section
          title="Google Search Console"
          intro={`Add ${site} as a property, verify it with the meta tag below, then submit ${data.siteUrl ? `${data.siteUrl}/sitemap.xml` : 'the sitemap'}.`}
        >
          <ExternalButton href="https://search.google.com/search-console">
            Open Search Console
          </ExternalButton>
        </Section>
        <Section
          title="Bing Webmaster Tools"
          intro="Bing also powers ChatGPT search and Copilot answers. Add the site (or import it from Search Console) and paste the verification code below."
        >
          <ExternalButton href="https://www.bing.com/webmasters">
            Open Bing Webmaster Tools
          </ExternalButton>
        </Section>
      </div>

      <form onSubmit={(e) => save(e, 'verification')}>
        <Section
          title="1. Site verification"
          intro={
            <>
              Paste the code or the whole <code>&lt;meta&gt;</code> tag each console gives you. It
              is added to every page&apos;s head automatically.
            </>
          }
        >
          <div className="grid gap-4 md:grid-cols-3">
            <Field
              label="Google (google-site-verification)"
              error={fieldErrors.googleSiteVerification}
            >
              <TextInput
                value={form.googleSiteVerification}
                onChange={(e) => set('googleSiteVerification', e.target.value)}
                placeholder='<meta name="google-site-verification" content="…">'
              />
            </Field>
            <Field label="Bing (msvalidate.01)" error={fieldErrors.bingSiteVerification}>
              <TextInput
                value={form.bingSiteVerification}
                onChange={(e) => set('bingSiteVerification', e.target.value)}
                placeholder='<meta name="msvalidate.01" content="…">'
              />
            </Field>
            <Field label="Yandex (optional)" error={fieldErrors.yandexVerification}>
              <TextInput
                value={form.yandexVerification}
                onChange={(e) => set('yandexVerification', e.target.value)}
                placeholder='<meta name="yandex-verification" content="…">'
              />
            </Field>
          </div>
          <div className="mt-5 flex items-center gap-4">
            <Button type="submit" disabled={busy}>
              Save verification codes
            </Button>
            <SavedNote section="verification" />
          </div>
        </Section>
      </form>

      <form onSubmit={(e) => save(e, 'analytics')}>
        <Section
          title="2. Analytics"
          intro="Page views, profile views, sign-ups and claims are sent to Google Analytics. Account, claim and staff pages are never reported, and no form contents or registration numbers are ever sent."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Google Analytics 4 Measurement ID"
              hint="Admin → Data streams → your web stream. Looks like G-ABC123XYZ."
              error={fieldErrors.ga4MeasurementId}
            >
              <TextInput
                value={form.ga4MeasurementId}
                onChange={(e) => set('ga4MeasurementId', e.target.value)}
                placeholder="G-XXXXXXXXXX"
              />
            </Field>
            <Field
              label="Microsoft Clarity project ID"
              hint="Free heatmaps and session recordings. Settings → Overview → Project ID."
              error={fieldErrors.clarityProjectId}
            >
              <TextInput
                value={form.clarityProjectId}
                onChange={(e) => set('clarityProjectId', e.target.value)}
                placeholder="abc123xyz0"
              />
            </Field>
            <Field
              label="Meta Pixel ID (ads to doctors and clinics)"
              hint="Meta Events Manager → Data sources → your pixel. Digits only. Runs only on the For doctors, For clinics, claim and sign-up pages, and only for visitors who allow Advertising cookies. Leave empty to switch it off."
              error={fieldErrors.metaPixelId}
            >
              <TextInput
                value={form.metaPixelId}
                onChange={(e) => set('metaPixelId', e.target.value)}
                inputMode="numeric"
                placeholder="123456789012345"
              />
            </Field>
          </div>
          <div className="mt-5 flex items-center gap-4">
            <Button type="submit" disabled={busy}>
              Save analytics
            </Button>
            <SavedNote section="analytics" />
          </div>
        </Section>
      </form>

      <form onSubmit={(e) => save(e, 'indexing')}>
        <Section
          title="3. Indexing and AI search"
          intro="How search engines and AI assistants find new and updated profiles."
        >
          <div className="space-y-4">
            <Toggle
              checked={form.indexNowEnabled}
              onChange={(v) => set('indexNowEnabled', v)}
              label="Ping IndexNow when profiles go live or change"
              description="Bing, Yandex, Seznam and Naver are told the moment a profile is published, imported or verified, instead of waiting for a crawl. Google reads the sitemap's last-modified dates instead."
            />
            <Toggle
              checked={form.aiCrawlersAllowed}
              onChange={(v) => set('aiCrawlersAllowed', v)}
              label="Allow AI crawlers"
              description="Lets GPTBot, OAI-SearchBot, PerplexityBot, Google-Extended, ClaudeBot and similar bots read public pages in robots.txt, so ChatGPT, Perplexity, Gemini and Claude can cite DoctorDM. Account, claim and staff pages stay blocked either way."
            />
          </div>
          <div className="mt-5 flex items-center gap-4">
            <Button type="submit" disabled={busy}>
              Save indexing settings
            </Button>
            <SavedNote section="indexing" />
          </div>

          <div className="mt-6 rounded-lg border border-border bg-muted/40 p-4 text-sm">
            <p className="font-semibold text-secondary">IndexNow status</p>
            <p className="mt-1 text-muted-foreground">
              {data.siteUrl
                ? `Site: ${data.siteUrl}. `
                : 'SITE_URL is not set on the server, so nothing is submitted. '}
              {data.indexNow.lastSubmittedAt
                ? `Last full submission: ${new Date(data.indexNow.lastSubmittedAt).toLocaleString('en-IN')}.`
                : 'No full submission yet.'}{' '}
              {data.indexNow.lastResult &&
                (data.indexNow.lastResult.error
                  ? `Last attempt failed: ${data.indexNow.lastResult.error}`
                  : `Last attempt sent ${data.indexNow.lastResult.submitted} URLs (HTTP ${data.indexNow.lastResult.statuses.join(', ') || '—'}).`)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" disabled={busy} onClick={submitNow}>
                Submit changed pages now
              </Button>
              {saved?.startsWith('indexnow:') && (
                <span role="status" className="text-sm text-green-700">
                  Submitted {saved.split(':')[1]} URLs.
                </span>
              )}
            </div>
            <p className="mt-3 text-muted-foreground">
              Public files:{' '}
              {['/sitemap.xml', '/robots.txt', '/llms.txt', '/llms-full.txt'].map((f, i) => (
                <span key={f}>
                  {i > 0 && ' · '}
                  <a
                    href={f}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {f}
                  </a>
                </span>
              ))}
            </p>
          </div>
        </Section>
      </form>
    </div>
  );
}
