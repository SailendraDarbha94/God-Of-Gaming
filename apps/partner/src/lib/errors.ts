import { DataError } from '@gog/data/partner';
import { PartnerError } from '@gog/domain';

/** The request never got an answer, so the connection is what to talk about. */
export function isOffline(error: unknown): boolean {
  return error instanceof DataError && error.code === 'transport';
}

/** The database no longer accepts the session, whatever this tab still believes. */
export function isSignedOutError(error: unknown): boolean {
  return error instanceof PartnerError && error.code === 'auth_required';
}

export function isNotFound(error: unknown): boolean {
  return error instanceof PartnerError && error.code === 'not_found';
}

/** Bookings are in the way, or a name is taken; the screen that asked knows which. */
export function isConflict(error: unknown): boolean {
  return error instanceof PartnerError && error.code === 'conflict';
}
