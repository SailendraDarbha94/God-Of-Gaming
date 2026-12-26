'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { env } from '@/lib/env';
import { isOffline } from '@/lib/errors';
import { getRepositories } from '@/lib/repositories';

import { CodeForm } from './CodeForm';
import { copy, signInErrorMessage } from './copy';
import { PhoneForm } from './PhoneForm';

/** Supabase sends one code per number a minute (docs/spec/09-partner-app.md, Rate limits). */
const RESEND_AFTER_MS = 60_000;

/**
 * Sign-in by phone and code. A right code changes the session, and the shell takes it from there: it
 * leaves this screen for `/` and joins the cafes that invited this number (SessionGate, `useMyCafes`).
 */
export function SignInScreen() {
  /** The number the code went to; `null` on the phone step. */
  const [phone, setPhone] = useState<string | null>(null);
  const [resendAtMs, setResendAtMs] = useState(0);
  const [hasResent, setHasResent] = useState(false);

  const send = useMutation({
    mutationFn: (to: string) => getRepositories().auth.signInWithPhone(to),
    onSuccess: (_result, to) => {
      setHasResent(phone !== null);
      setPhone(to);
      setResendAtMs(Date.now() + RESEND_AFTER_MS);
    },
    onError: (error) => {
      console.error('Could not send the code', error);
      if (!isOffline(error)) {
        // A refusal for asking too soon starts the wait again.
        setResendAtMs(Date.now() + RESEND_AFTER_MS);
      }
    },
  });

  const verify = useMutation({
    mutationFn: (input: { phone: string; code: string }) =>
      getRepositories().auth.verifyOtp(input.phone, input.code),
    onError: (error) => {
      console.error('Could not verify the code', error);
    },
  });

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      {phone === null ? (
        <PhoneForm
          isPending={send.isPending}
          error={send.isError ? signInErrorMessage(send.error, 'send') : null}
          onSubmit={(to) => {
            send.mutate(to);
          }}
        />
      ) : (
        <CodeForm
          phone={phone}
          resendAtMs={resendAtMs}
          // Still signing in after a right code: the shell is about to leave this screen.
          isVerifying={verify.isPending || verify.isSuccess}
          isSending={send.isPending}
          error={
            verify.isError
              ? signInErrorMessage(verify.error, 'verify')
              : send.isError
                ? signInErrorMessage(send.error, 'send')
                : null
          }
          notice={hasResent ? copy.codeResent : null}
          onSubmit={(code) => {
            setHasResent(false);
            verify.mutate({ phone, code });
          }}
          onResend={() => {
            verify.reset();
            setHasResent(false);
            send.mutate(phone);
          }}
          onChangeNumber={() => {
            verify.reset();
            send.reset();
            setPhone(null);
          }}
        />
      )}
      {env.data.source === 'fixtures' ? (
        <p role="note" className="text-muted mt-6 text-sm">
          {copy.sampleHint}
        </p>
      ) : null}
      <p className="mt-8 flex gap-6 text-sm">
        <Link href="/terms" className="text-link">
          {copy.terms}
        </Link>
        <Link href="/privacy" className="text-link">
          {copy.privacy}
        </Link>
      </p>
    </div>
  );
}
