import { z } from 'zod';

export const PartnerErrorCode = z.enum([
  'auth_required',
  'not_found',
  'forbidden',
  'invalid_input',
  'conflict',
  'last_owner',
  'not_ready',
  'invalid_state',
  'not_enough_seats',
  'seat_conflict',
  'unknown',
]);
export type PartnerErrorCode = z.infer<typeof PartnerErrorCode>;

/** Developer-facing defaults; user copy lives in the apps, keyed by `code`. */
const DEFAULT_MESSAGES: Readonly<Record<PartnerErrorCode, string>> = {
  auth_required: 'authentication required',
  not_found: 'not found, or no role at this cafe',
  forbidden: 'not allowed for this role',
  invalid_input: 'invalid input',
  conflict: 'conflicts with an existing booking, name or member',
  last_owner: 'a cafe keeps at least one owner',
  not_ready: 'the cafe is missing something this step needs',
  invalid_state: 'invalid state transition',
  not_enough_seats: 'not enough free stations',
  seat_conflict: 'seat conflict, safe to retry once',
  unknown: 'unknown partner failure',
};

/**
 * A business failure of a partner function, thrown by `@gog/data/partner` after mapping the SQLSTATE
 * (`GG010` → `forbidden`, …; spec 03 and 04). Built like `BookingError`: `retryable` is true only for
 * `seat_conflict`.
 */
export class PartnerError extends Error {
  readonly code: PartnerErrorCode;
  readonly retryable: boolean;

  constructor(code: PartnerErrorCode, message?: string, options?: ErrorOptions) {
    super(message ?? DEFAULT_MESSAGES[code], options);
    this.name = 'PartnerError';
    this.code = code;
    this.retryable = code === 'seat_conflict';
  }
}
