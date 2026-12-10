'use client';

import { Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DailyBars } from '@/components/daily-bars';
import { FormError } from '@/components/form';
import { StagePill, Tile } from '@/components/sales-ui';
import { ApiError, api } from '@/lib/client-api';
import { cleanName, publicHref, when } from '@/lib/sales';

type Overview = {
  days: number;
  totals: {
    pageViews: number;
    profileViews: number;
    whatsappClicks: number;
    leads: number;
    callbackLeads: number;
    whatsappLeads: number;
    generalLeads: number;
    leadsOnUnclaimed: number;
    newPatientContacts: number;
    automatedEmails: number;
  };
  traffic: { day: string; views: number }[];
  leadsDaily: { day: string; callback: number; whatsapp: number }[];
  pageTypes: { pageType: string; views: number }[];
  topListings: {
    prospectId: string | null;
    kind: string;
    name: string;
    slug: string;
    type: string | null;
    isClaimed: boolean;
    city: string | null;
    views: number;
    whatsappClicks: number;
    leads: number;
    stage: string | null;
    owner: string | null;
  }[];
  cities: { city: string; leads: number; views: number }[];
  pipeline: { stage: string; count: number }[];
  conversions: { month: string; type: string; n: number }[];
  team: {
    id: string;
    name: string;
    cities: { name: string }[];
    calls7: number;
    connected7: number;
    openProspects: number;
    overdueFollowUps: number;
    conversions30: number;
    lastLoginAt: string | null;
  }[];
};

const PAGE_TYPE: Record<string, string> = {
  home: 'Home page',
  listing: 'Hospital, clinic and doctor profiles',
  search: 'Search and lists',
  location: 'City pages',
  specialty: 'Specialty pages',
  content: 'Health resources and info',
  other: 'Other',
};
// Validated categorical pair (dataviz validator: CVD ΔE 30, contrast ≥ 3:1 on white).
const BLUE = '#3b5bdb';
const ORANGE = '#e8590c';

