import { formatIstDate, istToInstant, type IsoInstant } from '@gog/domain';

import { BookingCards } from './BookingCard';
import { copy } from './copy';
import type { BoardDay } from './floor';
import type { Acknowledging } from './SeenButton';

interface Props {
  /** Today first, then only the days that have something on them. */
  days: BoardDay[];
  now: IsoInstant;
  acknowledging: Acknowledging | null;
}

/** Bookings and blocks in start order, day by day. */
export function ListView({ days: [today, ...later], ...card }: Props) {
  return (
    <div className="grid gap-6">
      <section>
        <h3 className="panel-title mb-3">{copy.today}</h3>
        {today === undefined || today.bookings.length === 0 ? (
          <p className="text-muted">{copy.nothingToday}</p>
        ) : (
          <BookingCards bookings={today.bookings} {...card} />
        )}
      </section>
      {later.map(({ day, bookings }) => (
        <section key={day}>
          <h3 className="panel-title mb-3">{formatIstDate(istToInstant(day, 0))}</h3>
          <BookingCards bookings={bookings} {...card} />
        </section>
      ))}
      {later.length === 0 ? <p className="text-muted">{copy.nothingLater}</p> : null}
    </div>
  );
}
