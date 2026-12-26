'use client';

import type { IsoInstant, PartnerBooking, Uuid } from '@gog/domain';

import { cancelledMessage, copy, newBookingMessage } from './copy';
import { SeenButton, type Acknowledging } from './SeenButton';

interface Props {
  waiting: readonly PartnerBooking[];
  cancelled: readonly PartnerBooking[];
  now: IsoInstant;
  /** `null` for the operator, who only looks: "Seen" is the cafe's own word (ADR 0016). */
  acknowledging: Acknowledging | null;
  onDismiss: (bookingId: Uuid) => void;
}

/** What the cafe has to know now: bookings nobody has marked as seen, and what a player cancelled. */
export function NewBookings({ waiting, cancelled, now, acknowledging, onDismiss }: Props) {
  return (
    <section aria-label={copy.newBookings}>
      {/* Always there, even empty: a screen reader announces only what is added to a region it knows. */}
      <ul aria-live="assertive" className="grid gap-2">
        {cancelled.map((booking) => (
          <li
            key={`cancelled ${booking.id}`}
            className="border-danger bg-surface flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
          >
            <p className="min-w-0 flex-1 basis-56 font-semibold">
              {cancelledMessage(booking, now)}
            </p>
            <button
              type="button"
              aria-label={`${copy.dismiss}: ${booking.code}`}
              onClick={() => {
                onDismiss(booking.id);
              }}
              className="btn btn-secondary"
            >
              {copy.dismiss}
            </button>
          </li>
        ))}
        {waiting.map((booking) => (
          <li
            key={booking.id}
            className="border-accent bg-surface flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
          >
            <p className="min-w-0 flex-1 basis-56 font-semibold">
              {newBookingMessage(booking, now)}
            </p>
            {acknowledging === null ? null : <SeenButton booking={booking} {...acknowledging} />}
          </li>
        ))}
      </ul>
      {acknowledging === null || waiting.length < 2 ? null : (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            aria-disabled={acknowledging.isPending}
            onClick={() => {
              if (!acknowledging.isPending) {
                acknowledging.acknowledge(waiting);
              }
            }}
            className="btn btn-secondary aria-disabled:opacity-60"
          >
            {copy.markAllSeen}
          </button>
        </div>
      )}
    </section>
  );
}
