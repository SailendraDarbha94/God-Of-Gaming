import { z } from 'zod';
import { BOOKING_RULES, IST_OFFSET_MINUTES } from './constants';
import { CafeRef, type Cafe } from './entities';
import { BookingSource, BookingStatus, StationKind } from './enums';
import { splitPlayers, stationRatePaise, type Squad, type StationRates } from './pricing';
import { err, ok, type Result } from './result';
import { IsoInstant, LocalDate, Minutes, Paise, Uuid } from './scalars';
import { addMinutes } from './time';

/**
 * Booking entities and rules (spec 02 §Entities, §Pure functions). The same numbers are enforced
 * by `create_booking` in SQL (spec 03); this module lets the app reject a request before the round
 * trip and compute the price the database will charge.
 */

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const AvailabilitySlot = z.object({
  startsAt: IsoInstant,
  freeSeats: z.number().int().nonnegative(),
});
export type AvailabilitySlot = z.infer<typeof AvailabilitySlot>;

/** `day` is the opening day in IST (see `hours.ts`); `stepMinutes` defaults to 30 downstream. */
export const AvailabilityRequest = z.object({
  tierId: Uuid,
  day: LocalDate,
  durationMinutes: Minutes,
  stepMinutes: Minutes.optional(),
});
export type AvailabilityRequest = z.infer<typeof AvailabilityRequest>;

export const BookingRequest = z.object({
  cafeId: Uuid,
  tierId: Uuid,
  startsAt: IsoInstant,
  durationMinutes: Minutes,
  seatCount: z.number().int(),
  /** How many play in all, where the tier's price depends on it; null where it does not (`hasRateFor`). */
  playerCount: z.number().int().nullable(),
});
export type BookingRequest = z.infer<typeof BookingRequest>;

export const BookingSeat = z.object({
  stationId: Uuid,
  stationLabel: z.string(),
  releasedAt: IsoInstant.nullable(),
});
export type BookingSeat = z.infer<typeof BookingSeat>;

/**
 * `cafe`, `tier`, `seats[].stationLabel` and the rates are the values copied at hold time, not live
 * catalog values, so a booking is self-contained and later price or name changes do not
 * alter it (spec 02, 03).
 */
export const Booking = z.object({
  id: Uuid,
  cafe: CafeRef,
  tier: z.object({ id: Uuid, name: z.string(), kind: StationKind }),
  status: BookingStatus,
  startsAt: IsoInstant,
  endsAt: IsoInstant,
  seatCount: z.number().int(),
  playerCount: z.number().int().nullable(),
  hourlyRatePaise: Paise,
  groupRatesPaise: z.array(Paise),
  totalPaise: Paise,
  lockFeePaise: Paise,
  holdExpiresAt: IsoInstant.nullable(),
  source: BookingSource,
  seats: z.array(BookingSeat),
  createdAt: IsoInstant,
  /** Why the cafe cancelled it. Null when the player did, and in the answer to the player's own steps. */
  cafeCancelReason: z.string().nullable(),
});
export type Booking = z.infer<typeof Booking>;

export type ValidationIssueCode =
  | 'invalid_shape'
  | 'duration_out_of_range'
  | 'duration_not_multiple_of_step'
  | 'seat_count_out_of_range'
  | 'start_not_aligned'
  | 'start_too_soon'
  | 'start_too_far';

export interface ValidationIssue {
  /** Dotted field path, empty for the request as a whole. */
  path: string;
  code: ValidationIssueCode;
  message: string;
}

export interface BookingRequestOptions {
  /** The shortest notice a start needs; the global five minutes unless a cafe asks for more. */
  minLeadMinutes?: Minutes | undefined;
}

/** The notice a start at this cafe needs: its own, and never less than the global minimum (ADR 0016). */
export function effectiveLeadMinutes(cafe: Pick<Cafe, 'appNoticeMinutes'>): Minutes {
  return Math.max(BOOKING_RULES.minLeadMinutes, cafe.appNoticeMinutes);
}

/**
 * Parses an untrusted request and applies the booking rules. Shape errors come back alone (the
 * rules need a shape to run on); otherwise every failed rule is reported at once.
 */
