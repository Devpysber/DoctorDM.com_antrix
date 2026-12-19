import { fireEvent, render, screen } from '@testing-library/react';
import { CookieConsent } from './cookie-consent';
import { MetaPixel } from './meta-pixel';

let pathname = '/professionals/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/script', () => ({
  default: ({ id, src }: { id?: string; src?: string }) => (
    <span data-testid="script" data-id={id} data-src={src} />
  ),
}));

function renderSite(pixelId = '123456789012345') {
  return render(
    <>
      <MetaPixel pixelId={pixelId} />
      <CookieConsent advertising={Boolean(pixelId)} />
    </>,
  );
}

describe('MetaPixel', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete (window as { fbq?: unknown }).fbq;
    pathname = '/professionals/';
  });

  it('does not load before the visitor allows advertising', () => {
    renderSite();
    expect(screen.queryAllByTestId('script')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Reject all' }));
    expect(screen.queryAllByTestId('script')).toHaveLength(0);
  });

  it('loads on a page for doctors after Accept all and sends a page view', () => {
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(screen.getByTestId('script')).toHaveAttribute('data-id', 'meta-pixel');
    const fbq = (window as unknown as { fbq: { queue: unknown[][] } }).fbq;
    expect(fbq.queue).toContainEqual(['init', '123456789012345']);
    expect(fbq.queue).toContainEqual(['track', 'PageView']);
  });

  it('never loads on patient pages, even with consent', () => {
    pathname = '/clinics/mumbai/';
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(screen.queryAllByTestId('script')).toHaveLength(0);
    expect((window as { fbq?: unknown }).fbq).toBeUndefined();
  });

  it('offers no advertising choice when no pixel ID is set', () => {
    renderSite('');
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(screen.queryByLabelText(/Advertising/)).not.toBeInTheDocument();
    expect(screen.getByText(/We never use them for advertising/)).toBeInTheDocument();
  });
});
