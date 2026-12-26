import {
  addMinutes,
  COUNTER_RULES,
  isUnacknowledged,
  OPERATOR_RULES,
  PartnerError,
  type IsoInstant,
  type PartnerBooking,
  type Uuid,
} from '@gog/domain';
import { settle } from '../fixtures/settle';
import { FixturePartnerSource } from './fixture-source';
import type { CounterRepository } from './repositories';

const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_HOUR = 60;

/** The counter and operator functions of spec 03 over a fixture world, step by step; no audit log. */
export class FixtureCounterRepository extends FixturePartnerSource implements CounterRepository {
  listBookings(
    cafeId: Uuid,
    { from, to }: { from: IsoInstant; to: IsoInstant },
  ): Promise<PartnerBooking[]> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), cafeId, ['owner', 'staff', 'operator']);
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
      this.world.expireHolds(now);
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

  private requireOperator(): void {
    if (!this.world.isPlatformOperator(this.requireCaller())) {
      throw new PartnerError('forbidden', 'operators only');
    }
  }
}