export function validateBookingRequest(
  req: unknown,
  now: IsoInstant,
  options: BookingRequestOptions = {},
): Result<BookingRequest, ValidationIssue[]> {
  const parsed = BookingRequest.safeParse(req);
  if (!parsed.success) {
    return err(
      parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        code: 'invalid_shape' as const,
        message: issue.message,
      })),
    );
  }

  const request = parsed.data;
  const { minMinutes, maxMinutes, stepMinutes, minSeats, maxSeats, maxLeadDays } = BOOKING_RULES;
  const minLeadMinutes = options.minLeadMinutes ?? BOOKING_RULES.minLeadMinutes;
  const issues: ValidationIssue[] = [];

  if (request.durationMinutes < minMinutes || request.durationMinutes > maxMinutes) {
    issues.push({
      path: 'durationMinutes',
      code: 'duration_out_of_range',
      message: `Duration must be between ${minMinutes} and ${maxMinutes} minutes`,
    });
  }
  if (request.durationMinutes % stepMinutes !== 0) {
    issues.push({
      path: 'durationMinutes',
      code: 'duration_not_multiple_of_step',
      message: `Duration must be a multiple of ${stepMinutes} minutes`,
    });
  }
  if (request.seatCount < minSeats || request.seatCount > maxSeats) {
    issues.push({
      path: 'seatCount',
      code: 'seat_count_out_of_range',
      message: `Seat count must be between ${minSeats} and ${maxSeats}`,
    });
  }

  const startMs = Date.parse(request.startsAt);
  const nowMs = Date.parse(now);
  // The start grid is the same 30-minute grid as the duration step. IST is +05:30, a multiple of
  // 30 minutes, so the IST grid and the UTC grid coincide (as `extract(epoch) % 1800` assumes in SQL).
  if ((startMs + IST_OFFSET_MINUTES * MINUTE_MS) % (stepMinutes * MINUTE_MS) !== 0) {
    issues.push({
      path: 'startsAt',
      code: 'start_not_aligned',
      message: `Start must be on a ${stepMinutes}-minute boundary`,
    });
  }
  if (startMs < nowMs + minLeadMinutes * MINUTE_MS) {
    issues.push({
      path: 'startsAt',
      code: 'start_too_soon',
      message: `Start must be at least ${minLeadMinutes} minutes from now`,
    });
  }
  if (startMs > nowMs + maxLeadDays * DAY_MS) {
    issues.push({
      path: 'startsAt',
      code: 'start_too_far',
      message: `Start must be within ${maxLeadDays} days from now`,
    });
  }

  return issues.length > 0 ? err(issues) : ok(request);
}

export interface QuoteInput extends StationRates, Squad {
  durationMinutes: Minutes;
}

export interface Quote {
  totalPaise: Paise;
}

/**
 * Each station at the rate for the players on it, rounded on its own. Throws for a squad the tier has no
 * rate for, which `hasRateFor` tells beforehand.
 *
 * `Math.round` rounds halves up, which equals SQL `round(numeric)` (ties away from zero) for
 * non-negative values, so 8025 paise × 30 min is 4013 on both sides (spec 02, 03).
 */
export function quote(input: QuoteInput): Quote {
  const { seatCount, durationMinutes } = input;
  // One a station where the price does not depend on the players: the hourly rate.
  const totalPaise = splitPlayers(input.playerCount ?? seatCount, seatCount)
    .map((players) => Math.round((stationRatePaise(input, players) * durationMinutes) / 60))
    .reduce((total, paise) => total + paise, 0);
  return { totalPaise };
}

export function holdExpiresAt(
  now: IsoInstant,
  minutes: Minutes = BOOKING_RULES.holdMinutes,
): IsoInstant {
  return addMinutes(now, minutes);
}

/**
 * A hold whose timer has run out at `now`. In the database the row still reads `held` until the sweeper
 * or the next hold on that tier expires it (spec 03), so the screens derive this themselves.
 */
export function hasLapsed(
  booking: Pick<Booking, 'status' | 'holdExpiresAt'>,
  now: IsoInstant,
): boolean {
  return (
    booking.status === 'held' &&
    booking.holdExpiresAt !== null &&
    Date.parse(booking.holdExpiresAt) <= Date.parse(now)
  );
}

/**
 * What a booking reads as on screen: the server's status, except that a lapsed hold reads `expired`
 * ahead of the sweep. A display hint: whether a hold can still be confirmed is the server's verdict.
 */
export function effectiveStatus(
  booking: Pick<Booking, 'status' | 'holdExpiresAt'>,
  now: IsoInstant,
): BookingStatus {
  return hasLapsed(booking, now) ? 'expired' : booking.status;
}

/**
 * What a player shows at the desk and staff search for: the last six hexadecimal characters of the id,
 * in capitals. The last and not the first, because sample ids share a prefix. Two bookings can share a
 * code, though hardly within one cafe's week, so a search shows every match.
 */
export function bookingCode(id: Uuid): string {
  return id.slice(-6).toUpperCase();
}

/** held → confirmed | cancelled | expired; confirmed → cancelled | completed | no_show. */
export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  switch (from) {
    case 'held':
      return to === 'confirmed' || to === 'cancelled' || to === 'expired';
    case 'confirmed':
      return to === 'cancelled' || to === 'completed' || to === 'no_show';
    case 'cancelled':
    case 'expired':
    case 'completed':
    case 'no_show':
      return false;
  }
}
