'use client';

import { formatPhoneDigits, type PartnerBooking } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { saveErrorMessage } from '@/lib/save-error';

import { copy } from './copy';
import { useBookerPhone } from './queries';

/** The number itself once it was asked for, which the founder confirms and the database records. */
export function PlayerNumber({ booking }: { booking: PartnerBooking }) {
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
