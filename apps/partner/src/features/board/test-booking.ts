import {
  addMinutes,
  bookingCode,
  istToInstant,
  type IsoInstant,
  type OpeningHours,
  type PartnerBooking,
  type PartnerBookingSeat,
  type Uuid,
} from '@gog/domain';

/** What the board's tests share: a Saturday evening at a cafe that stays open past midnight. */

export const NOW = at(19, 10);

/** That Saturday, 26 December 2026, at `hour`:`minute` in Bengaluru; 25 is 1 am on the Sunday. */
export function at(hour: number, minute = 0): IsoInstant {
  return istToInstant('2026-12-26', hour * 60 + minute);
}

export const HOURS: OpeningHours[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  opensAt: '10:00',
  closesAt: '02:00',
  isOvernight: true,
}));

export function idOf(n: number): Uuid {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** Station 401 from 7 to 9 pm, still held. */
export function seat(changes: Partial<PartnerBookingSeat> = {}): PartnerBookingSeat {
  return {
    stationId: idOf(401),
    stationLabel: 'PS5-01',
    startsAt: at(19),
    endsAt: at(21),
    releasedAt: null,
    ...changes,
  };
}

/** A confirmed app booking on station 401 from 7 to 9 pm that nobody has marked as seen. */
export function booking(n: number, changes: Partial<PartnerBooking> = {}): PartnerBooking {
  const startsAt = changes.startsAt ?? at(19);
  const endsAt = changes.endsAt ?? addMinutes(startsAt, 120);
  return {
    id: idOf(n),
    code: bookingCode(idOf(n)),
    cafe: { id: idOf(301), name: 'Pixel Den' },
    tier: { id: idOf(313), name: 'PS5 Lounge', kind: 'ps5' },
    source: 'app',
    blockKind: null,
    note: null,
    status: 'confirmed',
    startsAt,
    endsAt,
    seatCount: 1,
    playerCount: null,
    hourlyRatePaise: 12_000,
    totalPaise: 24_000,
    holdExpiresAt: null,
    createdAt: at(18),
    acknowledgedAt: null,
    checkedInAt: null,
    closedAt: null,
    cancelReason: null,
    noShowGraceMinutes: 15,
    seats: [seat({ startsAt, endsAt })],
    ...changes,
  };
}
