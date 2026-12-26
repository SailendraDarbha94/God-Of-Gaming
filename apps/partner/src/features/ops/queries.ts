import { OPERATOR_RULES, type NewCafeInput, type PartnerBooking, type Uuid } from '@gog/domain';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { POLLING } from '@/features/board/queries';
import { cafeKeys } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';

export const opsKeys = {
  unacknowledged: ['ops', 'unacknowledged'] as const,
  cafeCancellations: ['ops', 'cafe-cancellations'] as const,
};

/** Pending until the caller's list has the new cafe, which its own pages look for there. */
export function useCreateCafe(): UseMutationResult<Uuid, Error, NewCafeInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cafe) => getRepositories().listing.createCafe(cafe),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cafeKeys.mine }),
  });
}

/** The app bookings, at every cafe, that have waited too long for someone to mark them as seen. */
export function useUnacknowledged(): UseQueryResult<PartnerBooking[]> {
  return useQuery({
    queryKey: opsKeys.unacknowledged,
    queryFn: () =>
      getRepositories().counter.listUnacknowledged(OPERATOR_RULES.unacknowledgedDefaultMinutes),
    ...POLLING,
  });
}

/** What cafes cancelled of what was still to come, at every cafe. */
export function useCafeCancellations(): UseQueryResult<PartnerBooking[]> {
  return useQuery({
    queryKey: opsKeys.cafeCancellations,
    queryFn: () =>
      getRepositories().counter.listCafeCancellations(OPERATOR_RULES.cafeCancellationsDefaultHours),
    ...POLLING,
  });
}

/** A write, not a read: the database records who looked, so it happens only when asked for. */
export function useBookerPhone(bookingId: Uuid): UseMutationResult<string, Error, void> {
  return useMutation({
    mutationFn: () => getRepositories().counter.bookerPhone(bookingId),
  });
}
