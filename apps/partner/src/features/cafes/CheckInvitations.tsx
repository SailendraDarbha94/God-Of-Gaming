'use client';

import { copy, joinedMessage, loadErrorMessage } from './copy';
import { useCheckInvitations } from './queries';

/** The button and, below it, what the check found. */
export function CheckInvitations({ className }: { className: string }) {
  const check = useCheckInvitations();
  return (
    <>
      <button
        type="button"
        disabled={check.isPending}
        onClick={() => {
          check.mutate();
        }}
        className={className}
      >
        {check.isPending ? copy.checking : copy.checkInvitations}
      </button>
      <p role="status" className="text-muted px-3 text-sm empty:hidden">
        {check.isSuccess ? joinedMessage(check.data) : null}
        {check.isError ? loadErrorMessage(check.error) : null}
      </p>
    </>
  );
}
