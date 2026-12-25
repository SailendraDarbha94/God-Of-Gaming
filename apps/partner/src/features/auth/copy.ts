import { FIXTURE_OTP } from '@gog/data/auth';
import { DataError } from '@gog/data/partner';

import { isOffline } from '@/lib/errors';

/** Sign-in copy (docs/spec/09-partner-app.md, Copy: plain Indian English). */
export const copy = {
  title: 'Sign in',
  lead: 'For cafe owners and staff. Use the mobile number your cafe, or the founder, added for you.',
  phoneLabel: 'Mobile number',
  phonePrefix: '+91',
  phoneHint: 'Ten digits. +91 is added for you.',
  sendCode: 'Send code',
  sendingCode: 'Sending…',
  codeTitle: 'Enter the code',
  codeLabel: 'Six-digit code',
  signIn: 'Sign in',
  signingIn: 'Signing in…',
  resendCode: 'Resend code',
  changeNumber: 'Change number',
  codeResent: 'We sent a new code.',
  terms: 'Partner terms',
  privacy: 'Privacy',
  sampleHint: `Sample data: any number works, with the code ${FIXTURE_OTP}.`,
  invalidPhone: 'Enter a ten-digit Indian mobile number.',
  incompleteCode: 'Enter all six digits of the code.',
  offline: 'No connection. Check the internet and try again.',
  rateLimited: 'Too many tries. Wait a minute, then try again.',
  sendFailed: "We couldn't send a code to this number. Check it and try again.",
  verifyFailed: "That code didn't work. Check it, or ask for a new one.",
} as const;

export function codeSentTo(phone: string): string {
  return `We sent it by SMS to ${phone}.`;
}

export function resendIn(seconds: number): string {
  return `Resend in ${seconds} s`;
}

export type SignInStep = 'send' | 'verify';

/** A refused step in words: about the connection or the wait when that is what is wrong. */
export function signInErrorMessage(error: unknown, step: SignInStep): string {
  if (isOffline(error)) {
    return copy.offline;
  }
  if (error instanceof DataError && error.code === 'rate_limited') {
    return copy.rateLimited;
  }
  switch (step) {
    case 'send':
      return copy.sendFailed;
    case 'verify':
      return copy.verifyFailed;
  }
}
