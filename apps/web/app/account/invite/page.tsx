'use client';

import { shareUrls, type InviteTarget } from '@doctordm/shared';
import { Button, Card, cn } from '@doctordm/ui';
import {
  Award,
  Check,
  Copy,
  Gift,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { inputCls } from '@/components/form';
import { track } from '@/lib/analytics';
import { ApiError, api, getMe } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';

type Tier = { count: number; name: string };
type Summary = {
  enabled: boolean;
  code: string;
  audience: 'PROFESSIONAL' | 'INSTITUTION' | 'PATIENT';
  links: Record<InviteTarget, string>;
  messages: Record<InviteTarget, string>;
  stats: {
    visits: number;
    shares: number;
    signedUp: number;
    qualified: number;
    peersQualified: number;
    held: number;
  };
  countBasis: 'peers' | 'all';
  tier: { current: Tier | null; next: Tier | null; percent: number; remaining: number };
  tiers: Tier[];
  milestones: { count: number; proMonths: number; reached: boolean }[];
  pointsPerReferral: number;
  points: number;
  proMonths: number;
  badges: { key: string; name: string; earned: boolean }[];
  rewards: {
    id: string;
    kind: 'PRO_MONTHS' | 'POINTS';
    amount: number;
    status: string;
    createdAt: string;
  }[];
  recent: {
    id: string;
    name: string;
    status: 'SIGNED_UP' | 'QUALIFIED' | 'HELD' | 'REJECTED';
    audience: string | null;
    createdAt: string;
  }[];
  leaderboardEnabled: boolean;
  leaderboardOptOut: boolean;
};
type Board = {
  enabled: boolean;
  rows: { rank: number; name: string; count: number; isMe: boolean }[];
};
type Channel = 'whatsapp' | 'share' | 'sms' | 'email' | 'copy';

const TARGETS: { key: InviteTarget; label: string }[] = [
  { key: 'doctor', label: 'A doctor' },
  { key: 'clinic', label: 'A clinic or hospital' },
  { key: 'patient', label: 'A friend or family member' },
];

const STATUS: Record<Summary['recent'][number]['status'], { label: string; tone: string }> = {
  SIGNED_UP: { label: 'Joined, not verified yet', tone: 'bg-amber-100 text-amber-800' },
  QUALIFIED: { label: 'Verified', tone: 'bg-emerald-100 text-emerald-800' },
  HELD: { label: 'Being checked', tone: 'bg-slate-100 text-slate-700' },
  REJECTED: { label: 'Not counted', tone: 'bg-rose-100 text-rose-700' },
};

/** Adds the share channel to the invite link, so visits are counted per channel. */
function withChannel(message: string, link: string, channel: Channel) {
  const tagged = `${link}${link.includes('?') ? '&' : '?'}c=${channel}`;
  return message.replace(link, tagged);
}

export default function InvitePage() {
  const router = useRouter();
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<InviteTarget>('doctor');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState<'link' | 'message' | null>(null);
  const [canShare, setCanShare] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api<Summary>('/referrals/me');
      setData(s);
      return s;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load your invites.');
      return null;
    }
  }, []);

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    void getMe().then(async (m) => {
      if (!m) return router.replace('/login/?next=/account/invite/');
      const s = await load();
      if (s) {
        const t: InviteTarget = s.audience === 'PATIENT' ? 'patient' : 'doctor';
        setTarget(t);
        setMessage(s.messages[t]);
      }
    });
  }, [router, load]);

  function pick(t: InviteTarget) {
    setTarget(t);
    if (data) setMessage(data.messages[t]);
  }

  /** Counts the tap (for the member's stats), then opens the app. Never blocks the share. */
  function counted(channel: Channel) {
    track('share', { method: channel, content_type: `invite_${target}` });
    void api('/referrals/share', { method: 'POST', json: { channel, to: target } })
      .then(() => load())
      .catch(() => undefined);
  }

  if (error) return <Card className="p-6 text-sm text-destructive">{error}</Card>;
  if (!data) return <Card className="h-64 animate-pulse bg-muted" />;
  if (!data.enabled)
    return (
      <Card className="p-8 text-center">
        <h1 className="text-2xl font-bold">Invites are paused</h1>
        <p className="mt-2 text-muted-foreground">The invite programme is not running right now.</p>
      </Card>
    );

  const link = data.links[target];
  const text = (c: Channel) => withChannel(message, link, c);
  const urls = (c: Channel) => shareUrls(text(c));
  const isPeer = data.audience !== 'PATIENT';
  const unit = isPeer ? 'verified colleague' : 'verified friend';

  async function copy(what: 'link' | 'message') {
    const value = what === 'link' ? `${link}${link.includes('?') ? '&' : '?'}c=copy` : text('copy');
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
      counted('copy');
    } catch {
      window.prompt('Copy this', value);
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: 'Join me on DoctorDM', text: text('share') });
      counted('share');
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">
            Invite & earn
          </p>
          <h1 className="text-3xl font-bold">Grow DoctorDM with people you trust</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            {isPeer
              ? 'Invite fellow doctors, clinics and hospitals. When they are verified, you earn free months of DoctorDM Pro.'
              : `Invite friends and family. Each one who verifies their account earns you ${data.pointsPerReferral} DoctorDM points and moves you up the ranks.`}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/account/">Back to my account</Link>
        </Button>
      </div>

      {/* Share */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold">Who are you inviting?</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="tablist">
          {TARGETS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={target === t.key}
              onClick={() => pick(t.key)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium',
                target === t.key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card hover:bg-muted',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium" htmlFor="invite-message">
          Your message (you can edit it)
        </label>
        <textarea
          id="invite-message"
          className={cn(inputCls, 'mt-1 min-h-28')}
          value={message}
          maxLength={700}
          onChange={(e) => setMessage(e.target.value)}
        />
        {!message.includes(link) && (
          <p className="mt-1 text-xs text-destructive">
            Keep your invite link in the message so your invite is counted.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
            <a
              href={urls('whatsapp').whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => counted('whatsapp')}
            >
              <MessageCircle className="mr-2 h-4 w-4" aria-hidden /> WhatsApp
            </a>
          </Button>
          {canShare && (
            <Button variant="secondary" onClick={() => void nativeShare()}>
              <Share2 className="mr-2 h-4 w-4" aria-hidden /> Share…
            </Button>
          )}
          <Button asChild variant="outline">
            <a href={urls('sms').sms} onClick={() => counted('sms')}>
              <MessageSquareText className="mr-2 h-4 w-4" aria-hidden /> SMS
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={urls('email').email} onClick={() => counted('email')}>
              <Mail className="mr-2 h-4 w-4" aria-hidden /> Email
            </a>
          </Button>
          <Button variant="outline" onClick={() => void copy('message')}>
            {copied === 'message' ? (
              <Check className="mr-2 h-4 w-4" aria-hidden />
            ) : (
              <Copy className="mr-2 h-4 w-4" aria-hidden />
            )}
            {copied === 'message' ? 'Copied' : 'Copy message'}
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="text-muted-foreground">Your link</span>
          <code className="min-w-0 flex-1 truncate font-mono">{link}</code>
          <Button size="sm" variant="ghost" onClick={() => void copy('link')}>
            {copied === 'link' ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        {isPeer && target === 'patient' && (
          <p className="mt-3 text-xs text-muted-foreground">
            Invite patients freely, but only colleagues count towards your rewards: medical ethics
            rules do not allow rewards for bringing in patients.
          </p>
        )}
      </Card>

      {/* Progress */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Shares" value={data.stats.shares} />
        <Stat label="Link visits" value={data.stats.visits} />
        <Stat label="Joined" value={data.stats.signedUp} />
        <Stat
          label={isPeer ? 'Verified colleagues' : 'Verified friends'}
          value={isPeer ? data.stats.peersQualified : data.stats.qualified}
          highlight
        />
      </div>

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Trophy className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="text-sm text-muted-foreground">Your rank</p>
              <p className="text-xl font-bold">{data.tier.current?.name ?? 'Getting started'}</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {data.tier.next
              ? `${data.tier.remaining} more ${unit}${data.tier.remaining === 1 ? '' : 's'} to reach ${data.tier.next.name}`
              : 'Top rank reached. Thank you!'}
          </p>
        </div>
        <div
          className="mt-4 h-3 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={data.tier.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progress to the next rank"
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${Math.max(data.tier.percent, 3)}%` }}
          />
        </div>
        <ol className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          {data.tiers.map((t) => (
            <li key={t.count}>
              {t.name} · {t.count}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Rewards */}
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Gift className="h-5 w-5 text-primary" aria-hidden /> Rewards
          </h2>
          {isPeer ? (
            <>
              <ul className="mt-4 space-y-2">
                {data.milestones.map((m) => (
                  <li
                    key={m.count}
                    className={cn(
                      'flex items-center gap-3 rounded-lg border px-3 py-2 text-sm',
                      m.reached ? 'border-emerald-200 bg-emerald-50' : 'border-border',
                    )}
                  >
                    {m.reached ? (
                      <Check className="h-4 w-4 text-emerald-600" aria-hidden />
                    ) : (
                      <Lock className="h-4 w-4 text-muted-foreground" aria-hidden />
                    )}
                    <span className="flex-1">
                      {m.count} verified colleague{m.count === 1 ? '' : 's'}
                    </span>
                    <span className="font-semibold">
                      {m.proMonths
                        ? `${m.proMonths} free Pro month${m.proMonths === 1 ? '' : 's'}`
                        : 'Badge'}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                Pro months earned so far: <strong>{data.proMonths}</strong>
                {data.rewards.some((r) => r.status === 'PENDING') &&
                  ' (more on the way: our team switches them on within a working day)'}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Pro gives you software tools. It never changes your place in search results.
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 text-4xl font-bold">{data.points.toLocaleString('en-IN')}</p>
              <p className="text-sm text-muted-foreground">DoctorDM points</p>
              <p className="mt-3 text-xs text-muted-foreground">
                Points are a thank-you for spreading the word. They have no cash value, cannot be
                exchanged for money and are never linked to booking or paying for care.
              </p>
            </>
          )}
        </Card>

        {/* Badges */}
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Award className="h-5 w-5 text-primary" aria-hidden /> Badges
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.badges.map((b) => (
              <li
                key={b.key}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg border p-3 text-center text-xs font-medium',
                  b.earned ? 'border-primary/30 bg-primary/5' : 'border-dashed opacity-60',
                )}
              >
                {b.earned ? (
                  <Award className="h-6 w-6 text-primary" aria-hidden />
                ) : (
                  <Lock className="h-6 w-6 text-muted-foreground" aria-hidden />
                )}
                {b.name}
                <span className="sr-only">{b.earned ? '(earned)' : '(locked)'}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Users className="h-5 w-5 text-primary" aria-hidden /> Your invites
          </h2>
          {data.recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No one has joined through your link yet. Share it on WhatsApp to get started.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {data.recent.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className="flex-1">{r.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateString(r.createdAt)}
                  </span>
                  <span
                    className={cn(
                      'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      STATUS[r.status].tone,
                    )}
                  >
                    {STATUS[r.status].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {data.leaderboardEnabled && (
          <Leaderboard
            defaultGroup={isPeer ? 'peers' : 'members'}
            optOut={data.leaderboardOptOut}
            onOptOut={() => void load()}
          />
        )}
      </div>

      <Card className="p-6 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">How it works</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Share your link. Anyone who opens it and signs up within 30 days counts as your invite.
          </li>
          <li>
            An invite counts once the person is verified: a confirmed email for members, an approved
            profile for doctors, clinics and hospitals. Sign-ups that are never verified earn
            nothing.
          </li>
          <li>
            Each person, email address and phone number counts once. Inviting yourself, or accounts
            made only to earn rewards, does not count, and we may remove rewards that were earned
            that way.
          </li>
          <li>
            Doctors, clinics and hospitals earn rewards only for inviting colleagues, never for
            bringing in patients. Rewards are DoctorDM services, never cash, and never affect search
            ranking or verification.
          </li>
        </ul>
      </Card>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <Card className={cn('p-4', highlight && 'border-primary/40 bg-primary/5')}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value.toLocaleString('en-IN')}</p>
    </Card>
  );
}

function Leaderboard({
  defaultGroup,
  optOut,
  onOptOut,
}: {
  defaultGroup: 'peers' | 'members';
  optOut: boolean;
  onOptOut: () => void;
}) {
  const [group, setGroup] = useState(defaultGroup);
  const [board, setBoard] = useState<Board | null>(null);
  const [hidden, setHidden] = useState(optOut);

  useEffect(() => {
    setBoard(null);
    api<Board>(`/referrals/leaderboard?group=${group}`)
      .then(setBoard)
      .catch(() => setBoard({ enabled: false, rows: [] }));
  }, [group, hidden]);

  async function toggle(v: boolean) {
    setHidden(v);
    await api('/referrals/me/preferences', { method: 'PUT', json: { leaderboardOptOut: v } });
    onOptOut();
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Trophy className="h-5 w-5 text-primary" aria-hidden /> Top inviters this month
        </h2>
        <div className="flex gap-1 text-xs">
          {(
            [
              ['peers', 'Doctors & clinics'],
              ['members', 'Members'],
            ] as const
          ).map(([g, label]) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={cn(
                'rounded-full border px-2.5 py-1',
                group === g ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {board === null ? (
        <div className="mt-4 h-32 animate-pulse rounded bg-muted" />
      ) : board.rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No verified invites yet this month. Yours could be first.
        </p>
      ) : (
        <ol className="mt-4 space-y-1">
          {board.rows.map((r) => (
            <li
              key={r.rank}
              className={cn(
                'flex items-center gap-3 rounded-md px-2 py-1.5 text-sm',
                r.isMe && 'bg-primary/10 font-semibold',
              )}
            >
              <span className="w-6 text-right text-muted-foreground">{r.rank}</span>
              <span className="flex-1">
                {r.name}
                {r.isMe && ' (you)'}
              </span>
              <span>{r.count}</span>
            </li>
          ))}
        </ol>
      )}
      <label className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={hidden} onChange={(e) => void toggle(e.target.checked)} />
        Hide me from the leaderboard (only your first name and initial are ever shown)
      </label>
    </Card>
  );
}
