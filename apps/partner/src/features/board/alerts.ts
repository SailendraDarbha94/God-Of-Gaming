import { isUnacknowledged, type IsoInstant, type PartnerBooking } from '@gog/domain';

/** How long the alert waits before it sounds again for bookings that nobody has marked as seen. */
export const ALERT_REPEAT_MS = 60_000;

/** The app bookings nobody has marked as seen, those beyond the board's range included. */
export function newBookings(
  bookings: readonly PartnerBooking[],
  now: IsoInstant,
): PartnerBooking[] {
  return bookings.filter((booking) => isUnacknowledged(booking, now));
}

/**
 * The confirmed bookings of one read that the next read shows as cancelled by the player. A cafe's own
 * cancellation always has a reason, and a hold that was let go was never a booking.
 */
export function cancelledByPlayer(
  before: readonly PartnerBooking[],
  after: readonly PartnerBooking[],
): PartnerBooking[] {
  const confirmed = new Set(
    before
      .filter(({ source, status }) => source === 'app' && status === 'confirmed')
      .map(({ id }) => id),
  );
  return after.filter(
    ({ id, status, cancelReason }) =>
      status === 'cancelled' && cancelReason === null && confirmed.has(id),
  );
}

/** What the alert sounds for, as keys that stay the same from one poll to the next. */
export interface AlertReasons {
  /** Sounds for each and repeats while any is left. */
  untilSeen: readonly string[];
  /** Sounds for each, once. */
  once: readonly string[];
}

/** What the alert has sounded for so far. The time is on any clock that only runs forward. */
export interface AlertState {
  heard: ReadonlySet<string>;
  soundedAtMs: number;
}

export const NOTHING_HEARD: AlertState = { heard: new Set(), soundedAtMs: 0 };

/**
 * Whether to sound the alert at `nowMs`, and how long until it may be due again (`null`: not before the
 * reasons change). Ask only while sound is on, so that what came up in silence sounds once it is.
 */
export function nextAlert(
  last: AlertState,
  { untilSeen, once }: AlertReasons,
  nowMs: number,
): { sounds: boolean; state: AlertState; dueInMs: number | null } {
  const reasons = [...untilSeen, ...once];
  const isNew = reasons.some((reason) => !last.heard.has(reason));
  const isDue = untilSeen.length > 0 && nowMs - last.soundedAtMs >= ALERT_REPEAT_MS;
  const sounds = isNew || isDue;
  const soundedAtMs = sounds ? nowMs : last.soundedAtMs;
  return {
    sounds,
    state: { heard: new Set(reasons), soundedAtMs },
    dueInMs: untilSeen.length > 0 ? soundedAtMs + ALERT_REPEAT_MS - nowMs : null,
  };
}
