'use client';

import type { PartnerBooking } from '@gog/domain';
import { useId, useState } from 'react';

import { BookingActions, type CounterContext } from './BookingActions';
import { bookingName, copy, overdue, showAll, stationList } from './copy';

/** How many show at first, so that a morning after a busy night does not push the floor off the screen. */
const SHOWN_AT_FIRST = 3;

interface Props extends CounterContext {
  /** `needingAttention`, longest overdue first. */
  overdueBookings: readonly PartnerBooking[];
  onDone: () => void;
}

/** The squads nobody has checked in though their grace period is over: here after all, or a no-show. */
export function NeedsAttention({ overdueBookings, onDone, ...counter }: Props) {
  const titleId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  if (overdueBookings.length === 0) {
    return null;
  }
  const shown = isExpanded ? overdueBookings : overdueBookings.slice(0, SHOWN_AT_FIRST);
  return (
    <section aria-labelledby={titleId} className="panel">
      <h2 id={titleId} className="panel-title">
        {copy.needsAttention}
      </h2>
      <ul className="divide-border divide-y">
        {shown.map((booking) => (
          <li key={booking.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold">
                <span className="font-display mr-2 text-lg font-bold tracking-wide">
                  {bookingName(booking)}
                </span>
                {overdue(booking, counter.now)}
              </p>
              <p className="text-muted text-sm">
                {booking.tier.name} · {stationList(booking)}
              </p>
            </div>
            <div className="sm:shrink-0">
              <BookingActions
                booking={booking}
                {...counter}
                only={['check_in', 'no_show']}
                onDone={onDone}
              />
            </div>
          </li>
        ))}
      </ul>
      {overdueBookings.length <= SHOWN_AT_FIRST ? null : (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => {
            setIsExpanded(!isExpanded);
          }}
          className="btn btn-secondary mt-2"
        >
          {isExpanded ? copy.showFewer : showAll(overdueBookings.length)}
        </button>
      )}
    </section>
  );
}
