import type { AcceptedInvite } from '@gog/data/partner';
import { PartnerError, type PartnerCafe, type PartnerCafeSummary, type Uuid } from '@gog/domain';
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { getRepositories, type Repositories } from '@/lib/repositories';
import { useSession } from '@/providers/SessionProvider';

export const cafeKeys = {
  mine: ['cafes'] as const,
  one: (cafeId: Uuid | null) => ['cafe', cafeId] as const,
  isOperator: ['operator'] as const,
};

/**
 * Joins every cafe that invited the caller's number, then lists their cafes. The shell reads this list
 * whenever it has a session, so invitations are accepted after sign-in and on every start as well, and
 * nobody who was invited later is left on the empty state.
 */
async function joinAndListCafes(): Promise<{
  accepted: AcceptedInvite[];
  cafes: PartnerCafeSummary[];
}> {
  const { partner } = getRepositories();
  const accepted = await partner.acceptInvites();
  return { accepted, cafes: await partner.listMyCafes() };
}

export function useMyCafes(
  options: { refetchOnMount?: 'always' } = {},
): UseQueryResult<PartnerCafeSummary[]> {
  const isSignedIn = useSession().state.status === 'signed_in';
  return useQuery({
    queryKey: cafeKeys.mine,
    queryFn: isSignedIn ? async () => (await joinAndListCafes()).cafes : skipToken,
    ...options,
  });
}

/** "Check for invitations": resolves with the names of the cafes just joined. */
export function useCheckInvitations(): UseMutationResult<string[], Error, void> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { accepted, cafes } = await joinAndListCafes();
      queryClient.setQueryData(cafeKeys.mine, cafes);
      const joined = new Set(accepted.map((invite) => invite.cafeId));
      return cafes.filter((cafe) => joined.has(cafe.id)).map((cafe) => cafe.name);
    },
  });
}

/** Waits for the list, so a link to a cafe the caller was only just invited to opens. */
export function useCafe(cafeId: Uuid | null): UseQueryResult<PartnerCafe> {
  const isListRead = useMyCafes().isFetched;
  return useQuery({
    queryKey: cafeKeys.one(cafeId),
    queryFn:
      cafeId !== null && isListRead ? () => getRepositories().partner.getCafe(cafeId) : skipToken,
  });
}

/** Whether to offer what only an operator may do; the database decides whether it is allowed. */
export function useIsOperator(): UseQueryResult<boolean> {
  const isSignedIn = useSession().state.status === 'signed_in';
  return useQuery({
    queryKey: cafeKeys.isOperator,
    queryFn: isSignedIn ? () => getRepositories().partner.isOperator() : skipToken,
  });
}

/**
 * A change to one cafe. It stays pending until all that is on screen about the cafe has been read again,
 * so a form never falls back to what was there before. A refusal reads it again too, because what was on
 * screen may be what was wrong: the cafe has changed, or is no longer the caller's.
 */
export function useCafeWrite<TInput, TResult>(
  cafeId: Uuid,
  write: (repositories: Repositories, input: TInput) => Promise<TResult>,
): UseMutationResult<TResult, Error, TInput> {
  const queryClient = useQueryClient();
  const readAgain = () =>
    Promise.all([
      // Its own key, its members and its invitations all have its id in second place.
      queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[1] === cafeId }),
      queryClient.invalidateQueries({ queryKey: cafeKeys.mine }),
    ]);
  return useMutation({
    mutationFn: (input) => write(getRepositories(), input),
    onSuccess: readAgain,
    onError: (error) => (error instanceof PartnerError ? readAgain() : undefined),
  });
}
