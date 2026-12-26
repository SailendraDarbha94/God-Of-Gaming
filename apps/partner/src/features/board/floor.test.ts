import type { PartnerBooking, PartnerTier } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import {
  boardDays,
  currentSeats,
  floorOf,
  isTakenDuring,
  isWithinWeek,
  stationsToMoveTo,
} from './floor';
import { at, booking, HOURS, idOf, NOW, seat } from './test-booking';

const TIER: PartnerTier = {
  id: idOf(313),
  kind: 'ps5',
  name: 'PS5 Lounge',
  description: null,
  hourlyRatePaise: 12_000,
  groupRatesPaise: [],
  specs: {},
  sortOrder: 0,
  stations: [401, 402, 403].map((no, index) => ({
    id: idOf(no),
    tierId: idOf(313),
    label: `PS5-0${index + 1}`,
    isActive: no !== 403,
    isAppBookable: no === 401,
  })),
};
const CAFE = { tiers: [TIER], hours: HOURS };

/** The first station, which every booking below is on unless it says otherwise. */
function firstStation(bookings: Parameters<typeof floorOf>[1], now = NOW) {
  const [tier] = floorOf(CAFE, bookings, now);
  const [station] = tier?.stations ?? [];
  if (station === undefined) {
    throw new Error('The test cafe has a station');
  }
  return station;
}

describe('floorOf', () => {
  it('lists every station of every tier, with the ones out of service', () => {
    const [tier] = floorOf(CAFE, [], NOW);
    expect(tier?.tier).toBe(TIER);
    expect(tier?.stations.map(({ station, state }) => [station.label, state.kind])).toEqual([
      ['PS5-01', 'free'],
      ['PS5-02', 'free'],
      ['PS5-03', 'out_of_service'],
    ]);
  });

  it('is in use from the start of a booking until its end, and free again then', () => {
    const playing = booking(1);
    expect(firstStation([playing], at(18, 59)).state.kind).toBe('free');
    expect(firstStation([playing], at(19)).state).toEqual({
      kind: 'in_use',
      by: { stationId: idOf(401), booking: playing, startsAt: at(19), endsAt: at(21) },
    });
    expect(firstStation([playing], at(21)).state.kind).toBe('free');
  });

  it("goes by the station's own times, which can differ from the booking's", () => {
    const longer = booking(1, { seats: [seat({ endsAt: at(22) })] });
    expect(firstStation([longer], at(21, 30)).state).toMatchObject({ by: { endsAt: at(22) } });
    const released = booking(1, { seats: [seat({ releasedAt: at(19, 5) })] });
    expect(firstStation([released]).state.kind).toBe('free');
  });

  it('is in use the moment a playing squad moves there, though its clock is seconds behind', () => {
    const secondsAhead = '2026-12-26T13:40:05Z';
    const moved = booking(1, {
      seats: [
        seat({ stationId: idOf(402), releasedAt: secondsAhead }),
        seat({ startsAt: secondsAhead }),
      ],
    });
    expect(firstStation([moved])).toMatchObject({ state: { kind: 'in_use' }, next: null });
  });

  it('is free under a booking that was cancelled, finished or never confirmed', () => {
    const gone = [
      booking(1, { status: 'cancelled' }),
      booking(2, { status: 'completed' }),
      booking(3, { status: 'no_show' }),
      booking(4, { status: 'expired' }),
      booking(5, { status: 'held', holdExpiresAt: at(19, 9) }),
    ];
    expect(firstStation(gone).state.kind).toBe('free');
  });

  it('says what comes next today, soonest first, a hold that still runs included', () => {
    const later = booking(1, { startsAt: at(22) });
    const held = booking(2, { startsAt: at(20), status: 'held', holdExpiresAt: at(19, 15) });
    expect(firstStation([later, held]).next?.booking).toBe(held);
    expect(firstStation([later, held], at(19, 15)).next?.booking).toBe(later);
  });

  it('counts the small hours as today while the cafe is still open, and tomorrow as not', () => {
    const pastMidnight = booking(1, { startsAt: at(25), endsAt: at(26) });
    const tomorrow = booking(2, { startsAt: at(24 + 10) });
    expect(firstStation([tomorrow, pastMidnight]).next?.booking).toBe(pastMidnight);
    expect(firstStation([tomorrow]).next).toBeNull();
  });

  it('knows until when the station is free, though what follows is not today', () => {
    const tomorrow = booking(1, { startsAt: at(24 + 10) });
    expect(firstStation([tomorrow]).freeUntil).toBe(at(24 + 10));
    expect(firstStation([]).freeUntil).toBeNull();
  });
});

