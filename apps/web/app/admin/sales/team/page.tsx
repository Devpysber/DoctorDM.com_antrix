'use client';

import { Button, Card } from '@doctordm/ui';
import { Check, Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Field, FormError, Select, TextInput } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';
import { when } from '@/lib/sales';

type Member = {
  id: string;
  email: string;
  name: string;
  lastLoginAt: string | null;
  roles: { code: string; name: string }[];
  cities: { id: string; name: string }[];
};
type City = { id: string; name: string; state: string; prospects: number; coveredBy: string[] };

/** Sales logins, roles and the cities each person works (overlaps allowed). */
export default function SalesTeam() {
  const router = useRouter();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([
      api<Member[]>('/sales/team').then(setTeam),
      api<City[]>('/sales/cities').then(setCities),
    ]).catch((err: unknown) => {
      if (err instanceof ApiError && err.status === 401)
        router.replace('/login/?next=/admin/sales/team/');
      else setError(err instanceof ApiError ? err.message : 'Could not load the team.');
    });
  }, [router]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Team & cities</h1>
        <p className="mt-1 text-muted-foreground">
          Each salesperson sees the listings in their cities, plus any they own. Two people can
          share a city: whoever logs the first call on a listing owns it, and you can reassign it.
        </p>
      </div>
      <FormError message={error} />
      <AddMember onAdded={load} />
      {!team ? (
        <Card className="h-40 animate-pulse bg-muted" />
      ) : team.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">No one on the sales team yet.</Card>
      ) : (
        team.map((m) => <MemberCard key={m.id} m={m} cities={cities} onChanged={load} />)
      )}
    </div>
  );
}

function AddMember({ onAdded }: { onAdded: () => void }) {
  const [form, setForm] = useState({ fullName: '', email: '', role: 'SALES_EXECUTIVE' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{
    email: string;
    created: boolean;
    oneTimePassword: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await api<{ email: string; created: boolean; oneTimePassword: string | null }>(
        '/sales/team',
        {
          method: 'POST',
          json: form,
        },
      );
      setResult(r);
      setForm({ fullName: '', email: '', role: 'SALES_EXECUTIVE' });
      onAdded();
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not add.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Add someone</h2>
      <form
        onSubmit={submit}
        className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_200px_auto] sm:items-end"
      >
        <Field label="Name" error={fields.fullName}>
          <TextInput
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            required
          />
        </Field>
        <Field label="Work email" error={fields.email}>
          <TextInput
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </Field>
        <Field label="Role">
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="SALES_EXECUTIVE">Sales executive</option>
            <option value="SALES_MANAGER">Sales manager (sees all cities)</option>
          </Select>
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? 'Adding…' : 'Add'}
        </Button>
      </form>
      <FormError message={error} />
      {result && (
        <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm">
          {result.created && result.oneTimePassword ? (
            <>
              <p>
                Login created for <strong>{result.email}</strong>. Their one-time password is shown
                only now: share it privately. They log in at /login/ and change it from their
                account page.
              </p>
              <p className="mt-2 flex items-center gap-2">
                <code className="rounded bg-white px-2 py-1 font-mono text-base">
                  {result.oneTimePassword}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(result.oneTimePassword!);
                    setCopied(true);
                  }}
                >
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Copy
                </Button>
              </p>
            </>
          ) : (
            <p>
              <strong>{result.email}</strong> already had a DoctorDM login: they now have sales
              access with their existing password.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function MemberCard({
  m,
  cities,
  onChanged,
}: {
  m: Member;
  cities: City[];
  onChanged: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(m.cities.map((c) => c.id)));
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = useMemo(
    () => selected.size !== m.cities.length || m.cities.some((c) => !selected.has(c.id)),
    [selected, m.cities],
  );
  const shown = cities.filter(
    (c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()),
  );

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api(`/sales/team/${m.id}/cities`, { method: 'PUT', json: { cityIds: [...selected] } });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save cities.');
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (
      !window.confirm(
        `Remove ${m.name} from the sales team? Their open prospects go back to the pool.`,
      )
    )
      return;
    try {
      await api(`/sales/team/${m.id}`, { method: 'DELETE' });
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove.');
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold">{m.name}</p>
          <p className="text-sm text-muted-foreground">
            {m.email} · {m.roles.map((r) => r.name).join(', ')} ·{' '}
            {m.lastLoginAt ? `last login ${when(m.lastLoginAt)}` : 'never logged in'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void remove()}>
          Remove from sales
        </Button>
      </div>
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium">Cities ({selected.size})</p>
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter cities"
            aria-label="Filter cities"
            className="mt-0 h-9 max-w-56"
          />
        </div>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-md border border-border p-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-muted">
              <input
                type="checkbox"
                checked={selected.has(c.id)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(c.id);
                  else next.delete(c.id);
                  setSelected(next);
                }}
              />
              <span className="flex-1">
                {c.name} <span className="text-muted-foreground">({c.prospects})</span>
              </span>
              {c.coveredBy.filter((n) => n !== m.name).length > 0 && (
                <span className="text-xs text-muted-foreground">
                  also {c.coveredBy.filter((n) => n !== m.name).join(', ')}
                </span>
              )}
            </label>
          ))}
        </div>
        <FormError message={error} />
        <div className="mt-3 flex items-center gap-3">
          <Button onClick={() => void save()} disabled={!dirty || busy}>
            Save cities
          </Button>
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
      </div>
    </Card>
  );
}
