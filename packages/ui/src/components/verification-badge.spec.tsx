import { render, screen } from '@testing-library/react';
import { VerificationBadge } from './verification-badge';

describe('VerificationBadge', () => {
  it('renders the PRD label text and what was checked', () => {
    render(
      <VerificationBadge
        label="REGISTRATION_VERIFIED"
        checked={['Medical council registration']}
      />,
    );
    expect(screen.getByText('Registration Verified')).toBeInTheDocument();
    expect(screen.getByText(/checked: Medical council registration/)).toBeInTheDocument();
  });

  it('renders an unclaimed profile neutrally', () => {
    render(<VerificationBadge label="PROFILE_UNCLAIMED" />);
    expect(screen.getByText('Profile Unclaimed')).toBeInTheDocument();
  });
});
