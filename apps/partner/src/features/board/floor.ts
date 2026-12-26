import {
  addDays,
  effectiveStatus,
  instantToIst,
  openingDayOf,
  type IsoInstant,
  type LocalDate,
  type OpeningHours,
  type PartnerBooking,
  type PartnerCafe,
  type PartnerTier,
  type Station,
  type Uuid,
} from '@gog/domain';

/** A booking or block on one station, with that station's own times. */
export interface Occupancy {
  booking: PartnerBooking;
  startsAt: IsoInstant;
  endsAt: IsoInstant;
}

export type StationState =
  { kind: 'free' } | { kind: 'in_use'; by: Occupancy } | { kind: 'out_of_service' };

export interface FloorStation {
  station: Station;
  state: StationState;
  /** What starts on it next, if that is still today. */
  next: Occupancy | null;
  /** When the next one starts, today or not; `null` when nothing on the board follows. */
  freeUntil: IsoInstant | null;
}

export interface FloorTier {
  tier: PartnerTier;
  stations: FloorStation[];
}

export interface BoardDay {
  day: LocalDate;
  bookings: PartnerBooking[];
}

/** Whether it keeps its stations: a cancelled or finished booking, or a hold that ran out, does not. */
export function isTakingUp(booking: PartnerBooking, now: IsoInstant): boolean {
  const status = effectiveStatus(booking, now);
  return status === 'held' || status === 'confirmed';
}

/** The floor as it is at `now`: every station of the cafe, what is on it and what comes next. */
export function floorOf(
  { tiers, hours }: Pick<PartnerCafe, 'tiers' | 'hours'>,
  bookings: readonly PartnerBooking[],
  now: IsoInstant,
): FloorTier[] {
  const today = openingDayOf(hours, now);
  const nowMs = Date.parse(now);
  const occupancies = bookings
    .filter((booking) => isTakingUp(booking, now))
    .flatMap((booking) =>
      booking.seats
        .filter((seat) => seat.releasedAt === null && Date.parse(seat.endsAt) > nowMs)
        .map(({ stationId, startsAt, endsAt }) => ({ stationId, booking, startsAt, endsAt })),
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  return tiers.map((tier) => ({
    tier,
    stations: tier.stations.map((station) => {
      const here = occupancies.filter(({ stationId }) => stationId === station.id);
      const current = here.find(({ startsAt }) => Date.parse(startsAt) <= nowMs);
      const next = here.find(({ startsAt }) => Date.parse(startsAt) > nowMs);
      return {
        station,
        state: !station.isActive
          ? { kind: 'out_of_service' }
          : current === undefined
            ? { kind: 'free' }
            : { kind: 'in_use', by: current },
        next: next !== undefined && openingDayOf(hours, next.startsAt) === today ? next : null,
        freeUntil: next?.startsAt ?? null,
      };
    }),
  }));
}

/** Whether the board has something on a station at any moment of `[startsAt, endsAt)`. */
export function isTakenDuring(
  bookings: readonly PartnerBooking[],
  stationId: Uuid,
  { startsAt, endsAt }: { startsAt: IsoInstant; endsAt: IsoInstant },
  now: IsoInstant,
): boolean {
  return bookings.some(
    (booking) =>
      isTakingUp(booking, now) &&
      booking.seats.some(
        (seat) =>
          seat.stationId === stationId &&
          seat.releasedAt === null &&
          Date.parse(seat.startsAt) < Date.parse(endsAt) &&
          Date.parse(seat.endsAt) > Date.parse(startsAt),
      ),
  );
}

/**
 * The bookings of the board's range by opening day, today first and always there. A hold that ran out was
 * never a booking, so it is left out; one that began before today and is still in range counts as today's.
 */
export function boardDays(
  hours: OpeningHours[],
  bookings: readonly PartnerBooking[],
  range: { to: IsoInstant },
  now: IsoInstant,
): BoardDay[] {
  const today = openingDayOf(hours, now);
  const byDay = new Map<LocalDate, PartnerBooking[]>([[today, []]]);
  const listed = bookings
    .filter(
      (booking) =>
        effectiveStatus(booking, now) !== 'expired' &&
        // Beyond the range there are only the ones nobody has seen, which the banner shows.
        Date.parse(booking.startsAt) < Date.parse(range.to),
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  for (const booking of listed) {
    const opened = openingDayOf(hours, booking.startsAt);
    const day = opened < today ? today : opened;
    byDay.set(day, [...(byDay.get(day) ?? []), booking]);
  }
  return [...byDay].map(([day, inDay]) => ({ day, bookings: inDay }));
}

/** Whether a weekday alone says which day it is: it names another one from the seventh day on. */
export function isWithinWeek(instant: IsoInstant, now: IsoInstant): boolean {
  return instantToIst(instant).day < addDays(instantToIst(now).day, 7);
}
