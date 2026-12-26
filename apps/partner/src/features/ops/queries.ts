import type { NewCafeInput, Uuid } from '@gog/domain';
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { cafeKeys } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';

/** Pending until the caller's list has the new cafe, which its own pages look for there. */
export function useCreateCafe(): UseMutationResult<Uuid, Error, NewCafeInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cafe) => getRepositories().listing.createCafe(cafe),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cafeKeys.mine }),
  });
}
