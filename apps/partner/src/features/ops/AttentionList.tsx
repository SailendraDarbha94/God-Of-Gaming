'use client';

import type { IsoInstant, PartnerBooking } from '@gog/domain';
import Link from 'next/link';

import { copy, waitingMessage } from './copy';
import { PlayerNumber } from './PlayerNumber';

interface Props {
  waiting: readonly PartnerBooking[];
  now: IsoInstant;
}

/** Each booking a cafe has not seen, with the ways to do something about it. */
export function AttentionList({ waiting, now }: Props) {
  return (
    <ul aria-live="assertive" className="grid gap-3">
      {waiting.map((booking) => (
        <li key={booking.id} className="border-accent bg-surface rounded-lg border p-4">
          <h2 className="panel-title">{booking.cafe.name}</h2>
          <p className="mt-1">{waitingMessage(booking, now)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link href={`/cafes/${booking.cafe.id}/board`} className="btn btn-primary">
              {copy.openBoard}
            </Link>
            <PlayerNumber booking={booking} />
          </div>
        </li>
      ))}
    </ul>
  );
}
