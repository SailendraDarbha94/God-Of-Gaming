import type { PartnerBooking } from '@gog/domain';

/** Fewer characters than this would match half the board. */
export const MIN_SEARCH_LENGTH = 4;

/**
 * The app bookings whose code holds what was typed, in any case and with any spaces: all of them, since
 * two can share a code. `null` while there is too little to search by. A counter block has no code that
 * anyone was shown, so it never matches.
 */
export function searchByCode(
  bookings: readonly PartnerBooking[],
  typed: string,
): PartnerBooking[] | null {
  const wanted = typed.replaceAll(/\s/g, '').toUpperCase();
  return wanted.length < MIN_SEARCH_LENGTH
    ? null
    : bookings.filter(({ source, code }) => source === 'app' && code.includes(wanted));
}
