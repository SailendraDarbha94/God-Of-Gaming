import {
  PartnerError,
  type CounterBlockInput,
  type IsoInstant,
  type Minutes,
  type PartnerBooking,
  type Uuid,
} from '@gog/domain';
import { z } from 'zod';
import type { DataClient } from '../client';
import { parseOrThrow, parseRows } from '../parse';
import { partnerFailure } from './errors';
import { toPartnerBooking } from './mappers';
import type { CounterRepository } from './repositories';

/** The counter and operator functions of spec 03, which hold every rule and order both lists. */
export class SupabaseCounterRepository implements CounterRepository {
  constructor(private readonly client: DataClient) {}

  async listBookings(
    cafeId: Uuid,
    { from, to }: { from: IsoInstant; to: IsoInstant },
  ): Promise<PartnerBooking[]> {
    const { data, error } = await this.client.rpc('partner_bookings', {
      p_cafe_id: cafeId,
      p_from: from,
      p_to: to,
    });
    if (error !== null) {
      throw partnerFailure('partner_bookings', error);
    }
    return parseRows(data, 'partner_bookings result').map(toPartnerBooking);
  }

  async acknowledge(cafeId: Uuid, bookingIds: Uuid[]): Promise<number> {
    const { data, error } = await this.client.rpc('acknowledge_bookings', {
      p_cafe_id: cafeId,
      p_booking_ids: bookingIds,
    });
    if (error !== null) {
      throw partnerFailure('acknowledge_bookings', error);
    }
    return parseOrThrow(z.number(), data, 'acknowledge_bookings result');
  }

  createBlock(input: CounterBlockInput): Promise<PartnerBooking> {
    return retryingConflict(async () => {
      const { data, error } = await this.client.rpc('create_counter_block', {
        p_cafe_id: input.cafeId,
        p_tier_id: input.tierId,
        p_duration_minutes: input.durationMinutes,
        p_kind: input.kind,
        ...(input.stationIds === null ? {} : { p_station_ids: input.stationIds }),
        ...(input.seatCount === null ? {} : { p_seat_count: input.seatCount }),
        ...(input.startsAt === null ? {} : { p_starts_at: input.startsAt }),
        ...(input.note === null ? {} : { p_note: input.note }),
      });
      if (error !== null) {
        throw partnerFailure('create_counter_block', error);
      }
      return toPartnerBooking(data);
    });
  }

  extendBlock(bookingId: Uuid, minutes: Minutes): Promise<PartnerBooking> {
    return retryingConflict(async () => {
      const { data, error } = await this.client.rpc('extend_counter_block', {
        p_booking_id: bookingId,
        p_minutes: minutes,
      });
      if (error !== null) {
        throw partnerFailure('extend_counter_block', error);
      }
      return toPartnerBooking(data);
    });
  }

  async checkIn(bookingId: Uuid): Promise<PartnerBooking> {
    const { data, error } = await this.client.rpc('check_in_booking', { p_booking_id: bookingId });
    if (error !== null) {
      throw partnerFailure('check_in_booking', error);
    }
    return toPartnerBooking(data);
  }

  async markNoShow(bookingId: Uuid): Promise<PartnerBooking> {
    const { data, error } = await this.client.rpc('mark_no_show', { p_booking_id: bookingId });
    if (error !== null) {
      throw partnerFailure('mark_no_show', error);
    }
    return toPartnerBooking(data);
  }

  moveSeat(bookingId: Uuid, fromStationId: Uuid, toStationId: Uuid): Promise<PartnerBooking> {
    return retryingConflict(async () => {
      const { data, error } = await this.client.rpc('move_booking_seat', {
        p_booking_id: bookingId,
        p_from_station_id: fromStationId,
        p_to_station_id: toStationId,
      });
      if (error !== null) {
        throw partnerFailure('move_booking_seat', error);
      }
      return toPartnerBooking(data);
    });
  }

  async complete(bookingId: Uuid): Promise<PartnerBooking> {
    const { data, error } = await this.client.rpc('complete_booking', { p_booking_id: bookingId });
    if (error !== null) {
      throw partnerFailure('complete_booking', error);
    }
    return toPartnerBooking(data);
  }

  async cancelAsCafe(bookingId: Uuid, reason: string | null): Promise<PartnerBooking> {
    const { data, error } = await this.client.rpc('cafe_cancel_booking', {
      p_booking_id: bookingId,
      ...(reason === null ? {} : { p_reason: reason }),
    });
    if (error !== null) {
      throw partnerFailure('cafe_cancel_booking', error);
    }
    return toPartnerBooking(data);
  }

  async listUnacknowledged(olderThanMinutes: number): Promise<PartnerBooking[]> {
    const { data, error } = await this.client.rpc('operator_unacknowledged_bookings', {
      p_older_than_minutes: olderThanMinutes,
    });
    if (error !== null) {
      throw partnerFailure('operator_unacknowledged_bookings', error);
    }
    return parseRows(data, 'operator_unacknowledged_bookings result').map(toPartnerBooking);
  }

  async listCafeCancellations(sinceHours: number): Promise<PartnerBooking[]> {
    const { data, error } = await this.client.rpc('operator_cafe_cancellations', {
      p_since_hours: sinceHours,
    });
    if (error !== null) {
      throw partnerFailure('operator_cafe_cancellations', error);
    }
    return parseRows(data, 'operator_cafe_cancellations result').map(toPartnerBooking);
  }

  async bookerPhone(bookingId: Uuid): Promise<string> {
    const { data, error } = await this.client.rpc('operator_booker_phone', {
      p_booking_id: bookingId,
    });
    if (error !== null) {
      throw partnerFailure('operator_booker_phone', error);
    }
    return parseOrThrow(z.string(), data, 'operator_booker_phone result');
  }
}

/** Once more on `seat_conflict` (`GG005`, the exclusion-constraint safety net), as `createHold` does. */
async function retryingConflict<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof PartnerError && error.retryable) {
      return await call();
    }
    throw error;
  }
}
