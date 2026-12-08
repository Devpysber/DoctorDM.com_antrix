'use client';

import { Button, Card } from '@doctordm/ui';
import { ExternalLink, Flag, Languages, MessageSquareText, PenLine, Star } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { GoogleReview, GoogleReviewsData } from '@/lib/google-places';

type State =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: GoogleReviewsData }
  | { status: 'failed' };

const numberFormat = new Intl.NumberFormat('en-IN');

/** "Google Maps" attribution, required next to Places content shown without a Google map. */
export function GoogleMapsAttribution() {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      from{' '}
      <span className="font-medium" style={{ fontFamily: 'Roboto, Arial, sans-serif' }}>
        <span style={{ color: '#4285F4' }}>G</span>
        <span style={{ color: '#EA4335' }}>o</span>
        <span style={{ color: '#FBBC04' }}>o</span>
        <span style={{ color: '#4285F4' }}>g</span>
        <span style={{ color: '#34A853' }}>l</span>
        <span style={{ color: '#EA4335' }}>e</span> <span className="text-[#5f6368]">Maps</span>
      </span>
    </span>
  );
}

export function Stars({ value, size = 'h-4 w-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className={`relative ${size}`} aria-hidden="true">
            <Star
              className={`absolute inset-0 ${size} text-border`}
              fill="currentColor"
              strokeWidth={0}
            />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={`${size} text-[#FBBC04]`} fill="currentColor" strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

function Avatar({ review }: { review: GoogleReview }) {
  const [broken, setBroken] = useState(false);
  const initial = (review.authorName.match(/\p{L}|\p{N}/u)?.[0] ?? '?').toUpperCase();
  if (review.authorPhotoUrl && !broken) {
    return (
      // Plain <img>: the photo is Google-hosted and must not be proxied or stored by us.
      <img
        src={review.authorPhotoUrl}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-10 w-10 shrink-0 rounded-full bg-muted object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary"
    >
      {initial}
    </span>
  );
}

function ReviewCard({ review }: { review: GoogleReview }) {
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const textId = useId();
  const text = showOriginal && review.originalText ? review.originalText : review.text;
  const long = text.length > 280;
  const ext = { target: '_blank', rel: 'nofollow noopener noreferrer ugc' } as const;

  return (
    <li className="flex flex-col rounded-lg border border-border bg-card p-4 transition-shadow hover:shadow-sm">
      <div className="flex items-start gap-3">
        <Avatar review={review} />
        <div className="min-w-0 flex-1">
          {review.authorUrl ? (
            <a
              href={review.authorUrl}
              {...ext}
              className="block truncate text-sm font-semibold text-secondary hover:underline"
            >
              {review.authorName}
            </a>
          ) : (
            <p className="truncate text-sm font-semibold text-secondary">{review.authorName}</p>
          )}
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            <Stars value={review.rating} size="h-3.5 w-3.5" />
            {review.relativeTime && (
              <time dateTime={review.publishTime}>{review.relativeTime}</time>
            )}
          </p>
        </div>
      </div>
      {text ? (
        <p
          id={textId}
          className={`mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/90 ${
            long && !expanded ? 'line-clamp-5' : ''
          }`}
        >
          {text}
        </p>
      ) : (
        <p className="mt-3 text-sm italic text-muted-foreground">Rating only, no written review.</p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-xs">
        {long && (
          <button
            type="button"
            aria-controls={textId}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="font-semibold text-primary hover:underline"
          >
            {expanded ? 'Show less' : 'Read more'}
          </button>
        )}
        {review.originalText && (
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
          >
            <Languages className="h-3.5 w-3.5" />
            {showOriginal ? 'Show translation' : 'Translated by Google · See original'}
          </button>
        )}
        <span className="ml-auto flex items-center gap-3">
          {review.reviewUrl && (
            <a
              href={review.reviewUrl}
              {...ext}
              className="text-muted-foreground hover:text-primary"
            >
              View on Google
            </a>
          )}
          {review.flagUrl && (
            <a
              href={review.flagUrl}
              {...ext}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
            >
              <Flag className="h-3 w-3" /> Report
            </a>
          )}
        </span>
      </div>
    </li>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="flex items-center gap-4">
        <div className="h-12 w-16 rounded bg-muted" />
        <div className="space-y-2">
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="h-3 w-40 rounded bg-muted" />
        </div>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-36 rounded-lg bg-muted" />
        ))}
      </div>
    </div>
  );
}

const ORDER_NOTICE =
  'Up to five reviews, in the order Google ranks as most relevant. They are shown as published on Google Maps: DoctorDM does not write, edit, filter or verify them, and they are not an assessment of clinical quality.';

export function GoogleReviewsView({
  data,
  fallbackUrl,
}: {
  data: GoogleReviewsData;
  fallbackUrl?: string;
}) {
  const reviewsUrl = data.reviewsUrl ?? data.mapsUrl ?? fallbackUrl;
  return (
    <div>
      <div className="flex flex-col gap-4 rounded-lg bg-primary-soft p-4 sm:flex-row sm:items-center">
        {data.rating !== undefined && data.ratingCount > 0 ? (
          <div className="flex items-center gap-4">
            <span className="text-4xl font-bold text-secondary">{data.rating.toFixed(1)}</span>
            <div>
              <Stars value={data.rating} size="h-5 w-5" />
              <p className="mt-1 text-sm text-muted-foreground">
                {numberFormat.format(data.ratingCount)} Google review
                {data.ratingCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No Google reviews yet.</p>
        )}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {data.writeReviewUrl && (
            <Button variant="outline" size="sm" asChild>
              <a href={data.writeReviewUrl} target="_blank" rel="nofollow noopener noreferrer">
                <PenLine className="h-4 w-4" /> Write a review
              </a>
            </Button>
          )}
          {reviewsUrl && (
            <Button size="sm" asChild>
              <a href={reviewsUrl} target="_blank" rel="nofollow noopener noreferrer">
                All reviews on Google Maps <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          )}
        </div>
      </div>
      {data.reviews.length > 0 && (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {data.reviews.map((r, i) => (
            <ReviewCard key={`${r.publishTime ?? ''}-${i}`} review={r} />
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{ORDER_NOTICE}</p>
    </div>
  );
}

function ReviewsCard({ children }: { children: ReactNode }) {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MessageSquareText className="h-5 w-5 text-primary" /> Google reviews
        </h2>
        <GoogleMapsAttribution />
      </div>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

/** Link-only version, used when live reviews are not enabled or not available. */
export function GoogleReviewsLink({ href }: { href: string }) {
  return (
    <ReviewsCard>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          See patient ratings and reviews for this listing on Google Maps.
        </p>
        <Button size="sm" className="sm:ml-auto" asChild>
          <a href={href} target="_blank" rel="nofollow noopener noreferrer">
            Read reviews on Google Maps <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
      </div>
    </ReviewsCard>
  );
}

/**
 * Loads Google reviews in the browser once the section scrolls into view, so each request is
 * made for a person actually reading the page, and review text is not part of the indexed HTML.
 */
export function GoogleReviews({
  branchId,
  fallbackUrl,
}: {
  branchId: string;
  fallbackUrl?: string;
}) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || state.status !== 'idle') return;
    const load = () => {
      setState({ status: 'loading' });
      fetch(`/api/google-reviews/${branchId}/`, { cache: 'no-store' })
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          setState({ status: 'ready', data: (await res.json()) as GoogleReviewsData });
        })
        .catch(() => setState({ status: 'failed' }));
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [branchId, state.status]);

  if (state.status === 'failed') {
    return fallbackUrl ? <GoogleReviewsLink href={fallbackUrl} /> : null;
  }
  return (
    <div ref={ref} aria-busy={state.status !== 'ready'}>
      <ReviewsCard>
        {state.status === 'ready' ? (
          <GoogleReviewsView data={state.data} fallbackUrl={fallbackUrl} />
        ) : (
          <Skeleton />
        )}
      </ReviewsCard>
    </div>
  );
}
