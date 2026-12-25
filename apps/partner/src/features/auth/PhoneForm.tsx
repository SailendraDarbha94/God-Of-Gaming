'use client';

import { normaliseIndianMobileInput, toIndianMobileE164 } from '@gog/domain';
import { useId, useRef, useState, type FormEvent } from 'react';

import { copy } from './copy';

interface Props {
  isPending: boolean;
  /** Why the last request failed, already in words. */
  error: string | null;
  /** Receives the number in E.164 form (`+91…`). */
  onSubmit: (phone: string) => void;
}

/**
 * The number is normalised as it is typed and the field has no maxLength, so autofill of a longer form
 * (+91 98765 43210) is not cut.
 */
export function PhoneForm({ isPending, error, onSubmit }: Props) {
  const phoneId = useId();
  const hintId = useId();
  const errorId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);
  const message = isInvalid ? copy.invalidPhone : error;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) {
      return;
    }
    const phone = toIndianMobileE164(input);
    setIsInvalid(phone === null);
    if (phone === null) {
      field.current?.focus();
    } else {
      onSubmit(phone);
    }
  };

  return (
    <>
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-2">{copy.lead}</p>
      <form className="mt-8" onSubmit={submit} noValidate>
        <label htmlFor={phoneId} className="block text-sm font-semibold">
          {copy.phoneLabel}
        </label>
        <div className="mt-2 flex items-stretch gap-2">
          <span
            aria-hidden="true"
            className="border-field-border bg-surface-2 text-muted flex min-h-11 items-center rounded-md border px-3"
          >
            {copy.phonePrefix}
          </span>
          <input
            ref={field}
            id={phoneId}
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={input}
            onChange={(event) => {
              setInput(normaliseIndianMobileInput(event.target.value));
              setIsInvalid(false);
            }}
            aria-describedby={`${errorId} ${hintId}`}
            aria-invalid={message !== null}
            className="field"
          />
        </div>
        <p id={errorId} role="alert" className="text-danger mt-2 text-sm empty:hidden">
          {message}
        </p>
        <p id={hintId} className="text-muted mt-2 text-sm">
          {copy.phoneHint}
        </p>
        <button
          type="submit"
          aria-disabled={isPending}
          className="btn btn-primary mt-6 w-full aria-disabled:opacity-60"
        >
          {isPending ? copy.sendingCode : copy.sendCode}
        </button>
      </form>
    </>
  );
}
