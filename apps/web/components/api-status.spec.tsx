import { render, screen } from '@testing-library/react';
import { ApiStatus } from './api-status';

describe('ApiStatus', () => {
  it('shows the connected version', () => {
    render(<ApiStatus health={{ status: 'ok', version: '0.0.0' }} />);
    expect(screen.getByText(/API connected/)).toBeInTheDocument();
  });

  it('explains how to start the API when unreachable', () => {
    render(<ApiStatus health={{ status: 'unreachable' }} />);
    expect(screen.getByText(/not reachable/)).toBeInTheDocument();
  });
});
