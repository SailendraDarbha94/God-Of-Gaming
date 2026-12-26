'use client';

import type { PartnerCafe } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { BookingsInTheWay } from '@/features/board/BookingsInTheWay';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, suspendedMessage, suspendQuestion } from './copy';
import { useSuspendCafe } from './queries';

/**
 * For the founder, when a cafe turns squads away or its listing is wrong. Its bookings stay until they
 * are cancelled one by one, because some of those squads can still play.
 */
export function Suspension({ cafe }: { cafe: PartnerCafe }) {
  const suspend = useSuspendCafe(cafe.id);
  const state = useFocusAfterChange<HTMLParagraphElement>(cafe.suspendedAt);
  const error = (
    <p role="alert" className="text-danger mt-2 empty:hidden">
      {suspend.isError ? saveErrorMessage(suspend.error) : null}
    </p>
  );
  if (cafe.suspendedAt === null) {
    return (
      <>
        <p ref={state} tabIndex={-1} className="text-muted mb-3">
          {copy.suspendLead}
        </p>
        <ConfirmButton
          label={suspend.isPending ? copy.suspending : copy.suspend}
          question={suspendQuestion(cafe.name)}
          confirmLabel={copy.suspend}
          className="btn btn-danger"
          isPending={suspend.isPending}
          onConfirm={() => {
            suspend.mutate(true);
          }}
        />
        {error}
      </>
    );
  }
  return (
    <>
      <p ref={state} tabIndex={-1} role="status" className="font-semibold">
        {suspendedMessage(cafe.suspendedAt)}
      </p>
      <p className="text-muted mb-3">{copy.liftLead}</p>
      <button
        type="button"
        aria-disabled={suspend.isPending}
        onClick={() => {
          if (!suspend.isPending) {
            suspend.mutate(false);
          }
        }}
        className="btn btn-secondary aria-disabled:opacity-60"
      >
        {suspend.isPending ? copy.lifting : copy.lift}
      </button>
      {error}
      <BookingsInTheWay cafe={cafe} title={copy.stillBooked} noneLeft={copy.nothingBooked} />
    </>
  );
}
