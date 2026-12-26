import { describe, expect, it } from 'vitest';

import { formatSquadRate } from './format';

const FLAT = { hourlyRatePaise: 8000, groupRatesPaise: [] };
/** Pixel Den's PS5 Lounge (spec 08). */
const PER_PLAYER = { hourlyRatePaise: 15_000, groupRatesPaise: [27_000, 37_500, 48_000] };

describe('formatSquadRate', () => {
  it('is per seat where the price does not depend on the players', () => {
    expect(formatSquadRate(FLAT, { seatCount: 3, playerCount: null })).toBe('₹80/hr per seat');
  });

  it.each([
    [1, 1, '1 player on 1 station at ₹150/hr'],
    [1, 3, '3 players on 1 station at ₹375/hr'],
    [2, 4, '2 players on each of 2 stations at ₹270/hr each'],
    [2, 5, '3 players on 1 station at ₹375/hr, 2 players on 1 station at ₹270/hr'],
    [3, 7, '3 players on 1 station at ₹375/hr, 2 players on each of 2 stations at ₹270/hr each'],
  ])('says who is where for %d stations and %d players', (seatCount, playerCount, expected) => {
    expect(formatSquadRate(PER_PLAYER, { seatCount, playerCount })).toBe(expected);
  });
});
