import { COUNTER_RULES, validateCounterBlock, type PartnerTier } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import {
  BLOCK_MINUTES,
  blockSpan,
  endOfWalkIn,
  EXTENSION_MINUTES,
  isOverBy,
  moreTimeFor,
  newBlock,
  toBlockInput,
  WALK_IN_MINUTES,
} from './blocks';
import { at, booking, idOf, NOW, seat } from './test-booking';

const TIER: PartnerTier = {
  id: idOf(313),
  kind: 'ps5',
  name: 'PS5 Lounge',
  description: null,
  hourlyRatePaise: 12_000,
  groupRatesPaise: [],
  specs: {},
  sortOrder: 0,
  stations: [],
};
const STATION = { id: idOf(401), isFree: true };

describe('the lengths on offer', () => {
  it('are all ones the database takes', () => {
    const { blockMinMinutes, blockMaxMinutes, blockStepMinutes } = COUNTER_RULES;
    for (const minutes of [...WALK_IN_MINUTES, ...BLOCK_MINUTES]) {
      expect(minutes % blockStepMinutes).toBe(0);
    }
    expect(BLOCK_MINUTES.at(0)).toBe(blockMinMinutes);
    expect(BLOCK_MINUTES.at(-1)).toBe(blockMaxMinutes);
    expect(new Set(BLOCK_MINUTES).size).toBe(BLOCK_MINUTES.length);
    expect(Math.min(...EXTENSION_MINUTES)).toBe(COUNTER_RULES.extendMinMinutes);
    expect(Math.max(...EXTENSION_MINUTES)).toBeLessThanOrEqual(COUNTER_RULES.extendMaxMinutes);
  });
});

describe('a walk-in', () => {
  it('counts from the start of this minute, as the database does', () => {
    expect(endOfWalkIn('2026-12-26T13:40:59Z', 60)).toBe('2026-12-26T14:40:00Z');
  });

  it('fits when it ends by the time the next booking starts', () => {
    expect(isOverBy(endOfWalkIn(NOW, 60), at(20, 10))).toBe(true);
    expect(isOverBy(endOfWalkIn(NOW, 60), at(20))).toBe(false);
    expect(isOverBy(endOfWalkIn(NOW, 180), null)).toBe(true);
  });
});

describe('more time for an app booking', () => {
  it('is a walk-in from its end, on the station it is on by then', () => {
    const moved = booking(1, {
      code: '9000A1',
      checkedInAt: at(19),
      seats: [
        seat({ releasedAt: at(20) }),
        seat({ stationId: idOf(403), stationLabel: 'PS5-03', startsAt: at(20) }),
      ],
    });
    expect(moreTimeFor(moved, 60)).toEqual({
      cafeId: idOf(301),
      tierId: idOf(313),
      stationIds: [idOf(403)],
      seatCount: null,
      startsAt: at(21),
      durationMinutes: 60,
      kind: 'walk_in',
      note: 'More time for 9000A1',
    });
    for (const minutes of EXTENSION_MINUTES) {
      expect(validateCounterBlock(moreTimeFor(moved, minutes), at(20, 55)).ok).toBe(true);
    }
  });
});

describe('the full form', () => {
  it('opens on the station it came from, for an hour from now', () => {
    const draft = newBlock(STATION, NOW);
    const input = toBlockInput(draft, TIER, idOf(301));
    expect(input).toEqual({
      cafeId: idOf(301),
      tierId: idOf(313),
      stationIds: [idOf(401)],
      seatCount: null,
      startsAt: null,
      durationMinutes: 60,
      kind: 'phone',
      note: '',
    });
    expect(validateCounterBlock(input, NOW).ok).toBe(true);
    expect(blockSpan(draft, NOW)).toEqual({ startsAt: NOW, endsAt: at(20, 10) });
  });

  it('offers the next half hour where the station is taken now', () => {
    const draft = newBlock({ ...STATION, isFree: false }, NOW);
    expect(toBlockInput(draft, TIER, idOf(301)).startsAt).toBe(at(19, 30));
    expect(blockSpan(draft, NOW)).toEqual({ startsAt: at(19, 30), endsAt: at(20, 30) });
  });

  it('sends a number of stations or the stations, never both', () => {
    const draft = { ...newBlock(STATION, NOW), stations: 'any' as const, seatCount: '3' };
    expect(toBlockInput(draft, TIER, idOf(301))).toMatchObject({ stationIds: null, seatCount: 3 });
  });

  it('says what is missing when a later start or the number is left empty', () => {
    const draft = {
      ...newBlock(STATION, NOW),
      start: 'later' as const,
      startsAt: '',
      stations: 'any' as const,
    };
    expect(blockSpan(draft, NOW)).toBeNull();
    const checked = validateCounterBlock(toBlockInput(draft, TIER, idOf(301)), NOW);
    expect(checked.ok ? [] : checked.error.map(({ path, code }) => [path, code])).toEqual([
      ['seatCount', 'missing'],
      ['startsAt', 'missing'],
    ]);
  });
});
