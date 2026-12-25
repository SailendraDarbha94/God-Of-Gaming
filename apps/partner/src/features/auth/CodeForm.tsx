'use client';

import { formatPhoneDigits, phoneDigits } from '@gog/domain';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { codeSentTo, copy, resendIn } from './copy';
import { useSecondsUntil } from './useSecondsUntil';

const CODE_LENGTH = 6;

interface Props {
  /** The number the code went to, in E.164 form; shown grouped so a typo is easy to spot. */
  phone: string;
  /** When a new code may be asked for, in epoch milliseconds. */
  resendAtMs: number;
  isVerifying: boolean;
  /** A new code is being asked for. It does not hold up the form: a code may already have arrived. */
  isSending: boolean;
  /** Why the last request failed, already in words. */
  error: string | null;
  /** Said once a new code is on its way. */
  notice: string | null;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangeNumber: () => void;
}

export function CodeForm({
  phone,
  resendAtMs,
  isVerifying,
  isSending,
  error,
  notice,
  onSubmit,
  onResend,
  onChangeNumber,
}: Props) {
  const codeId = useId();
  const errorId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [isIncomplete, setIsIncomplete] = useState(false);
  const secondsLeft = useSecondsUntil(resendAtMs);
  const isBusy = isVerifying || isSending;
  const message = isIncomplete ? copy.incompleteCode : error;

  // The step replaces the one that had focus, and the code is the only thing to do next.
  useEffect(() => {
    field.current?.focus();
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isVerifying) {
      return;
    }
    const isComplete = code.length === CODE_LENGTH;
    setIsIncomplete(!isComplete);
    field.current?.focus();
    if (isComplete) {
      onSubmit(code);
    }
  };

  return (
    <>
      <h1 className="page-title">{copy.codeTitle}</h1>
      <p className="text-muted mt-2">{codeSentTo(formatPhoneDigits(phoneDigits(phone)))}</p>
      <form className="mt-8" onSubmit={submit} noValidate>
        <label htmlFor={codeId} className="block text-sm font-semibold">
          {copy.codeLabel}
        </label>
        <input
          ref={field}
          id={codeId}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          // No maxLength: it would cut a pasted "123 456" before the space is dropped.
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
            setIsIncomplete(false);
          }}
          aria-describedby={errorId}
          aria-invalid={message !== null}
          className="field font-display mt-2 text-center text-xl tracking-[0.4em]"
        />
        <p id={errorId} role="alert" className="text-danger mt-2 text-sm empty:hidden">
          {message}
        </p>
        <button
          type="submit"
          aria-disabled={isVerifying}
          className="btn btn-primary mt-6 w-full aria-disabled:opacity-60"
        >
          {isVerifying ? copy.signingIn : copy.signIn}
        </button>
      </form>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={isBusy || secondsLeft > 0}
          onClick={onResend}
          className="btn btn-secondary disabled:text-muted tabular-nums"
        >
          {secondsLeft > 0 ? resendIn(secondsLeft) : copy.resendCode}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onChangeNumber}
          className="btn btn-secondary"
        >
          {copy.changeNumber}
        </button>
      </div>
      <p role="status" className="text-muted mt-4 min-h-5 text-sm">
        {notice}
      </p>
    </>
  );
}
