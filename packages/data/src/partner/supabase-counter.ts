import type { IsoInstant, PartnerBooking, Uuid } from '@gog/domain';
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

  async listUnacknowledged(olderThanMinutes: number): Promise<PartnerBooking[]> {
    const { data, error } = await this.client.rpc('operator_unacknowledged_bookings', {
      p_older_than_minutes: olderThanMinutes,
    });
    if (error !== null) {
      throw partnerFailure('operator_unacknowledged_bookings', error);
    }
    return parseRows(data, 'operator_unacknowledged_bookings result').map(toPartnerBooking);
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
