'use client';

import { Button, Card } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';

type Settings = {
  enabled: boolean;
  professionalMilestones: { count: number; proMonths: number }[];
  patientPointsPerReferral: number;
  tiers: { count: number; name: string }[];
  leaderboardEnabled: boolean;
  autoGrantRewards: boolean;
  maxQualifiedPerDay: number;
  maxSignupsPerIpPerDay: number;
  messages: { doctor: string; clinic: string; patient: string };
};

const num = (v: string) => (v === '' ? 0 : Number(v));

export default function ReferralSettingsPage() {
  const router = useRouter();
  const [s, setS] = useState<Settings | null>(null);
  const [defaults, setDefaults] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<{ settings: Settings; defaults: Settings }>('/admin/referrals/settings')
      .then((r) => {
        setS(r.settings);
        setDefaults(r.defaults);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/login/?next=/admin/referrals/settings/');
        else setError(e instanceof ApiError ? e.message : 'Could not load settings.');
      });
  }, [router]);

  async function save() {
    if (!s) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const r = await api<{ settings: Settings }>('/admin/referrals/settings', {
        method: 'PUT',
        json: s,
      });
      setS(r.settings);
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  if (!s)
    return error ? <FormError message={error} /> : <Card className="h-64 animate-pulse bg-muted" />;
  const set = (patch: Partial<Settings>) => {
    setSaved(false);
    setS({ ...s, ...patch });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Referral programme</h1>
          <p className="mt-1 max-w-3xl text-muted-foreground">
            Rewards stay non-cash. Doctors, clinics and hospitals earn only for verified colleagues
            (never for patients, under NMC rules); patient points have no cash value and are never
            tied to booking or buying care. Nothing here changes search order.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/referrals/">All referrals</Link>
        </Button>
      </div>

      <Card className="space-y-3 p-6">
        <h2 className="text-lg font-semibold">On and off</h2>
        <Toggle
          label="Invite programme is running"
          checked={s.enabled}
          onChange={(v) => set({ enabled: v })}
        />
        <Toggle
          label="Show the monthly leaderboard to members"
          checked={s.leaderboardEnabled}
          onChange={(v) => set({ leaderboardEnabled: v })}
        />
        <Toggle
          label="Switch Pro months on without a staff check (not recommended)"
          checked={s.autoGrantRewards}
          onChange={(v) => set({ autoGrantRewards: v })}
        />
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Rewards for doctors, clinics and hospitals</h2>
        <p className="text-sm text-muted-foreground">
          Free Pro months when they reach a number of verified colleagues. Use 0 months for a
          badge-only milestone.
        </p>
        {s.professionalMilestones.map((m, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3">
            <Field label="Verified colleagues">
              <TextInput
                type="number"
                min={1}
                value={m.count}
                onChange={(e) =>
                  set({
                    professionalMilestones: s.professionalMilestones.map((x, j) =>
                      j === i ? { ...x, count: num(e.target.value) } : x,
                    ),
                  })
                }
              />
            </Field>
            <Field label="Free Pro months">
              <TextInput
                type="number"
                min={0}
                max={24}
                value={m.proMonths}
                onChange={(e) =>
                  set({
                    professionalMilestones: s.professionalMilestones.map((x, j) =>
                      j === i ? { ...x, proMonths: num(e.target.value) } : x,
                    ),
                  })
                }
              />
            </Field>
            <Button
              variant="ghost"
              onClick={() =>
                set({ professionalMilestones: s.professionalMilestones.filter((_, j) => j !== i) })
              }
            >
              Remove
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            set({
              professionalMilestones: [
                ...s.professionalMilestones,
                { count: (s.professionalMilestones.at(-1)?.count ?? 0) + 5, proMonths: 1 },
              ],
            })
          }
        >
          Add milestone
        </Button>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Members (patients)</h2>
        <Field label="Points per verified friend (no cash value)">
          <TextInput
            type="number"
            min={0}
            value={s.patientPointsPerReferral}
            onChange={(e) => set({ patientPointsPerReferral: num(e.target.value) })}
          />
        </Field>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Ranks (badges for everyone)</h2>
        {s.tiers.map((t, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3">
            <Field label="Name">
              <TextInput
                value={t.name}
                maxLength={30}
                onChange={(e) =>
                  set({
                    tiers: s.tiers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                  })
                }
              />
            </Field>
            <Field label="Verified invites">
              <TextInput
                type="number"
                min={1}
                value={t.count}
                onChange={(e) =>
                  set({
                    tiers: s.tiers.map((x, j) =>
                      j === i ? { ...x, count: num(e.target.value) } : x,
                    ),
                  })
                }
              />
            </Field>
            <Button
              variant="ghost"
              onClick={() => set({ tiers: s.tiers.filter((_, j) => j !== i) })}
            >
              Remove
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            set({
              tiers: [...s.tiers, { count: (s.tiers.at(-1)?.count ?? 0) + 5, name: 'New rank' }],
            })
          }
        >
          Add rank
        </Button>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Anti-abuse limits</h2>
        <p className="text-sm text-muted-foreground">
          Invites over these limits wait in “Needs a check” instead of counting straight away.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Verified invites per member per day">
            <TextInput
              type="number"
              min={1}
              value={s.maxQualifiedPerDay}
              onChange={(e) => set({ maxQualifiedPerDay: num(e.target.value) })}
            />
          </Field>
          <Field label="Sign-ups per network per invite link per day">
            <TextInput
              type="number"
              min={1}
              value={s.maxSignupsPerIpPerDay}
              onChange={(e) => set({ maxSignupsPerIpPerDay: num(e.target.value) })}
            />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Prewritten messages</h2>
        <p className="text-sm text-muted-foreground">
          Members can edit before sending. Keep {'{link}'} where the invite link goes.
        </p>
        {(
          [
            ['doctor', 'To a doctor'],
            ['clinic', 'To a clinic or hospital'],
            ['patient', 'To a friend'],
          ] as const
        ).map(([k, label]) => (
          <Field key={k} label={label}>
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
              value={s.messages[k]}
              maxLength={600}
              onChange={(e) => set({ messages: { ...s.messages, [k]: e.target.value } })}
            />
          </Field>
        ))}
      </Card>

      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy} onClick={() => void save()}>
          Save programme
        </Button>
        {defaults && (
          <Button variant="outline" disabled={busy} onClick={() => set(defaults)}>
            Back to defaults
          </Button>
        )}
        {saved && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
