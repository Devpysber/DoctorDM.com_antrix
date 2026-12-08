import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import type { GoogleReviewsData } from '@/lib/google-places';
import { GoogleReviews, GoogleReviewsLink, GoogleReviewsView } from './google-reviews';

const data: GoogleReviewsData = {
  rating: 4.5,
  ratingCount: 1234,
  reviewsUrl: 'https://www.google.com/maps/reviews',
  writeReviewUrl: 'https://www.google.com/maps/write',
  reviews: [
    {
      authorName: 'Asha',
      authorUrl: 'https://www.google.com/maps/contrib/1',
      rating: 5,
      relativeTime: '2 weeks ago',
      text: 'Very caring staff.',
      originalText: 'बहुत अच्छा स्टाफ।',
      originalLanguage: 'hi',
      flagUrl: 'https://www.google.com/report',
    },
    { authorName: 'Ravi', rating: 3, relativeTime: 'a month ago', text: '' },
  ],
};

describe('GoogleReviewsView', () => {
  it('shows the rating, reviews, attribution links and the ordering notice', () => {
    render(<GoogleReviewsView data={data} />);
    expect(screen.getByText('4.5')).toBeInTheDocument();
    expect(screen.getByText('1,234 Google reviews')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Asha' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/contrib/1',
    );
    expect(screen.getByText('Very caring staff.')).toBeInTheDocument();
    expect(screen.getByText(/Rating only/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All reviews on Google Maps/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Report/ })).toBeInTheDocument();
    expect(screen.getByText(/does not write, edit, filter or verify/)).toBeInTheDocument();
  });

  it('switches a translated review to its original text', () => {
    render(<GoogleReviewsView data={data} />);
    fireEvent.click(screen.getByRole('button', { name: /See original/ }));
    expect(screen.getByText('बहुत अच्छा स्टाफ।')).toBeInTheDocument();
  });
});

describe('GoogleReviews', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads reviews for the branch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(data)));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('IntersectionObserver', undefined);
    render(<GoogleReviews branchId="b-1" />);
    await waitFor(() => expect(screen.getByText('Very caring staff.')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/google-reviews/b-1/', { cache: 'no-store' });
  });

  it('falls back to a Google Maps link when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 502 })));
    vi.stubGlobal('IntersectionObserver', undefined);
    render(<GoogleReviews branchId="b-1" fallbackUrl="https://maps.google.com/?cid=1" />);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Read reviews on Google Maps/ })).toHaveAttribute(
        'href',
        'https://maps.google.com/?cid=1',
      ),
    );
  });
});

describe('GoogleReviewsLink', () => {
  it('links to the listing', () => {
    render(<GoogleReviewsLink href="https://maps.google.com/?cid=1" />);
    expect(screen.getByText(/from/)).toBeInTheDocument();
  });
});
