import {
  boardRange,
  PartnerError,
  type CounterBlockInput,
  type IsoInstant,
  type Minutes,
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

import { earlierRange } from './attention';
import { rangesAhead } from './upcoming';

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
  ahead: (cafeId: Uuid, from: IsoInstant) => ['board', cafeId, from, 'ahead'] as const,
  earlier: (cafeId: Uuid, from: IsoInstant) => ['board', cafeId, from, 'earlier'] as const,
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

/**
 * What ended before the board's day began and can still be settled: last night's squads, the morning
 * after. The board's own read says when there is no connection.
 */
export function useEarlierBookings(
  cafe: PartnerCafe,
  now: IsoInstant,
): UseQueryResult<PartnerBooking[]> {
  const range = earlierRange(cafe.hours, now);
  return useQuery({
    queryKey: boardKeys.earlier(cafe.id, range.to),
    queryFn: () => getRepositories().counter.listBookings(cafe.id, range),
    ...POLLING,
  });
}

/** "Seen", for one booking or several: resolves with how many nobody had marked before. */
export function useAcknowledge(cafeId: Uuid): UseMutationResult<number, Error, Uuid[]> {
  return useCafeWrite(cafeId, ({ counter }, bookingIds: Uuid[]) =>
    counter.acknowledge(cafeId, bookingIds),
  );
}

/**
 * Everything on the cafe's stations for as far ahead as the app sells, which is more than the board
 * shows: what is in the way of a repair or a closure can be weeks off.
 */
export function useBookingsAhead(
  cafe: PartnerCafe,
  now: IsoInstant,
): UseQueryResult<PartnerBooking[]> {
  const ranges = rangesAhead(cafe.hours, now);
  return useQuery({
    queryKey: boardKeys.ahead(cafe.id, boardRange(cafe.hours, now).from),
    queryFn: async () => {
      const { counter } = getRepositories();
      const reads = await Promise.all(ranges.map((range) => counter.listBookings(cafe.id, range)));
      // One that nobody has seen is in every read.
      return [...new Map(reads.flat().map((booking) => [booking.id, booking])).values()].sort(
        (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
      );
    },
    refetchOnMount: 'always',
  });
}

export function useCreateBlock(
  cafeId: Uuid,
): UseMutationResult<PartnerBooking, Error, CounterBlockInput> {
  return useCafeWrite(cafeId, ({ counter }, block: CounterBlockInput) =>
    counter.createBlock(block),
  );
}

/** What the counter does with one booking or block. */
export function useExtendBlock({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, Minutes> {
  return useCafeWrite(cafe.id, ({ counter }, minutes: Minutes) => counter.extendBlock(id, minutes));
}

export function useCompleteBooking({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, void> {
  return useCafeWrite<void, PartnerBooking>(cafe.id, ({ counter }) => counter.complete(id));
}

export function useCancelAsCafe({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, string | null> {
  return useCafeWrite(cafe.id, ({ counter }, reason: string | null) =>
    counter.cancelAsCafe(id, reason),
  );
}

export function useCheckIn({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, void> {
  return useCafeWrite<void, PartnerBooking>(cafe.id, ({ counter }) => counter.checkIn(id));
}

export function useMarkNoShow({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, void> {
  return useCafeWrite<void, PartnerBooking>(cafe.id, ({ counter }) => counter.markNoShow(id));
}

export interface SeatMove {
  fromStationId: Uuid;
  toStationId: Uuid;
}

export function useMoveSeat({
  id,
  cafe,
}: PartnerBooking): UseMutationResult<PartnerBooking, Error, SeatMove> {
  return useCafeWrite(cafe.id, ({ counter }, { fromStationId, toStationId }: SeatMove) =>
    counter.moveSeat(id, fromStationId, toStationId),
  );
}
