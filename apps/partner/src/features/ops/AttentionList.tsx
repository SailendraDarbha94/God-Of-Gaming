'use client';

import { formatPhoneDigits, type IsoInstant, type PartnerBooking } from '@gog/domain';
import Link from 'next/link';

import { ConfirmButton } from '@/components/ConfirmButton';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, waitingMessage } from './copy';
import { useBookerPhone } from './queries';

/** The number itself once it was asked for, which the founder confirms and the database records. */
function PlayerNumber({ booking }: { booking: PartnerBooking }) {
  const phone = useBookerPhone(booking.id);
  if (phone.data !== undefined) {
    return (
      <a href={`tel:+${phone.data}`} className="text-link text-lg font-bold">
        {formatPhoneDigits(phone.data)}
      </a>
    );
  }
  return (
    <>
      <ConfirmButton
        label={copy.showNumber}
        name={`${copy.showNumber}: ${booking.code}`}
        question={copy.showNumberQuestion}
        confirmLabel={copy.showNumberConfirm}
        isPending={phone.isPending}
        onConfirm={() => {
          phone.mutate();
        }}
      />
      {phone.isError ? (
        <p role="alert" className="text-danger w-full text-sm">
          {saveErrorMessage(phone.error, {
            not_found: copy.noNumber,
            invalid_state: copy.numberTooLate,
          })}
        </p>
      ) : null}
    </>
  );
}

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
