import { bookingCode, mapsUrlFor, type Booking, type Cafe, type IsoInstant } from '@gog/domain';

import { formatSession } from '../../lib/format';

/** Sharing a booking with the squad (spec 06 §Sharing a booking). */

export const SHARE_LABEL = 'Share with your squad';

export const SHARE_FAILED = 'Could not open the share sheet. Please try again.';

/**
 * A confirmed session, until it ends: a friend who is running late still needs the directions. Not a
 * hold, which may lapse after the message has gone out.
 */
export function isShareable(booking: Booking, now: IsoInstant): boolean {
  return booking.status === 'confirmed' && Date.parse(booking.endsAt) > Date.parse(now);
}

/**
 * The text handed to the share sheet. It carries the booking code because the counter finds a booking
 * by nothing else (ADR 0017), and whoever arrives first may not be the booker. No price and no phone
 * number: the message can be forwarded.
 *
 * `cafe` is `null` when the cafe is no longer listed, so its page would be a dead link, and
 * `undefined` when it could not be loaded; its page still leads to the map then.
 */
export function squadMessage(
  booking: Booking,
  cafe: Pick<Cafe, 'area' | 'mapsUrl' | 'lat' | 'lng'> | null | undefined,
  siteUrl: string,
): string {
  const place = cafe ? `${booking.cafe.name}, ${cafe.area.name}` : booking.cafe.name;
  const pageUrl = cafe === null ? null : cafePageUrl(booking.cafe.slug, siteUrl);
  const links = [
    ...(pageUrl === null ? [] : [`Cafe: ${pageUrl}`]),
    ...(cafe ? [`Directions: ${mapsUrlFor(cafe)}`] : []),
  ];
  return [
    `Gaming at ${place}\n${formatSession(booking.startsAt, booking.endsAt)}`,
    ...(links.length === 0 ? [] : [links.join('\n')]),
    `Got there first? Show code ${bookingCode(booking.id)} at the counter.`,
  ].join('\n\n');
}

/**
 * The cafe's page on the website, which opens in the app where it is installed (spec 06 §Deep links).
 * Only an https site has one to share: a localhost address works on nobody else's phone.
 */
function cafePageUrl(slug: string, siteUrl: string): string | null {
  const url = new URL(`/cafes/${slug}`, siteUrl);
  return url.protocol === 'https:' ? url.toString() : null;
}
