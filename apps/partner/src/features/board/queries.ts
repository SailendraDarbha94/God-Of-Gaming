import {
  boardRange,
  PartnerError,
  type IsoInstant,
  type PartnerBooking,
  type PartnerCafe,
  type Uuid,
} from '@gog/domain';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { cafeKeys, useCafeWrite } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';

/** How a screen that is watched all shift keeps itself up to date, in the background too. */
export const POLLING = {
  refetchInterval: 30_000,
  refetchIntervalInBackground: true,
  refetchOnMount: 'always',
  refetchOnWindowFocus: 'always',
} as const;

export const boardKeys = {
  // The cafe's id in second place, where `useCafeWrite` looks for what to read again.
  from: (cafeId: Uuid, from: IsoInstant) => ['board', cafeId, from] as const,
};

/** The board's bookings: today's and the next seven days', and every one that nobody has seen yet. */
export function useBoard(cafe: PartnerCafe, now: IsoInstant): UseQueryResult<PartnerBooking[]> {
  const queryClient = useQueryClient();
  const range = boardRange(cafe.hours, now);
  return useQuery({
    queryKey: boardKeys.from(cafe.id, range.from),
    queryFn: async () => {
      try {
        return await getRepositories().counter.listBookings(cafe.id, range);
      } catch (error) {
        // The cafe may no longer be the caller's; reading it again is what says so.
        if (error instanceof PartnerError) {
          void queryClient.invalidateQueries({ queryKey: cafeKeys.one(cafe.id) });
        }
        throw error;
      }
    },
    // A new day begins without an empty board in between.
    placeholderData: keepPreviousData,
    ...POLLING,
  });
}

/** "Seen", for one booking or several: resolves with how many nobody had marked before. */
export function useAcknowledge(cafeId: Uuid): UseMutationResult<number, Error, Uuid[]> {
  return useCafeWrite(cafeId, ({ counter }, bookingIds: Uuid[]) =>
    counter.acknowledge(cafeId, bookingIds),
  );
}
