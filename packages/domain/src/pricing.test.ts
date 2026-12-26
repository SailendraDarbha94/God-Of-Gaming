import { describe, expect, it } from 'vitest';
import { BOOKING_RULES, LISTING_RULES } from './constants';
import { StationKind } from './enums';
import {
  formatRateCard,
  formatSquad,
  formatTierRate,
  hasRateFor,
  maxPlayersPerStation,
  splitPlayers,
  stationRatePaise,
  takesGroupRates,
} from './pricing';

const FLAT = { hourlyRatePaise: 8000, groupRatesPaise: [] };
/** The sample PS5 Lounge. */
const PER_PLAYER = { hourlyRatePaise: 15_000, groupRatesPaise: [27_000, 37_500, 48_000] };

describe('takesGroupRates', () => {
  it('is for the consoles players share', () => {
    expect(StationKind.options.filter(takesGroupRates)).toEqual(['ps5', 'xbox', 'switch', 'other']);
  });
});

describe('maxPlayersPerStation', () => {
  it('is the last number of players with a rate', () => {
    expect(maxPlayersPerStation(PER_PLAYER)).toBe(4);
    expect(maxPlayersPerStation({ groupRatesPaise: [27_000] })).toBe(2);
  });

  it('is null where the price does not depend on the players', () => {
    expect(maxPlayersPerStation(FLAT)).toBeNull();
  });
});

describe('splitPlayers', () => {
  it.each([
    [1, 1, [1]],
    [4, 1, [4]],
    [5, 2, [3, 2]],
    [7, 3, [3, 2, 2]],
    [6, 3, [2, 2, 2]],
  ])('puts %d players on %d stations as %j', (players, stations, expected) => {
    expect(splitPlayers(players, stations)).toEqual(expected);
  });

  it('seats everyone, and never one station two ahead of another', () => {
    for (let stations = BOOKING_RULES.minSeats; stations <= BOOKING_RULES.maxSeats; stations += 1) {
      const most = stations * (LISTING_RULES.groupRatesMax + 1);
      for (let players = stations; players <= most; players += 1) {
        const split = splitPlayers(players, stations);
        expect(split).toHaveLength(stations);
        expect(split.reduce((sum, each) => sum + each, 0)).toBe(players);
        expect(Math.max(...split) - Math.min(...split)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('hasRateFor', () => {
  it.each([
    [1, 1, true],
    [1, 4, true],
    [1, 5, false],
    [1, 0, false],
    [2, 1, false],
    [2, 2, true],
    [2, 8, true],
    [2, 9, false],
    [1, null, false],
  ])('%d stations for %j players: %s', (seatCount, playerCount, expected) => {
    expect(hasRateFor(PER_PLAYER, { seatCount, playerCount })).toBe(expected);
  });

  it('takes no number of players where the price does not depend on it', () => {
    expect(hasRateFor(FLAT, { seatCount: 2, playerCount: null })).toBe(true);
    expect(hasRateFor(FLAT, { seatCount: 2, playerCount: 2 })).toBe(false);
  });
});

describe('stationRatePaise', () => {
  it('is the hourly rate for one player and a group rate for more', () => {
    expect([1, 2, 3, 4].map((players) => stationRatePaise(PER_PLAYER, players))).toEqual([
      15_000, 27_000, 37_500, 48_000,
    ]);
  });

  it('throws where there is none', () => {
    expect(() => stationRatePaise(PER_PLAYER, 5)).toThrow(RangeError);
    expect(() => stationRatePaise(FLAT, 2)).toThrow(RangeError);
  });
});

describe('price and squad text', () => {
  it('says from where more players cost more', () => {
    expect(formatTierRate(FLAT)).toBe('₹80/hr');
    expect(formatTierRate(PER_PLAYER)).toBe('from ₹150/hr');
  });

  it('lists the rate for each number of players', () => {
    expect(formatRateCard(FLAT)).toBeNull();
    expect(formatRateCard(PER_PLAYER)?.split(', ')).toEqual([
      'Per hour: 1\u00a0player\u00a0₹150',
      '2\u00a0players\u00a0₹270',
      '3\u00a0players\u00a0₹375',
      '4\u00a0players\u00a0₹480',
    ]);
  });

  it('counts seats, or players on stations', () => {
    expect(formatSquad({ seatCount: 2, playerCount: null })).toBe('2 seats');
    expect(formatSquad({ seatCount: 1, playerCount: 4 })).toBe('4 players on 1 station');
    expect(formatSquad({ seatCount: 1, playerCount: 1 })).toBe('1 player on 1 station');
  });
});
