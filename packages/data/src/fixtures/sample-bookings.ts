import {
  addDays,
  addMinutes,
  BOOKING_RULES,
  holdExpiresAt,
  instantToIst,
  istToInstant,
  minutesBetween,
  quote,
  type IsoInstant,
  type Uuid,
} from '@gog/domain';
import { fixtureId } from './bengaluru';
import {
  BookingRow,
  NEW_COUNTER_COLUMNS,
  type CounterColumns,
  type StoredBooking,
} from './stored-booking';
import type { FixtureCafe } from './world';

/** Two invented players, who have no phone number and appear nowhere else. */
const PLAYER_ONE = fixtureId(920001);
const PLAYER_TWO = fixtureId(920002);

const EVENING_MINUTES = 20 * 60;

interface Sample {
  no: number;
  /** Null makes it a counter block. */
  userId: Uuid | null;
  tierNo: number;
  labels: string[];
  /** On a tier priced by the number of players. */
  playerCount?: number;
  startsAt: IsoInstant;
  minutes: number;
  /** Minutes before `now` that it was made. */
  madeAgo: number;
  status: 'held' | 'confirmed';
  counter?: Partial<CounterColumns>;
}

/**
 * The board content of spec 08 at Pixel Den: one booking nobody has seen, one squad playing, a walk-in, a
 * phone booking for the evening and a hold a player is still looking at. Everything is placed around
 * `now`, whatever the opening hours, so the board always has something on it.
 */
export function sampleBookings(cafe: FixtureCafe, now: IsoInstant): StoredBooking[] {
  const nextHalfHour = onHalfHour(now, 'ceil');
  const samples: Sample[] = [
    {
      no: 910001,
      userId: PLAYER_ONE,
      tierNo: 313,
      labels: ['PS5-01'],
      playerCount: 3,
      startsAt: nextHalfHour,
      minutes: 120,
      // Long enough ago for the founder's list as well (ADR 0016).
      madeAgo: 12,
      status: 'confirmed',
    },
    {
      no: 910002,
      userId: PLAYER_TWO,
      tierNo: 311,
      labels: ['STD-01', 'STD-02', 'STD-03'],
      startsAt: onHalfHour(now, 'floor'),
      minutes: 120,
      madeAgo: 240,
      status: 'confirmed',
      counter: { acknowledgedAt: addMinutes(now, -235), checkedInAt: addMinutes(now, -1) },
    },
    {
      no: 910003,
      userId: null,
      tierNo: 311,
      labels: ['STD-04'],
      startsAt: addMinutes(now, -15),
      minutes: 60,
      madeAgo: 15,
      status: 'confirmed',
      counter: { blockKind: 'walk_in', note: 'Window seats' },
    },
    {
      no: 910004,
      userId: null,
      tierNo: 312,
      labels: ['PRM-01', 'PRM-02'],
      startsAt: nextEvening(now),
      minutes: 120,
      madeAgo: 60,
      status: 'confirmed',
      counter: { blockKind: 'phone' },
    },
    {
      no: 910005,
      userId: PLAYER_ONE,
      tierNo: 311,
      labels: ['STD-05'],
      startsAt: onHalfHour(addMinutes(now, 120), 'ceil'),
      minutes: 60,
      madeAgo: 1,
      status: 'held',
    },
  ];
  return samples.map((sample) => toStored(cafe, sample, now));
}

function toStored(cafe: FixtureCafe, sample: Sample, now: IsoInstant): StoredBooking {
  const { userId, labels, playerCount = null, startsAt, minutes, status } = sample;
  const tier = cafe.tiers.find((candidate) => candidate.id === fixtureId(sample.tierNo));
  if (tier === undefined) {
    throw new RangeError(`Unknown tier in fixtures: ${sample.tierNo}`);
  }
  const isBlock = userId === null;
  const endsAt = addMinutes(startsAt, minutes);
  const createdAt = addMinutes(now, -sample.madeAgo);
  const seatCount = labels.length;
  const rates = isBlock
    ? { hourlyRatePaise: 0, groupRatesPaise: [] }
    : { hourlyRatePaise: tier.hourlyRatePaise, groupRatesPaise: tier.groupRatesPaise };
  return {
    userId,
    phone: null,
    booking: BookingRow.parse({
      id: fixtureId(sample.no),
      cafe: { id: cafe.id, slug: cafe.slug, name: cafe.name },
      tier: { id: tier.id, name: tier.name, kind: tier.kind },
      status,
      startsAt,
      endsAt,
      seatCount,
      playerCount,
      ...rates,
      totalPaise: quote({ ...rates, durationMinutes: minutes, seatCount, playerCount }).totalPaise,
      lockFeePaise: 0,
      holdExpiresAt: status === 'held' ? holdExpiresAt(createdAt) : null,
      source: isBlock ? 'counter' : 'app',
      seats: labels.map((label) => ({
        stationId: tier.stations.find((station) => station.label === label)?.id,
        stationLabel: label,
        startsAt,
        endsAt,
        releasedAt: null,
      })),
      createdAt,
      cafeCancelReason: null,
    }),
    counter: {
      ...NEW_COUNTER_COLUMNS,
      noShowGraceMinutes: isBlock ? null : cafe.noShowGraceMinutes,
      ...sample.counter,
    },
  };
}

/** The nearest half hour on that side; IST is on the same half-hour grid as UTC. */
function onHalfHour(instant: IsoInstant, side: 'floor' | 'ceil'): IsoInstant {
  const { day, minutesFromMidnight } = instantToIst(instant);
  const step = BOOKING_RULES.stepMinutes;
  const floor = istToInstant(day, Math.floor(minutesFromMidnight / step) * step);
  return side === 'floor' || Date.parse(floor) === Date.parse(instant)
    ? floor
    : addMinutes(floor, step);
}

function nextEvening(now: IsoInstant): IsoInstant {
  const { day } = instantToIst(now);
  const today = istToInstant(day, EVENING_MINUTES);
  return minutesBetween(now, today) > 0 ? today : istToInstant(addDays(day, 1), EVENING_MINUTES);
}
