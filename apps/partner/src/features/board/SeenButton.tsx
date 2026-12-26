'use client';

import type { PartnerBooking } from '@gog/domain';

import { copy } from './copy';

export interface Acknowledging {
  isPending: boolean;
  acknowledge: (bookings: readonly PartnerBooking[]) => void;
}

interface Props extends Acknowledging {
  booking: PartnerBooking;
}

/** Marks a booking as seen, for everyone at the cafe. */
export function SeenButton({ booking, isPending, acknowledge }: Props) {
  return (
    <button
      type="button"
      // Which one, for someone who hears the buttons without the text beside them.
      aria-label={`${copy.seen}: ${booking.code}`}
      aria-disabled={isPending}
      onClick={() => {
        if (!isPending) {
          acknowledge([booking]);
        }
      }}
      className="btn btn-primary aria-disabled:opacity-60"
    >
      {copy.seen}
    </button>
  );
}
