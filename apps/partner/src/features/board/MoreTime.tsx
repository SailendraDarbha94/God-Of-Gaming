'use client';

import { formatDuration, type Minutes, type PartnerBooking } from '@gog/domain';

import { useInPlace } from '@/components/useInPlace';
import { saveErrorMessage } from '@/lib/save-error';

import { apply, Refusal, type ActionProps } from './action-parts';
import { EXTENSION_MINUTES, moreTimeFor } from './blocks';
import { actionName, addedTime, copy } from './copy';
import { useCreateBlock, useExtendBlock } from './queries';

interface Props {
  label: string;
  booking: PartnerBooking;
  isPending: boolean;
  onChoose: (minutes: Minutes) => void;
}

/** A button that gives way to the lengths on offer. */
function MoreTime({ label, booking, isPending, onChoose }: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  if (!isOpen) {
    return (
      <button
        ref={openerRef}
        type="button"
        aria-label={actionName(label, booking)}
        aria-disabled={isPending}
        onClick={() => {
          if (!isPending) {
            open();
          }
        }}
        className="btn btn-secondary aria-disabled:opacity-60"
      >
        {label}
      </button>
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
            onChoose(minutes);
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

/** Moves the end of a block. */
export function Extend({ booking, onDone }: ActionProps) {
  const extend = useExtendBlock(booking);
  return (
    <>
      <MoreTime
        label={copy.extend}
        booking={booking}
        isPending={extend.isPending}
        onChoose={(minutes) => {
          apply(extend, minutes, onDone);
        }}
      />
      <Refusal>
        {extend.isError
          ? saveErrorMessage(extend.error, { not_enough_seats: copy.extendTaken })
          : null}
      </Refusal>
    </>
  );
}

/** Blocks the stations of an app booking for the time after it (`moreTimeFor`). */
export function AddTime({ booking, onDone }: ActionProps) {
  const add = useCreateBlock(booking.cafe.id);
  return (
    <>
      <MoreTime
        label={copy.addTime}
        booking={booking}
        isPending={add.isPending}
        onChoose={(minutes) => {
          apply(add, moreTimeFor(booking, minutes), onDone);
        }}
      />
      {/* The block is a card of its own, so this one has to say that it worked. */}
      <p role="status" className="w-full text-sm empty:hidden">
        {add.isSuccess ? addedTime(add.data) : null}
      </p>
      <Refusal>
        {add.isError ? saveErrorMessage(add.error, { not_enough_seats: copy.addTimeTaken }) : null}
      </Refusal>
    </>
  );
}
