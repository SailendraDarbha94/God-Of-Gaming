import { PartnerError, type PartnerErrorCode } from '@gog/domain';
import {
  dataErrorFromPostgrest,
  isTransportFailure,
  type DataError,
  type PostgrestFailure,
} from '../errors';

/**
 * SQLSTATE and PostgREST codes to `PartnerErrorCode` (spec 03 §Error codes, spec 04). `42501` and the
 * JWT failures mean a missing session, as for bookings: the partner functions are granted to
 * `authenticated` only.
 */
const CODE_MAP: Readonly<Record<string, PartnerErrorCode>> = {
  GG001: 'auth_required',
  GG004: 'not_enough_seats',
  GG005: 'seat_conflict',
  GG007: 'not_found',
  GG008: 'invalid_state',
  GG010: 'forbidden',
  GG011: 'invalid_input',
  GG012: 'conflict',
  GG013: 'last_owner',
  GG014: 'not_ready',
  42501: 'auth_required',
  PGRST301: 'auth_required',
  PGRST302: 'auth_required',
  PGRST303: 'auth_required',
  PGRST116: 'not_found',
};

/** Anything not in the table is `unknown`; the PostgREST error travels along as `cause`. */
export function mapPartnerError(error: PostgrestFailure): PartnerError {
  return new PartnerError(CODE_MAP[error.code] ?? 'unknown', error.message, { cause: error });
}

/** A request that never got a response stays a `DataError`; every answered error is a business code. */
export function partnerFailure(what: string, error: PostgrestFailure): DataError | PartnerError {
  return isTransportFailure(error) ? dataErrorFromPostgrest(what, error) : mapPartnerError(error);
}
