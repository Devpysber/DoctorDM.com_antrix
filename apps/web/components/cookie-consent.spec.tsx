import { act, fireEvent, render, screen } from '@testing-library/react';
import { openConsentSettings } from '@/lib/consent';
import { Analytics } from './analytics';
import { CookieConsent } from './cookie-consent';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('next/script', () => ({
  default: ({ id, src }: { id?: string; src?: string }) => (
    <span data-testid="script" data-id={id} data-src={src} />
  ),
}));

function renderSite() {
  return render(
    <>
      <Analytics ga4Id="G-TEST123" clarityId="clarity1" />
      <CookieConsent />
    </>,
  );
}

describe('CookieConsent', () => {
  beforeEach(() => window.localStorage.clear());

  it('loads no analytics before the visitor chooses', () => {
    renderSite();
    expect(screen.getByText('Cookies on DoctorDM')).toBeInTheDocument();
    expect(screen.queryAllByTestId('script')).toHaveLength(0);
  });

  it('loads nothing after Reject all and hides the banner', () => {
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Reject all' }));
    expect(screen.queryByText('Cookies on DoctorDM')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('script')).toHaveLength(0);
  });

  it('loads GA4 and Clarity after Accept all', () => {
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    const scripts = screen.getAllByTestId('script');
    expect(scripts).toHaveLength(2);
    expect(scripts[0]).toHaveAttribute('data-src', expect.stringContaining('G-TEST123'));
    expect(scripts[1]).toHaveAttribute('data-id', 'clarity-init');
  });

  it('lets the visitor allow analytics but not recordings', () => {
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    fireEvent.click(screen.getByLabelText(/Analytics \(Google Analytics\)/));
    fireEvent.click(screen.getByRole('button', { name: 'Save my choices' }));
    const scripts = screen.getAllByTestId('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toHaveAttribute('data-src', expect.stringContaining('G-TEST123'));
  });

  it('reopens from Cookie settings', () => {
    renderSite();
    fireEvent.click(screen.getByRole('button', { name: 'Reject all' }));
    act(() => openConsentSettings());
    expect(screen.getByRole('button', { name: 'Save my choices' })).toBeInTheDocument();
  });
});
