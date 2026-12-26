'use client';

import type { IsoInstant, PartnerBooking } from '@gog/domain';

import { cancellationMessage, copy, reasonMessage } from './copy';
import { PlayerNumber } from './PlayerNumber';

interface Props {
  cancelled: readonly PartnerBooking[];
  now: IsoInstant;
}

/** Bookings that a cafe called off, so that the squad can hear of it before it travels (ADR 0017). */
export function CafeCancellations({ cancelled, now }: Props) {
  return (
    <section className="mt-8">
      <h2 className="page-title">{copy.cancellations}</h2>
      <p className="text-muted mt-1 max-w-2xl">{copy.cancellationsLead}</p>
      {cancelled.length === 0 ? <p className="text-muted mt-4">{copy.noCancellations}</p> : null}
      <ul aria-live="assertive" className="mt-4 grid gap-3">
        {cancelled.map((booking) => (
          <li key={booking.id} className="border-danger bg-surface rounded-lg border p-4">
            <h3 className="panel-title">{booking.cafe.name}</h3>
            <p className="mt-1">{cancellationMessage(booking, now)}</p>
            <p className="mt-1">{reasonMessage(booking)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <PlayerNumber booking={booking} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
