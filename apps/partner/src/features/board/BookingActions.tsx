'use client';

import {
  counterActions,
  validateCafeCancellation,
  type CounterAction,
  type IsoInstant,
  type PartnerBooking,
  type PartnerCafe,
} from '@gog/domain';
import { Fragment, useState } from 'react';

import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { useForm } from '@/components/form/useForm';
import { useInPlace } from '@/components/useInPlace';
import { saveErrorMessage } from '@/lib/save-error';

import { apply, Refusal, type ActionProps } from './action-parts';
import { actionName, cancelBlockQuestion, copy, endQuestion, noShowQuestion } from './copy';
import { AddTime, Extend } from './MoreTime';
import { MoveSeat } from './MoveSeat';
import { useCancelAsCafe, useCheckIn, useCompleteBooking, useMarkNoShow } from './queries';
import { SeenButton, type Acknowledging } from './SeenButton';

/** The squad is at the desk. One tap, because a queue may be behind it. */
function CheckIn({ booking, onDone }: ActionProps) {
  const checkIn = useCheckIn(booking);
  return (
    <>
      <button
        type="button"
        aria-label={actionName(copy.checkIn, booking)}
        aria-disabled={checkIn.isPending}
        onClick={() => {
          if (!checkIn.isPending) {
            apply(checkIn, undefined, onDone);
          }
        }}
        className="btn btn-primary aria-disabled:opacity-60"
      >
        {copy.checkIn}
      </button>
      <Refusal>{checkIn.isError ? saveErrorMessage(checkIn.error) : null}</Refusal>
    </>
  );
}

function NoShow({ booking, now, onDone }: ActionProps & { now: IsoInstant }) {
  const noShow = useMarkNoShow(booking);
  return (
    <>
      <ConfirmButton
        label={copy.noShow}
        name={actionName(copy.noShow, booking)}
        question={noShowQuestion(booking, now)}
        confirmLabel={copy.noShow}
        keepLabel={copy.keep}
        isPending={noShow.isPending}
        onConfirm={() => {
          apply(noShow, undefined, onDone);
        }}
      />
      <Refusal>{noShow.isError ? saveErrorMessage(noShow.error) : null}</Refusal>
    </>
  );
}

/** Ends a block early, or completes the booking of a squad that was checked in. */
function Complete({ booking, now, onDone }: ActionProps & { now: IsoInstant }) {
  const complete = useCompleteBooking(booking);
  const label = booking.source === 'app' ? copy.complete : copy.endNow;
  return (
    <>
      <ConfirmButton
        label={label}
        name={actionName(label, booking)}
        question={endQuestion(booking, now)}
        confirmLabel={label}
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

/** What the buttons need to know besides the booking, the same for every card on a screen. */
export interface CounterContext {
  cafe: PartnerCafe;
  /** What is known to be on the cafe's stations, to say which ones are taken. */
  others: readonly PartnerBooking[];
  now: IsoInstant;
  /** `null` where nobody can mark a booking as seen: for the operator, and away from the board. */
  acknowledging: Acknowledging | null;
}

interface Props extends ActionProps, CounterContext {
  /** Where a screen is about something in particular, the only buttons it offers. */
  only?: readonly CounterAction[] | undefined;
}

/** What the counter can do with a booking or block now (`counterActions`), one button each. */
export function BookingActions({ booking, cafe, others, now, acknowledging, only, onDone }: Props) {
  const actions = counterActions(booking, now, cafe).filter(
    (action) =>
      (action !== 'acknowledge' || acknowledging !== null) &&
      (only === undefined || only.includes(action)),
  );
  const action = (name: CounterAction) => {
    switch (name) {
      case 'acknowledge':
        return acknowledging === null ? null : <SeenButton booking={booking} {...acknowledging} />;
      case 'check_in':
        return <CheckIn booking={booking} onDone={onDone} />;
      case 'no_show':
        return <NoShow booking={booking} now={now} onDone={onDone} />;
      case 'extend':
        return <Extend booking={booking} onDone={onDone} />;
      case 'add_time':
        return <AddTime booking={booking} onDone={onDone} />;
      case 'move':
        return <MoveSeat booking={booking} cafe={cafe} others={others} now={now} onDone={onDone} />;
      case 'complete':
        return <Complete booking={booking} now={now} onDone={onDone} />;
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
