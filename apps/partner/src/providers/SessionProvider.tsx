'use client';

import type { AuthSession } from '@gog/data/auth';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { isOffline } from '@/lib/errors';
import { getRepositories } from '@/lib/repositories';

export type SessionState =
  | { status: 'restoring' }
  /** There may be a stored session, but it needs refreshing and the server has not answered. */
  | { status: 'unreachable' }
  | { status: 'signed_out' }
  | { status: 'signed_in'; session: AuthSession };

export interface SessionContextValue {
  state: SessionState;
  /** Reads the session again from the start, for "Try again" when the server did not answer. */
  retry: () => void;
  /** Rejects when this browser is still signed in afterwards. */
  signOut: () => Promise<void>;
}

/**
 * How long to wait for a stored session before saying there is no connection. supabase-js keeps trying
 * to refresh an expired one for about half a minute, and carries on when an answer comes after all.
 */
const RESTORE_PATIENCE_MS = 8_000;

const SessionContext = createContext<SessionContextValue | null>(null);

function userIdOf(state: SessionState): string | null {
  return state.status === 'signed_in' ? state.session.userId : null;
}

/**
 * The signed-in person, from the auth gateway. As in the player app, every change reads the session
 * again instead of trusting the event. Everything fetched is dropped when the session ends or the
 * person changes, because a counter PC is shared: the next person must never see the last one's cafes.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'restoring' });
  const current = useRef<SessionState>(state);

  const apply = useCallback(
    (next: SessionState) => {
      if (userIdOf(next) !== userIdOf(current.current)) {
        queryClient.removeQueries();
      }
      current.current = next;
      setState(next);
    },
    [queryClient],
  );

  const refresh = useCallback(
    () =>
      getRepositories()
        .auth.getSession()
        .then((session) => {
          apply(session === null ? { status: 'signed_out' } : { status: 'signed_in', session });
        })
        .catch((error: unknown) => {
          console.error('Could not read the session', error);
          if (!isOffline(error)) {
            apply({ status: 'signed_out' });
          } else if (current.current.status !== 'signed_in') {
            apply({ status: 'unreachable' });
          }
          // Signed in and offline stays signed in: the screens say what they could not load.
        }),
    [apply],
  );

  useEffect(() => {
    const unsubscribe = getRepositories().auth.onAuthStateChange(() => {
      void refresh();
    });
    void refresh();
    return unsubscribe;
  }, [refresh]);

  useEffect(() => {
    if (state.status !== 'restoring') {
      return;
    }
    const timer = setTimeout(() => {
      apply({ status: 'unreachable' });
    }, RESTORE_PATIENCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state.status, apply]);

  const retry = useCallback(() => {
    apply({ status: 'restoring' });
    void refresh();
  }, [apply, refresh]);

  const signOut = useCallback(async () => {
    try {
      await getRepositories().auth.signOut();
      await refresh();
    } catch (error) {
      await refresh();
      // Offline, supabase-js forgets the session and still reports an error, unless the session also
      // needed refreshing: then it is kept, and whoever is leaving a shared PC has to know.
      if (current.current.status === 'signed_in') {
        throw error;
      }
    }
  }, [refresh]);

  const value = useMemo<SessionContextValue>(
    () => ({ state, retry, signOut }),
    [state, retry, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}
