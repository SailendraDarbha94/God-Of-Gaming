import { DataError } from '@gog/data';
import { PartnerError } from '@gog/domain';
import type { AlertButton } from 'react-native';

export type AuthStep = 'send' | 'verify';

/**
 * Sign-in copy keyed by what went wrong (spec 04: the gateway distinguishes `transport`, GoTrue
 * unreachable, from `auth`, the provider refused the step). A player on a flaky connection is told
 * about the connection, not that their number or code is wrong.
 */
export const AUTH_COPY = {
  sendFailed: 'Could not send the code. Check the number and try again.',
  verifyFailed: 'That code did not work. Check it or request a new one.',
  offline: 'Could not reach the sign-in service. Check your connection and try again.',
} as const;

export function authErrorMessage(error: unknown, step: AuthStep): string {
  if (error instanceof DataError && error.code === 'transport') {
    return AUTH_COPY.offline;
  }
  switch (step) {
    case 'send':
      return AUTH_COPY.sendFailed;
    case 'verify':
      return AUTH_COPY.verifyFailed;
  }
}

/**
 * What tapping "Send code" agrees to, in the pieces the form links to the website's pages. A draft
 * until counsel's text replaces it (iteration 2, open decision 10), like the notice it points to.
 */
export const SIGN_IN_CONSENT = {
  before:
    'By tapping Send code you agree that we use your mobile number to sign you in and to run your bookings, as our ',
  privacy: 'privacy notice',
  between: ' says, and you accept our ',
  terms: 'terms',
  after: '. You can delete your account in Profile at any time.',
} as const;

export const DELETE_ACCOUNT_LABEL = 'Delete account';
export const ACCOUNT_DELETED = 'Your account is deleted.';

/**
 * The question asked before the account goes, as the arguments of `Alert.alert`: only the destructive
 * button deletes. It names what goes, a job at a cafe included, because one account serves both apps
 * (ADR 0013).
 */
export function deleteAccountPrompt(
  onDelete: () => void,
): [title: string, message: string, buttons: AlertButton[]] {
  return [
    'Delete your account?',
    'This cannot be undone. Your account and phone number are removed, and bookings that have not started are cancelled. Cafes keep your other bookings without your name or number. If you run or work at a cafe in the partner app, you lose that access too.',
    [
      { text: 'Keep account', style: 'cancel' },
      { text: DELETE_ACCOUNT_LABEL, style: 'destructive', onPress: onDelete },
    ],
  ];
}

export function deleteAccountErrorMessage(error: unknown): string {
  if (error instanceof PartnerError && error.code === 'last_owner') {
    return 'You are the only owner of a cafe. Make someone else an owner in the partner app first, then delete your account.';
  }
  if (error instanceof PartnerError && error.code === 'auth_required') {
    return 'You are no longer signed in. Sign in again to delete your account.';
  }
  if (error instanceof DataError && error.code === 'transport') {
    return 'We could not check that your account was deleted. Check your connection and try again.';
  }
  return 'Your account was not deleted. Please try again.';
}
