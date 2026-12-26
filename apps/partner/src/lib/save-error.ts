import { PartnerError, type PartnerErrorCode } from '@gog/domain';

import { isOffline } from './errors';

/** What a refused change says unless the screen knows better (docs/spec/09-partner-app.md, Errors). */
const REFUSALS: Readonly<Partial<Record<PartnerErrorCode, string>>> = {
  auth_required: 'Your sign-in has ended. Sign out from the Account menu, then sign in again.',
  forbidden: "Your role can't do this. Ask an owner.",
  not_found: 'This is no longer there. Someone may have removed it.',
  invalid_input: 'Something here is not allowed. Check it and try again.',
  invalid_state: 'This has changed in the meantime. Look at it again, then try once more.',
  last_owner: 'Add another owner first.',
};

/** Why a change was not saved, in words; `refusals` replaces the general ones by code. */
export function saveErrorMessage(
  error: unknown,
  refusals: Readonly<Partial<Record<PartnerErrorCode, string>>> = {},
): string {
  if (isOffline(error)) {
    return 'No connection. Nothing was saved.';
  }
  const known =
    error instanceof PartnerError ? { ...REFUSALS, ...refusals }[error.code] : undefined;
  return known ?? 'Something went wrong on our side. Nothing was saved. Try again in a minute.';
}
