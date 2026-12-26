'use client';

import { formatPhoneDigits, type CafeInvite, type Uuid } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { formatFullDate } from '@/lib/format';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, revokeQuestion, ROLE_LABELS } from './copy';
import { useRevokeInvite } from './queries';

export function Invites({ cafeId, invites }: { cafeId: Uuid; invites: CafeInvite[] }) {
  const revoke = useRevokeInvite(cafeId);
  return (
    <>
      {invites.length === 0 ? <p className="text-muted">{copy.noInvites}</p> : null}
      <ul className="divide-border divide-y">
        {invites.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div>
              <p className="text-base font-semibold">{formatPhoneDigits(invite.phone)}</p>
              <p className="text-muted">
                {ROLE_LABELS[invite.role]}. Expires {formatFullDate(invite.expiresAt)}.
              </p>
            </div>
            <div className="ml-auto flex">
              <ConfirmButton
                label={copy.revoke}
                name={`${copy.revoke}: ${formatPhoneDigits(invite.phone)}`}
                question={revokeQuestion(invite.phone)}
                confirmLabel={copy.revoke}
                isPending={revoke.isPending}
                onConfirm={() => {
                  revoke.mutate(invite.id);
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p role="alert" className="text-danger mt-2 text-sm empty:hidden">
        {revoke.isError
          ? saveErrorMessage(revoke.error, { invalid_state: copy.alreadyDone })
          : null}
      </p>
    </>
  );
}
