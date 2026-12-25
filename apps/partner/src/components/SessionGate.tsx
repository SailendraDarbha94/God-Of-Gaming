'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, type ReactNode } from 'react';

import { useSession } from '@/providers/SessionProvider';

import { copy } from './copy';
import { ShellLoading } from './ShellLoading';
import { ErrorState } from './StateMessage';

const SIGN_IN = '/sign-in';

/**
 * Every (app) screen but sign-in needs a session, so this one place sends people to the right side of
 * it. Screens are keyed by the person: when someone else signs in, here or in another tab, nothing of
 * the last person's screen survives.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { state, retry } = useSession();
  const router = useRouter();
  const isOnSignIn = usePathname() === SIGN_IN;

  const redirect =
    state.status === 'signed_out' && !isOnSignIn
      ? SIGN_IN
      : state.status === 'signed_in' && isOnSignIn
        ? '/'
        : null;

  useEffect(() => {
    if (redirect !== null) {
      router.replace(redirect);
    }
  }, [redirect, router]);

  if (state.status === 'unreachable') {
    return (
      <ErrorState title={copy.offlineTitle} message={copy.offlineMessage}>
        <button type="button" className="btn btn-primary" onClick={retry}>
          {copy.tryAgain}
        </button>
      </ErrorState>
    );
  }
  if (state.status === 'restoring' || redirect !== null) {
    return <ShellLoading />;
  }
  return (
    <Fragment key={state.status === 'signed_in' ? state.session.userId : 'signed-out'}>
      {children}
    </Fragment>
  );
}
