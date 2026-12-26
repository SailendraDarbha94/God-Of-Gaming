'use client';

import {
  counterActions,
  formatDuration,
  validateCafeCancellation,
  type CounterAction,
  type IsoInstant,
  type PartnerBooking,
} from '@gog/domain';
import type { UseMutationResult } from '@tanstack/react-query';
import { Fragment, useState } from 'react';

import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { useForm } from '@/components/form/useForm';
import { useInPlace } from '@/components/useInPlace';
import { saveErrorMessage } from '@/lib/save-error';

import { EXTENSION_MINUTES } from './blocks';
import { actionName, cancelBlockQuestion, copy, endQuestion } from './copy';
import { useCancelAsCafe, useCompleteBooking, useExtendBlock } from './queries';
import { SeenButton, type Acknowledging } from './SeenButton';

interface ActionProps {
  booking: PartnerBooking;
  onDone: () => void;
}

/**
 * Makes the change, then `onDone`. Not by the mutation's own callback, which is dropped when what
 * changed also took the button off the page.
 */
function apply<T>(
  change: UseMutationResult<PartnerBooking, Error, T>,
  input: T,
  onDone: () => void,
): void {
  change.mutateAsync(input).then(onDone, () => undefined);
}

/** What is wrong, on a line of its own below the buttons. */
function Refusal({ children }: { children: string | null }) {
  return (
    <p role="alert" className="text-danger w-full text-sm empty:hidden">
      {children}
    </p>
  );
}

function Extend({ booking, onDone }: ActionProps) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  const extend = useExtendBlock(booking);
  const refusal = extend.isError
    ? saveErrorMessage(extend.error, { not_enough_seats: copy.extendTaken })
    : null;

  if (!isOpen) {
    return (
      <>
        <button
          ref={openerRef}
          type="button"
          aria-label={actionName(copy.extend, booking)}
          aria-disabled={extend.isPending}
          onClick={() => {
            if (!extend.isPending) {
              open();
            }
          }}
          className="btn btn-secondary aria-disabled:opacity-60"
        >
          {copy.extend}
        </button>
        <Refusal>{refusal}</Refusal>
      </>
    );
  }
  return (
    <div
      ref={contentRef}
      role="group"
      aria-label={copy.extendLead}
      className="flex w-full flex-wrap items-center gap-2"
    >
      <p className="w-full text-sm">{copy.extendLead}</p>
      {EXTENSION_MINUTES.map((minutes) => (
        <button
          key={minutes}
          type="button"
          onClick={() => {
            close();
            apply(extend, minutes, onDone);
          }}
          className="btn btn-primary"
        >
          {formatDuration(minutes)}
        </button>
      ))}
      <button type="button" onClick={close} className="btn btn-secondary">
        {copy.keep}
      </button>
    </div>
  );
}

function EndNow({ booking, onDone }: ActionProps) {
  const complete = useCompleteBooking(booking);
  return (
    <>
      <ConfirmButton
        label={copy.endNow}
        name={actionName(copy.endNow, booking)}
        question={endQuestion(booking)}
        confirmLabel={copy.endNow}
        keepLabel={copy.keep}
        isPending={complete.isPending}
        onConfirm={() => {
          apply(complete, undefined, onDone);
        }}
      />
      <Refusal>{complete.isError ? saveErrorMessage(complete.error) : null}</Refusal>
    </>
  );
}

function CancelBlock({ booking, onDone }: ActionProps) {
  const cancel = useCancelAsCafe(booking);
  return (
    <>
      <ConfirmButton
        label={copy.cancelBlock}
        name={actionName(copy.cancelBlock, booking)}
        question={cancelBlockQuestion(booking)}
        confirmLabel={copy.cancelBlock}
        keepLabel={copy.keep}
        isPending={cancel.isPending}
        onConfirm={() => {
          apply(cancel, null, onDone);
        }}
      />
      <Refusal>{cancel.isError ? saveErrorMessage(cancel.error) : null}</Refusal>
    </>
  );
}

/** A squad planned its evening around it, so the cafe has to say why (ADR 0017). */
function CancelBooking({ booking, onDone }: ActionProps) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  const [reason, setReason] = useState('');
  const cancel = useCancelAsCafe(booking);
  const form = useForm(validateCafeCancellation({ reason }, booking.source), {
    isPending: cancel.isPending,
    onValid: (input) => {
      apply(cancel, input.reason, onDone);
    },
  });

  if (!isOpen) {
    return (
      <button
        ref={openerRef}
        type="button"
        aria-label={actionName(copy.cancelBooking, booking)}
        onClick={open}
        className="btn btn-secondary"
      >
        {copy.cancelBooking}
      </button>
    );
  }
  return (
    <div ref={contentRef} className="w-full">
      <Form
        issues={form.issues}
        failedAttempts={form.failedAttempts}
        nameOf={() => copy.reasonLabel}
        onSubmit={form.submit}
      >
        <TextField
          path="reason"
          label={copy.reason}
          hint={copy.reasonHint}
          value={reason}
          onChange={setReason}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="submit"
            aria-disabled={cancel.isPending}
            className="btn btn-danger aria-disabled:opacity-60"
          >
            {copy.cancelBooking}
          </button>
          <button type="button" onClick={close} className="btn btn-secondary">
            {copy.keep}
          </button>
          <Refusal>{cancel.isError ? saveErrorMessage(cancel.error) : null}</Refusal>
        </div>
      </Form>
    </div>
  );
}

interface Props extends ActionProps {
  now: IsoInstant;
  /** `null` where nobody can mark it as seen: for the operator, and away from the board. */
  acknowledging: Acknowledging | null;
}

/** What the counter can do with a booking or block now (`counterActions`), one button each. */
export function BookingActions({ booking, now, acknowledging, onDone }: Props) {
  const actions = counterActions(booking, now).filter(
    (action) => action !== 'acknowledge' || acknowledging !== null,
  );
  const action = (name: CounterAction) => {
    switch (name) {
      case 'acknowledge':
        return acknowledging === null ? null : <SeenButton booking={booking} {...acknowledging} />;
      case 'extend':
        return <Extend booking={booking} onDone={onDone} />;
      case 'complete':
        return <EndNow booking={booking} onDone={onDone} />;
      case 'cancel':
        return booking.source === 'app' ? (
          <CancelBooking booking={booking} onDone={onDone} />
        ) : (
          <CancelBlock booking={booking} onDone={onDone} />
        );
    }
  };
  return actions.length === 0 ? null : (
    <div className="flex w-full flex-wrap items-center gap-2">
      {actions.map((name) => (
        <Fragment key={name}>{action(name)}</Fragment>
      ))}
    </div>
  );
}
