import type { Booking } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { isShareable, squadMessage } from './share';

const SITE_URL = 'https://example.com';

const CAFE = {
  area: { slug: 'koramangala', name: 'Koramangala' },
  mapsUrl: 'https://maps.app.goo.gl/pixelden',
  lat: 12.9352,
  lng: 77.6245,
};

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: '00000000-0000-4000-8000-0000009a3f2c',
    cafe: {
      id: '00000000-0000-4000-8000-000000000301',
      slug: 'pixel-den-koramangala',
      name: 'Pixel Den',
    },
    tier: { id: '00000000-0000-4000-8000-000000000311', name: 'Standard PC', kind: 'pc' },
    status: 'confirmed',
    startsAt: '2026-11-21T14:00:00Z',
    endsAt: '2026-11-21T16:00:00Z',
    seatCount: 3,
    playerCount: null,
    hourlyRatePaise: 8000,
    groupRatesPaise: [],
    totalPaise: 48_000,
    lockFeePaise: 0,
    holdExpiresAt: null,
    source: 'app',
    seats: [],
    createdAt: '2026-11-21T07:00:00Z',
    cafeCancelReason: null,
    ...overrides,
  };
}

describe('isShareable', () => {
  it('allows a confirmed session until it ends', () => {
    expect(isShareable(booking(), '2026-11-21T13:00:00Z')).toBe(true);
    expect(isShareable(booking(), '2026-11-21T15:59:59.999Z')).toBe(true);
    expect(isShareable(booking(), '2026-11-21T16:00:00Z')).toBe(false);
  });

  it.each(['held', 'cancelled', 'expired', 'completed', 'no_show'] as const)(
    'refuses a booking that is %s',
    (status) => {
      expect(isShareable(booking({ status }), '2026-11-21T13:00:00Z')).toBe(false);
    },
  );
});

describe('squadMessage', () => {
  it('names the cafe, the time in IST, the way there and the code', () => {
    expect(squadMessage(booking(), CAFE, SITE_URL)).toBe(
      [
        'Gaming at Pixel Den, Koramangala',
        'Sat, 21 Nov · 7:30 pm – 9:30 pm',
        '',
        'Cafe: https://example.com/cafes/pixel-den-koramangala',
        'Directions: https://maps.app.goo.gl/pixelden',
        '',
        'Got there first? Show code 9A3F2C at the counter.',
      ].join('\n'),
    );
  });

  it('gives directions by coordinates when the cafe has no map link of its own', () => {
    expect(squadMessage(booking(), { ...CAFE, mapsUrl: null }, SITE_URL)).toContain(
      'Directions: https://maps.google.com/?q=12.9352,77.6245',
    );
  });

  it('leaves out a site address that works on no other phone', () => {
    const message = squadMessage(booking(), CAFE, 'http://localhost:3000');
    expect(message).not.toContain('localhost');
    expect(message).toContain('Directions: ');
  });

  it("keeps the cafe's page when the cafe could not be loaded", () => {
    expect(squadMessage(booking(), undefined, SITE_URL)).toBe(
      [
        'Gaming at Pixel Den',
        'Sat, 21 Nov · 7:30 pm – 9:30 pm',
        '',
        'Cafe: https://example.com/cafes/pixel-den-koramangala',
        '',
        'Got there first? Show code 9A3F2C at the counter.',
      ].join('\n'),
    );
  });

  it('sends no link to a cafe that is no longer listed', () => {
    expect(squadMessage(booking(), null, SITE_URL)).toBe(
      [
        'Gaming at Pixel Den',
        'Sat, 21 Nov · 7:30 pm – 9:30 pm',
        '',
        'Got there first? Show code 9A3F2C at the counter.',
      ].join('\n'),
    );
  });
});
