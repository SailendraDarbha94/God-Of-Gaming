import { hasRateFor } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { squadFor } from './squad';

/** Pixel Den's Standard PC and PS5 Lounge (spec 08). */
const PC = { bookableStationCount: 12, groupRatesPaise: [] };
const PS5 = { bookableStationCount: 4, groupRatesPaise: [27_000, 37_500, 48_000] };

describe('squadFor a tier with one price a station', () => {
  it('counts seats, up to the booking rule or what the app sells', () => {
    const bounds = { playerCount: null, minSeats: 1, maxPlayers: null };
    expect(squadFor(PC, { players: 3, seats: 2 })).toEqual({
      seatCount: 2,
      maxSeats: 10,
      ...bounds,
    });
    expect(squadFor({ ...PC, bookableStationCount: 3 }, { players: 1, seats: 9 })).toEqual({
      seatCount: 3,
      maxSeats: 3,
      ...bounds,
    });
  });
});

describe('squadFor a tier priced by the players', () => {
  it.each([
    // players, seats asked for → on how many stations, out of what range
    [1, 1, 1, [1, 1]],
    [4, 1, 1, [1, 4]],
    [4, 2, 2, [1, 4]],
    [5, 1, 2, [2, 4]],
    [2, 3, 2, [1, 2]],
    [16, 1, 4, [4, 4]],
  ])('puts %d players asking for %d stations on %d', (players, seats, seatCount, range) => {
    const squad = squadFor(PS5, { players, seats });
    expect(squad).toMatchObject({ playerCount: players, seatCount, maxPlayers: 16 });
    expect([squad.minSeats, squad.maxSeats]).toEqual(range);
  });

  it('takes no more players than its stations do', () => {
    expect(squadFor(PS5, { players: 40, seats: 1 })).toMatchObject({
      playerCount: 16,
      seatCount: 4,
    });
  });

  it('never leaves a squad the tier has no rate for', () => {
    for (let players = 0; players <= 45; players += 1) {
      for (let seats = 0; seats <= 12; seats += 1) {
        for (const tier of [PC, PS5, { ...PS5, bookableStationCount: 0 }]) {
          expect(hasRateFor(tier, squadFor(tier, { players, seats }))).toBe(true);
        }
      }
    }
  });
});
