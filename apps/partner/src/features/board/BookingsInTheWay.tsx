'use client';

import type { PartnerBooking, PartnerCafe } from '@gog/domain';
import { useEffect, useRef } from 'react';

import { Skeleton } from '@/components/Skeleton';
import { loadErrorMessage } from '@/features/cafes/copy';
import { useNow } from '@/lib/useNow';

import { BookingCards } from './BookingCard';
import { copy } from './copy';
import { useBookingsAhead } from './queries';
import { isUpcomingAppBooking } from './upcoming';

interface Props {
  cafe: PartnerCafe;
  title?: string;
  /** What was refused because of them, said for as long as there are any. */
  refusal?: string;
  /** What it says once none is left. */
  noneLeft?: string;
  /** Which of the app bookings still to come or under way it is about; all of them without it. */
  isInTheWay?: (booking: PartnerBooking) => boolean;
  /** Whether another station would do, as it does for a repair and not for a closure. */
  canMove?: boolean;
}

/**
 * The app bookings that a repair, a closure or new hours would leave without a station, each with the
 * way to cancel it, or to move it where that helps. Read when it is needed, and as far ahead as the app
 * sells.
 */
export function BookingsInTheWay({
  cafe,
  title = copy.inTheWay,
  refusal,
  noneLeft = copy.nothingInTheWay,
  isInTheWay = () => true,
  canMove = false,
}: Props) {
  const now = useNow();
  const ahead = useBookingsAhead(cafe, now);
  const found = ahead.data?.filter(
    (booking) => isUpcomingAppBooking(booking, now) && isInTheWay(booking),
  );

  // A cancelled or moved one leaves the list, and the keyboard's place on the page with it.
  const heading = useRef<HTMLHeadingElement>(null);
  const count = found?.length ?? 0;
  const lastCount = useRef(count);
  useEffect(() => {
    if (count < lastCount.current && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
    lastCount.current = count;
  }, [count]);

  return (
    <section className="mt-4">
      {refusal === undefined || found?.length === 0 ? null : (
        <p role="alert" className="text-danger mb-4 text-sm">
          {refusal}
        </p>
      )}
      <h3 ref={heading} tabIndex={-1} className="panel-title mb-3">
        {title}
      </h3>
      {found !== undefined ? (
        found.length === 0 ? (
          <p role="status" className="text-muted text-sm">
            {noneLeft}
          </p>
        ) : (
          <BookingCards
            bookings={found}
            cafe={cafe}
            others={ahead.data ?? []}
            now={now}
            isDated
            acknowledging={null}
            only={canMove ? ['move', 'cancel'] : ['cancel']}
          />
        )
      ) : ahead.isError ? (
        <p role="alert" className="text-danger text-sm">
          {loadErrorMessage(ahead.error)}
        </p>
      ) : (
        <Skeleton label={copy.loadingInTheWay} rows={1} />
      )}
    </section>
  );
}
