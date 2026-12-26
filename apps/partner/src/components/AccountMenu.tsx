'use client';

import type { AuthSession } from '@gog/data/auth';
import { formatPhoneDigits } from '@gog/domain';
import { useMutation } from '@tanstack/react-query';

import { LeaveCafe } from '@/features/team/LeaveCafe';
import { useCurrentCafe } from '@/providers/CafeProvider';
import { useSession } from '@/providers/SessionProvider';

import { copy } from './copy';
import { Dropdown } from './Dropdown';

/** Whose sign-in this is, and the way out of it: a counter PC is shared. */
export function AccountMenu({ session: { phone, userId } }: { session: AuthSession }) {
  const { signOut } = useSession();
  const { cafe } = useCurrentCafe();
  const leaving = useMutation({
    mutationFn: signOut,
    onError: (error) => {
      console.error('Could not sign out', error);
    },
  });

  return (
    <Dropdown label={copy.account} align="right">
      {(close) => (
        <>
          {phone === null ? null : (
            <p className="text-muted px-3 py-2 text-sm">
              {copy.signedInAs}{' '}
              <span className="text-text whitespace-nowrap">{formatPhoneDigits(phone)}</span>
            </p>
          )}
          {cafe === null || cafe.role === 'operator' ? null : (
            <LeaveCafe cafe={cafe} userId={userId} onLeft={close} />
          )}
          <button
            type="button"
            disabled={leaving.isPending}
            onClick={() => {
              leaving.mutate();
            }}
            className="menu-item font-semibold"
          >
            {leaving.isPending ? copy.signingOut : copy.signOut}
          </button>
          {leaving.isError ? (
            <p role="alert" className="text-danger px-3 py-2 text-sm">
              {copy.signOutFailed}
            </p>
          ) : null}
        </>
      )}
    </Dropdown>
  );
}
