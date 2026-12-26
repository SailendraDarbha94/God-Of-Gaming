'use client';

import {
  formatIstDate,
  formatSquad,
  isUnacknowledged,
  type IsoInstant,
  type PartnerBooking,
} from '@gog/domain';

import { useRef } from 'react';

import { Badge } from '@/components/Badge';

import { BookingActions } from './BookingActions';
import { bookingName, copy, formatSpan, listedTotal, statusLabel } from './copy';
import { isTakingUp } from './floor';
import type { Acknowledging } from './SeenButton';

interface Props {
  booking: PartnerBooking;
  now: IsoInstant;
  /** Where nothing around the card says which day it is on. */
  isDated?: boolean;
  acknowledging: Acknowledging | null;
  /** After a change to it; left out where the card stays and says what became of it. */
  onDone?: () => void;
}

/** A booking or a counter block. Nothing on it says who the player is (ADR 0017). */
export function BookingCard({ booking, now, isDated = false, acknowledging, onDone }: Props) {
  const card = useRef<HTMLLIElement>(null);
  const { source, tier, seats, note, startsAt } = booking;
  const isNew = isUnacknowledged(booking, now);
  const status = statusLabel(booking, now);
  const isOver = !isTakingUp(booking, now) || Date.parse(booking.endsAt) <= Date.parse(now);
  return (
    <li
      ref={card}
      // Takes the focus when the button pressed on it goes away with what it did.
      tabIndex={-1}
      className={`panel grid gap-3 ${isOver ? 'text-muted' : ''}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-display text-2xl font-bold tracking-wide">
            {bookingName(booking)}
          </span>
          {status === null ? null : <Badge tone={isNew ? 'accent' : 'neutral'}>{status}</Badge>}
        </div>
        <p className="mt-1 font-semibold">
          {isDated ? `${formatIstDate(startsAt)}, ` : ''}
          {formatSpan(booking)}
        </p>
        <p className="text-muted text-sm">
          {tier.name} · {seats.map(({ stationLabel }) => stationLabel).join(', ')} ·{' '}
          {formatSquad(booking)}
        </p>
        {source === 'app' ? <p className="text-muted text-sm">{listedTotal(booking)}</p> : null}
        {note === null ? null : <p className="text-sm">{note}</p>}
      </div>
      <BookingActions
        booking={booking}
        now={now}
        acknowledging={acknowledging}
        onDone={onDone ?? (() => card.current?.focus({ preventScroll: true }))}
      />
    </li>
  );
}

/** Cards one under another; the word that stands for none is the caller's. */
export function BookingCards({
  bookings,
  ...card
}: Omit<Props, 'booking'> & { bookings: readonly PartnerBooking[] }) {
  return (
    <ul className="grid gap-3">
      {bookings.map((booking) => (
        <BookingCard key={booking.id} booking={booking} {...card} />
      ))}
    </ul>
  );
}

/** The bookings a code found, whichever day they are on. */
export function SearchResults({
  found,
  ...card
}: Pick<Props, 'now' | 'acknowledging'> & { found: readonly PartnerBooking[] }) {
  return (
    <section aria-label={copy.searchResults}>
      {found.length === 0 ? (
        <p className="text-muted">{copy.noMatch}</p>
      ) : (
        <BookingCards bookings={found} isDated {...card} />
      )}
    </section>
  );
}
