import {
  addMinutes,
  COUNTER_RULES,
  isUnacknowledged,
  OPERATOR_RULES,
  PartnerError,
  validateCafeCancellation,
  validateCounterBlock,
  type CounterBlockInput,
  type IsoInstant,
  type Minutes,
  type PartnerBooking,
  type PartnerBookingSeat,
  type PartnerRole,
  type PartnerTier,
  type Station,
  type Uuid,
} from '@gog/domain';
import { instantFromEpochMs } from '../columns';
import { settle } from '../fixtures/settle';
import {
  BookingRow,
  NEW_COUNTER_COLUMNS,
  toPartnerBooking,
  type StoredBooking,
} from '../fixtures/stored-booking';
import { byLabel, releaseSeats } from '../fixtures/world';
import { accepted, FixturePartnerSource } from './fixture-source';
import type { CounterRepository } from './repositories';

const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_HOUR = 60;
const MINUTE_MS = 60_000;
/** A week, the furthest back `operator_cafe_cancellations` looks. */
const LONGEST_SINCE_HOURS = 168;

const COUNTER: readonly PartnerRole[] = ['owner', 'staff', 'operator'];

/** The counter and operator functions of spec 03 over a fixture world, step by step; no audit log. */
export class FixtureCounterRepository extends FixturePartnerSource implements CounterRepository {
  listBookings(
    cafeId: Uuid,
    { from, to }: { from: IsoInstant; to: IsoInstant },
  ): Promise<PartnerBooking[]> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), cafeId, COUNTER);
      const fromMs = Date.parse(from);
      const toMs = Date.parse(to);
      const longest = Date.parse(addMinutes(from, COUNTER_RULES.boardMaxDays * MINUTES_PER_DAY));
      if (fromMs >= toMs || toMs > longest) {
        throw new PartnerError(
          'invalid_input',
          `range: must be longer than nothing and at most ${COUNTER_RULES.boardMaxDays} days`,
        );
      }
      const now = this.now();
      this.world.sweep(now);
      return this.world
        .partnerBookings()
        .filter(
          (booking) =>
            booking.cafe.id === cafeId &&
            ((Date.parse(booking.startsAt) < toMs && Date.parse(booking.endsAt) > fromMs) ||
              isUnacknowledged(booking, now)),
        );
    });
  }

  acknowledge(cafeId: Uuid, bookingIds: Uuid[]): Promise<number> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), cafeId, ['owner', 'staff']);
      if (bookingIds.length > COUNTER_RULES.acknowledgeMaxIds) {
        throw new PartnerError(
          'invalid_input',
          `bookings: must be a list of at most ${COUNTER_RULES.acknowledgeMaxIds} ids`,
        );
      }
      const unseen = [...new Set(bookingIds)].flatMap((id) => {
        const stored = this.world.bookings.get(id);
        return stored?.booking.cafe.id === cafeId &&
          stored.booking.source === 'app' &&
          stored.counter.acknowledgedAt === null
          ? [stored]
          : [];
      });
      for (const stored of unseen) {
        stored.counter = { ...stored.counter, acknowledgedAt: this.now() };
      }
      return unseen.length;
    });
  }

  createBlock(input: CounterBlockInput): Promise<PartnerBooking> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), input.cafeId, COUNTER);
      const now = this.now();
      const block = accepted(validateCounterBlock(input, now));
      const cafe = this.world.cafe(block.cafeId);
      const tier = cafe.tiers.find((candidate) => candidate.id === block.tierId);
      if (tier === undefined) {
        throw new PartnerError('invalid_input', 'tier: is not one of this cafe');
      }
      const startsAt = instantFromEpochMs(
        block.startsAt === null
          ? Math.floor(Date.parse(now) / MINUTE_MS) * MINUTE_MS
          : Date.parse(block.startsAt),
      );
      const endsAt = addMinutes(startsAt, block.durationMinutes);
      this.world.sweep(now);
      const stations = this.stationsFor(block, tier, startsAt, endsAt);
      const stored: StoredBooking = {
        userId: null,
        phone: null,
        booking: BookingRow.parse({
          id: this.world.nextId('booking'),
          cafe: { id: cafe.id, slug: cafe.slug, name: cafe.name },
          tier: { id: tier.id, name: tier.name, kind: tier.kind },
          status: 'confirmed',
          startsAt,
          endsAt,
          seatCount: stations.length,
          playerCount: null,
          hourlyRatePaise: 0,
          groupRatesPaise: [],
          totalPaise: 0,
          lockFeePaise: 0,
          holdExpiresAt: null,
          source: 'counter',
          seats: stations.sort(byLabel).map(({ id, label }) => ({
            stationId: id,
            stationLabel: label,
            startsAt,
            endsAt,
            releasedAt: null,
          })),
          createdAt: now,
          cafeCancelReason: null,
        }),
        counter: {
          ...NEW_COUNTER_COLUMNS,
          blockKind: block.kind,
          note: block.note,
          acknowledgedAt: now,
        },
      };
      this.world.bookings.set(stored.booking.id, stored);
      return toPartnerBooking(stored);
    });
  }

  extendBlock(bookingId: Uuid, minutes: Minutes): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking } = stored;
      const now = this.now();
      if (booking.source !== 'counter') {
        throw new PartnerError(
          'invalid_state',
          'an app booking is not extended, block the station after it',
        );
      }
      if (booking.status !== 'confirmed') {
        throw new PartnerError('invalid_state', `the block is ${booking.status}`);
      }
      const { extendAfterEndMinutes, extendMinMinutes, extendMaxMinutes, blockStepMinutes } =
        COUNTER_RULES;
      const until = addMinutes(booking.endsAt, extendAfterEndMinutes);
      if (Date.parse(until) < Date.parse(now)) {
        throw new PartnerError(
          'invalid_state',
          `the block ended more than ${extendAfterEndMinutes} minutes ago`,
        );
      }
      if (
        !(minutes >= extendMinMinutes && minutes <= extendMaxMinutes) ||
        minutes % blockStepMinutes !== 0
      ) {
        throw new PartnerError(
          'invalid_input',
          `minutes: must be ${extendMinMinutes} to ${extendMaxMinutes}, in steps of ${blockStepMinutes}`,
        );
      }
      const endsAt = addMinutes(booking.endsAt, minutes);
      this.world.sweep(now);
      const [first] = booking.seats
        .filter((seat) => seat.releasedAt === null)
        .flatMap(({ stationId, stationLabel }) =>
          this.world
            .seatsOnStation(stationId, booking.endsAt, endsAt)
            .map(({ startsAt }) => ({ stationLabel, startsAt })),
        )
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      if (first !== undefined) {
        throw new PartnerError(
          'not_enough_seats',
          `${first.stationLabel} is taken from ${first.startsAt}`,
        );
      }
      stored.booking = {
        ...booking,
        endsAt,
        seats: booking.seats.map((seat) => (seat.releasedAt === null ? { ...seat, endsAt } : seat)),
      };
      return toPartnerBooking(stored);
    });
  }

  checkIn(bookingId: Uuid): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking, counter } = stored;
      const now = this.now();
      this.requireAwaited(stored, now);
      const { checkInEarlyMinutes } = COUNTER_RULES;
      if (Date.parse(now) < Date.parse(addMinutes(booking.startsAt, -checkInEarlyMinutes))) {
        throw new PartnerError(
          'invalid_state',
          `check-in opens ${checkInEarlyMinutes} minutes before the start`,
        );
      }
      stored.counter = {
        ...counter,
        checkedInAt: now,
        acknowledgedAt: counter.acknowledgedAt ?? now,
      };
      return toPartnerBooking(stored);
    });
  }

  markNoShow(bookingId: Uuid): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking, counter } = stored;
      const now = this.now();
      this.requireAwaited(stored, now);
      const grace =
        counter.noShowGraceMinutes ?? this.world.cafe(booking.cafe.id).noShowGraceMinutes;
      if (Date.parse(now) < Date.parse(addMinutes(booking.startsAt, grace))) {
        throw new PartnerError(
          'invalid_state',
          `the squad has ${grace} minutes after the start to come`,
        );
      }
      stored.booking = { ...booking, status: 'no_show', seats: releaseSeats(booking.seats, now) };
      stored.counter = { ...counter, closedAt: now };
      return toPartnerBooking(stored);
    });
  }

  moveSeat(bookingId: Uuid, fromStationId: Uuid, toStationId: Uuid): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking } = stored;
      const now = this.now();
      if (booking.status !== 'confirmed') {
        throw new PartnerError('invalid_state', `the booking is ${booking.status}`);
      }
      if (Date.parse(booking.endsAt) <= Date.parse(now)) {
        throw new PartnerError('invalid_state', 'the booking has ended');
      }
      const seat = booking.seats.find(
        (candidate) => candidate.stationId === fromStationId && candidate.releasedAt === null,
      );
      if (seat === undefined) {
        throw new PartnerError('invalid_input', 'from_station: is not one the booking holds');
      }
      const target = this.world.locateStation(toStationId);
      if (target?.tier.id !== booking.tier.id || !target.station.isActive) {
        throw new PartnerError(
          'invalid_input',
          'to_station: must be a station of this tier that is in service',
        );
      }
      const { label } = target.station;
      if (booking.seats.some((other) => other.stationId === toStationId)) {
        throw new PartnerError(
          'invalid_input',
          `to_station: the booking has been on ${label} already`,
        );
      }
      const hasStarted = Date.parse(seat.startsAt) <= Date.parse(now);
      const moved: PartnerBookingSeat = {
        ...seat,
        stationId: toStationId,
        stationLabel: label,
        startsAt: hasStarted ? now : seat.startsAt,
      };
      if (this.world.seatsOnStation(toStationId, moved.startsAt, moved.endsAt).length > 0) {
        throw new PartnerError('not_enough_seats', `${label} is taken then`);
      }
      const seats = booking.seats.flatMap((other) => {
        if (other !== seat) {
          return [other];
        }
        return hasStarted ? [{ ...seat, releasedAt: now }, moved] : [moved];
      });
      stored.booking = {
        ...booking,
        seats: seats.sort((a, b) => a.stationLabel.localeCompare(b.stationLabel, 'en')),
      };
      return toPartnerBooking(stored);
    });
  }

  complete(bookingId: Uuid): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking, counter } = stored;
      if (booking.status !== 'confirmed') {
        throw new PartnerError('invalid_state', `the booking is ${booking.status}`);
      }
      if (booking.source === 'app' && counter.checkedInAt === null) {
        throw new PartnerError('invalid_state', 'the booking was not checked in');
      }
      const now = this.now();
      const isEarly = Date.parse(now) < Date.parse(booking.endsAt);
      stored.booking = {
        ...booking,
        status: 'completed',
        seats: isEarly ? releaseSeats(booking.seats, now) : booking.seats,
      };
      stored.counter = { ...counter, closedAt: now };
      return toPartnerBooking(stored);
    });
  }

  cancelAsCafe(bookingId: Uuid, reason: string | null): Promise<PartnerBooking> {
    return settle(() => {
      const stored = this.requireBooking(bookingId);
      const { booking, counter } = stored;
      const now = this.now();
      if (booking.status !== 'held' && booking.status !== 'confirmed') {
        throw new PartnerError('invalid_state', `the booking is ${booking.status}`);
      }
      if (counter.checkedInAt !== null) {
        throw new PartnerError('invalid_state', 'the booking was checked in');
      }
      if (Date.parse(booking.endsAt) <= Date.parse(now)) {
        throw new PartnerError('invalid_state', 'the booking has ended');
      }
      const given = accepted(validateCafeCancellation({ reason }, booking.source));
      stored.booking = {
        ...booking,
        status: 'cancelled',
        seats: releaseSeats(booking.seats, now),
      };
      stored.counter = { ...counter, cancelReason: given.reason, closedAt: now };
      return toPartnerBooking(stored);
    });
  }

  listUnacknowledged(olderThanMinutes: number): Promise<PartnerBooking[]> {
    return settle(() => {
      this.requireOperator();
      if (!(olderThanMinutes >= 0 && olderThanMinutes <= MINUTES_PER_DAY)) {
        throw new PartnerError('invalid_input', `minutes: must be from 0 to ${MINUTES_PER_DAY}`);
      }
      const now = this.now();
      const latest = Date.parse(addMinutes(now, -olderThanMinutes));
      return this.world
        .partnerBookings()
        .filter(
          (booking) => isUnacknowledged(booking, now) && Date.parse(booking.createdAt) <= latest,
        );
    });
  }

  listCafeCancellations(sinceHours: number): Promise<PartnerBooking[]> {
    return settle(() => {
      this.requireOperator();
      if (!(sinceHours >= 1 && sinceHours <= LONGEST_SINCE_HOURS)) {
        throw new PartnerError('invalid_input', `hours: must be from 1 to ${LONGEST_SINCE_HOURS}`);
      }
      const now = this.now();
      const since = Date.parse(addMinutes(now, -sinceHours * MINUTES_PER_HOUR));
      const anHourAgo = Date.parse(addMinutes(now, -MINUTES_PER_HOUR));
      return this.world
        .partnerBookings()
        .filter(
          ({ source, status, cancelReason, closedAt, startsAt }) =>
            source === 'app' &&
            status === 'cancelled' &&
            cancelReason !== null &&
            closedAt !== null &&
            Date.parse(closedAt) >= since &&
            Date.parse(startsAt) > anHourAgo,
        );
    });
  }

  bookerPhone(bookingId: Uuid): Promise<string> {
    return settle(() => {
      this.requireOperator();
      const stored = this.world.bookings.get(bookingId);
      if (stored === undefined) {
        throw new PartnerError('not_found', 'booking not found');
      }
      const { booking, phone } = stored;
      if (booking.source !== 'app') {
        throw new PartnerError('invalid_state', 'a counter block has no booker');
      }
      const hours = OPERATOR_RULES.bookerPhoneWindowHours;
      const until = Date.parse(addMinutes(booking.endsAt, hours * MINUTES_PER_HOUR));
      if (until <= Date.parse(this.now())) {
        throw new PartnerError('invalid_state', `the booking ended more than ${hours} hours ago`);
      }
      if (phone === null) {
        throw new PartnerError('not_found', 'the booker has no phone number');
      }
      return phone;
    });
  }

  /** `create_counter_block` step 3: the named stations, or free ones the app does not sell first. */
  private stationsFor(
    { stationIds, seatCount }: CounterBlockInput,
    tier: PartnerTier,
    startsAt: IsoInstant,
    endsAt: IsoInstant,
  ): Station[] {
    const active = tier.stations.filter((station) => station.isActive).sort(byLabel);
    const free = this.world.freeStations(active, startsAt, endsAt);
    if (stationIds !== null) {
      const named = active.filter((station) => stationIds.includes(station.id));
      if (named.length < stationIds.length) {
        throw new PartnerError(
          'invalid_input',
          'stations: each must be a station of this tier that is in service',
        );
      }
      const taken = named.find((station) => !free.includes(station));
      if (taken !== undefined) {
        throw new PartnerError('not_enough_seats', `${taken.label} is taken then`);
      }
      return named;
    }
    const wanted = seatCount ?? 0;
    if (free.length < wanted) {
      throw new PartnerError('not_enough_seats', `only ${free.length} free then`);
    }
    return [
      ...free.filter((station) => !station.isAppBookable),
      ...free.filter((station) => station.isAppBookable),
    ].slice(0, wanted);
  }

  /** The row first, then the caller's role at its cafe, so a stranger cannot tell the two apart. */
  private requireBooking(bookingId: Uuid): StoredBooking {
    const caller = this.requireCaller();
    this.world.sweep(this.now());
    const stored = this.world.bookings.get(bookingId);
    if (stored === undefined) {
      throw new PartnerError('not_found', 'booking not found');
    }
    this.world.requireCafeRole(caller, stored.booking.cafe.id, COUNTER);
    return stored;
  }

  /** What a check-in and a no-show have in common: an app booking whose squad is still to be accounted for. */
  private requireAwaited({ booking, counter }: StoredBooking, now: IsoInstant): void {
    if (booking.source !== 'app') {
      throw new PartnerError('invalid_state', 'a counter block has no squad');
    }
    if (booking.status !== 'confirmed') {
      throw new PartnerError('invalid_state', `the booking is ${booking.status}`);
    }
    if (counter.checkedInAt !== null) {
      throw new PartnerError('invalid_state', 'the booking was checked in');
    }
    const { resolveWithinHours } = COUNTER_RULES;
    const until = Date.parse(addMinutes(booking.endsAt, resolveWithinHours * MINUTES_PER_HOUR));
    if (until <= Date.parse(now)) {
      throw new PartnerError(
        'invalid_state',
        `the booking ended more than ${resolveWithinHours} hours ago`,
      );
    }
  }

  private requireOperator(): void {
    if (!this.world.isPlatformOperator(this.requireCaller())) {
      throw new PartnerError('forbidden', 'operators only');
    }
  }
}