/** Traffic, what DoctorDM delivered to each listing, the pipeline, conversions and the team. */
export default function SalesDashboard() {
  const router = useRouter();
  const [days, setDays] = useState(30);
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setD(null);
    api<Overview>(`/sales/dashboard?days=${days}`)
      .then(setD)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/sales/');
        else setError(err instanceof ApiError ? err.message : 'Could not load the dashboard.');
      });
  }, [days, router]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Sales dashboard</h1>
          <p className="mt-1 text-muted-foreground">
            Traffic counted by DoctorDM itself (no cookies; bots excluded), patient enquiries, and
            how the sales team is converting listings.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-1">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setDays(n)}
              className={cn(
                'rounded-md px-3 py-1 text-sm font-medium',
                days === n ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>
      <FormError message={error} />
      {!d ? (
        <Card className="h-96 animate-pulse bg-muted" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Tile label="Page views" value={d.totals.pageViews} />
            <Tile label="Profile views" value={d.totals.profileViews} />
            <Tile label="WhatsApp clicks" value={d.totals.whatsappClicks} />
            <Tile
              label="Patient enquiries"
              value={d.totals.leads}
              hint={`${d.totals.whatsappLeads} WhatsApp · ${d.totals.callbackLeads} callback`}
            />
            <Tile label="New patient contacts" value={d.totals.newPatientContacts} />
            <Tile
              label="On unclaimed listings"
              value={d.totals.leadsOnUnclaimed}
              hint="Reasons to call them"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Page views per day</h2>
              <DailyBars
                label="Page views per day"
                data={d.traffic}
                series={[{ key: 'views', label: 'Views', color: BLUE }]}
              />
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Patient enquiries per day</h2>
              <DailyBars
                label="Patient enquiries per day"
                data={d.leadsDaily}
                series={[
                  { key: 'whatsapp', label: 'WhatsApp', color: ORANGE },
                  { key: 'callback', label: 'Callback', color: BLUE },
                ]}
              />
            </Card>
          </div>

          <Card className="overflow-x-auto">
            <div className="p-5 pb-2">
              <h2 className="font-semibold">Results per listing (last {d.days} days)</h2>
              <p className="text-sm text-muted-foreground">
                What DoctorDM delivered to each hospital, clinic and doctor. Use these numbers on
                the call.
              </p>
            </div>
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-y border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Listing</th>
                  <th className="px-4 py-2 text-right">Enquiries</th>
                  <th className="px-4 py-2 text-right">Profile views</th>
                  <th className="px-4 py-2 text-right">WhatsApp clicks</th>
                  <th className="px-4 py-2">Stage</th>
                  <th className="px-4 py-2">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.topListings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No views or enquiries yet in this period.
                    </td>
                  </tr>
                )}
                {d.topListings.map((l) => (
                  <tr key={`${l.kind}:${l.slug}`}>
                    <td className="px-4 py-2.5">
                      {l.prospectId ? (
                        <Link
                          href={`/admin/crm/prospect/?id=${l.prospectId}`}
                          className="font-medium hover:underline"
                        >
                          {cleanName(l.name)}
                        </Link>
                      ) : (
                        <a
                          href={publicHref({ kind: l.kind, slug: l.slug, type: l.type ?? '' })}
                          className="font-medium hover:underline"
                        >
                          {cleanName(l.name)}
                        </a>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {l.city ?? ''} {l.isClaimed ? '· claimed' : '· unclaimed'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{l.leads}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.views}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.whatsappClicks}</td>
                    <td className="px-4 py-2.5">{l.stage && <StagePill stage={l.stage} />}</td>
                    <td className="px-4 py-2.5 text-xs">{l.owner ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="overflow-x-auto">
            <div className="p-5 pb-2">
              <h2 className="font-semibold">Sales team</h2>
              <p className="text-sm text-muted-foreground">
                Calls in the last 7 days; conversions in the last 30.
              </p>
            </div>
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-y border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Person</th>
                  <th className="px-4 py-2">Cities</th>
                  <th className="px-4 py-2 text-right">Calls</th>
                  <th className="px-4 py-2 text-right">Spoke to</th>
                  <th className="px-4 py-2 text-right">Open prospects</th>
                  <th className="px-4 py-2 text-right">Overdue follow-ups</th>
                  <th className="px-4 py-2 text-right">Conversions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.team.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      No one on the sales team yet.{' '}
                      <Link href="/admin/sales/team/" className="text-primary underline">
                        Add people
                      </Link>
                      .
                    </td>
                  </tr>
                )}
                {d.team.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-medium">
                      {m.name}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {m.lastLoginAt ? `Last login ${when(m.lastLoginAt)}` : 'Never logged in'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {m.cities.map((c) => c.name).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.calls7}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.connected7}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{m.openProspects}</td>
                    <td
                      className={cn(
                        'px-4 py-2.5 text-right tabular-nums',
                        m.overdueFollowUps > 0 && 'font-semibold text-amber-700',
                      )}
                    >
                      {m.overdueFollowUps}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {m.conversions30}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Pipeline (all listings)</h2>
              <ul className="space-y-2 text-sm">
                {d.pipeline.map((p) => (
                  <li key={p.stage} className="flex items-center justify-between">
                    <StagePill stage={p.stage} />
                    <span className="tabular-nums">{p.count.toLocaleString('en-IN')}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mt-5 text-sm font-semibold">Conversions by month</h3>
              {d.conversions.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">None yet.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm">
                  {d.conversions.map((c) => (
                    <li key={`${c.month}${c.type}`} className="flex justify-between">
                      <span>
                        {c.month} ·{' '}
                        {c.type === 'CLAIMED'
                          ? 'claimed profile'
                          : c.type === 'PRO'
                            ? 'Pro plan'
                            : 'by sales'}
                      </span>
                      <span className="tabular-nums">{c.n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Cities</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="pb-1">City</th>
                    <th className="pb-1 text-right">Enquiries</th>
                    <th className="pb-1 text-right">Views</th>
                  </tr>
                </thead>
                <tbody>
                  {d.cities.map((c) => (
                    <tr key={c.city}>
                      <td className="py-1">{c.city}</td>
                      <td className="py-1 text-right tabular-nums">{c.leads}</td>
                      <td className="py-1 text-right tabular-nums">{c.views}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {d.cities.length === 0 && (
                <p className="text-sm text-muted-foreground">No data yet.</p>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Where views come from</h2>
              <ul className="space-y-2 text-sm">
                {d.pageTypes.map((p) => (
                  <li key={p.pageType} className="flex justify-between gap-3">
                    <span>{PAGE_TYPE[p.pageType] ?? p.pageType}</span>
                    <span className="tabular-nums">{p.views.toLocaleString('en-IN')}</span>
                  </li>
                ))}
              </ul>
              {d.pageTypes.length === 0 && (
                <p className="text-sm text-muted-foreground">No views counted yet.</p>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                General WhatsApp enquiries (not about one listing): {d.totals.generalLeads}.
                Automated emails sent: {d.totals.automatedEmails}.
              </p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
