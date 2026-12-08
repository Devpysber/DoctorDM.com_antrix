// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { shareImage } from './og';

describe('share images', () => {
  it.each([
    ['plain', { eyebrow: 'Hospital', title: 'Example Hospital' }],
    [
      'full',
      {
        eyebrow: 'Physician',
        title: 'Dr. Example',
        subtitle: 'MBBS, MD · Pune',
        chips: ['General Medicine', 'Cardiology'],
        badge: 'Registration verified',
        sample: true,
      },
    ],
  ])('renders a %s card as a PNG', async (_name, card) => {
    const bytes = new Uint8Array(await shareImage(card).arrayBuffer());
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG');
  });
});