describe('isTakenDuring', () => {
  const EVENING = { startsAt: at(19), endsAt: at(21) };

  it('is about that station and that time only, which may touch', () => {
    const playing = booking(1);
    expect(isTakenDuring([playing], idOf(401), EVENING, NOW)).toBe(true);
    expect(isTakenDuring([playing], idOf(402), EVENING, NOW)).toBe(false);
    const after = { startsAt: at(21), endsAt: at(22) };
    expect(isTakenDuring([playing], idOf(401), after, NOW)).toBe(false);
  });

  it('is over with the booking', () => {
    const cancelled = booking(1, { status: 'cancelled' });
    expect(isTakenDuring([cancelled], idOf(401), EVENING, NOW)).toBe(false);
  });
});

describe('currentSeats', () => {
  const left = seat({ releasedAt: at(19, 30) });
  const second = seat({
    stationId: idOf(402),
    stationLabel: 'PS5-02',
    startsAt: at(19, 30),
  });

  it('leaves out the station a squad moved away from', () => {
    expect(currentSeats(booking(1, { seats: [left, second] }))).toEqual([second]);
  });

  it('are the last ones it had once it has none', () => {
    const ended = { ...second, releasedAt: at(20) };
    const third = { ...ended, stationId: idOf(403), stationLabel: 'PS5-03' };
    expect(currentSeats(booking(1, { seats: [left, ended, third] }))).toEqual([ended, third]);
  });
});

describe('stationsToMoveTo', () => {
  const labels = (playing: PartnerBooking, others = [playing], now = NOW) =>
    stationsToMoveTo(CAFE, playing, seat(), others, now).map(
      ({ station, isTaken }) => `${station.label}${isTaken ? ' taken' : ''}`,
    );

  it('are the others of its tier in service, though the app does not sell them', () => {
    expect(labels(booking(1))).toEqual(['PS5-02']);
  });

  it('are taken by what overlaps the time that is left, and only that', () => {
    const on402 = (from: number, to: number) => {
      const times = { startsAt: at(from), endsAt: at(to) };
      const seats = [seat({ stationId: idOf(402), stationLabel: 'PS5-02', ...times })];
      return booking(2, { ...times, seats });
    };
    const playing = booking(1);
    expect(labels(playing, [playing, on402(20, 22)])).toEqual(['PS5-02 taken']);
    expect(labels(playing, [playing, on402(21, 22)])).toEqual(['PS5-02']);
    expect(labels(playing, [playing, on402(18, 20)], at(20))).toEqual(['PS5-02']);
  });

  it('are never one the squad has left, which the database refuses', () => {
    const moved = booking(1, {
      seats: [seat({ stationId: idOf(402), releasedAt: at(19, 5) }), seat({ startsAt: at(19, 5) })],
    });
    expect(labels(moved)).toEqual([]);
  });
});

describe('boardDays', () => {
  const RANGE = { to: at(8 * 24 + 10) };

  it('groups by opening day in start order, today first', () => {
    const tomorrow = booking(1, { startsAt: at(24 + 18) });
    const pastMidnight = booking(2, { startsAt: at(25) });
    const evening = booking(3, { startsAt: at(20) });
    expect(boardDays(HOURS, [tomorrow, pastMidnight, evening], RANGE, NOW)).toEqual([
      { day: '2026-12-26', bookings: [evening, pastMidnight] },
      { day: '2026-12-27', bookings: [tomorrow] },
    ]);
  });

  it('has today even when nothing is booked', () => {
    expect(boardDays(HOURS, [], RANGE, NOW)).toEqual([{ day: '2026-12-26', bookings: [] }]);
  });

  it('keeps what was cancelled and leaves out holds that ran out', () => {
    const cancelled = booking(1, { status: 'cancelled' });
    const lapsed = booking(2, { status: 'held', holdExpiresAt: at(19) });
    const expired = booking(3, { status: 'expired' });
    const [today] = boardDays(HOURS, [cancelled, lapsed, expired], RANGE, NOW);
    expect(today?.bookings).toEqual([cancelled]);
  });

  it('leaves what lies beyond the range to the banner', () => {
    const inRange = booking(1, { startsAt: at(7 * 24 + 20) });
    const beyond = booking(2, { startsAt: at(12 * 24 + 20) });
    expect(boardDays(HOURS, [inRange, beyond], RANGE, NOW).map(({ day }) => day)).toEqual([
      '2026-12-26',
      '2027-01-02',
    ]);
  });

  it('counts a block that began before today as part of today', () => {
    const repair = booking(1, { startsAt: at(-30), endsAt: at(30) });
    expect(boardDays(HOURS, [repair], RANGE, NOW)).toEqual([
      { day: '2026-12-26', bookings: [repair] },
    ]);
  });
});

describe('isWithinWeek', () => {
  it('ends before the same weekday comes round again', () => {
    expect(isWithinWeek(at(6 * 24 + 23, 30), NOW)).toBe(true);
    expect(isWithinWeek(at(7 * 24), NOW)).toBe(false);
  });
});
