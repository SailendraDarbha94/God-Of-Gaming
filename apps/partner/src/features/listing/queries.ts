import {
  DEFAULT_CITY_SLUG,
  type Area,
  type CafeDetailsInput,
  type Game,
  type OpeningHours,
  type Uuid,
} from '@gog/domain';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useCafeWrite } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';

/** The public lists change when the founder adds an area or a game, so once per visit is enough. */
const LIST_STALE_MS = 60 * 60 * 1000;

export function useAreas(): UseQueryResult<Area[]> {
  return useQuery({
    queryKey: ['catalog', 'areas'],
    queryFn: () => getRepositories().catalog.listAreas(DEFAULT_CITY_SLUG),
    staleTime: LIST_STALE_MS,
  });
}

export function useGames(): UseQueryResult<Game[]> {
  return useQuery({
    queryKey: ['catalog', 'games'],
    queryFn: () => getRepositories().catalog.listGames(),
    staleTime: LIST_STALE_MS,
  });
}

export function useSaveDetails(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, details: CafeDetailsInput) =>
    listing.updateDetails(cafeId, details),
  );
}

export function useSaveHours(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, hours: OpeningHours[]) =>
    listing.setHours(cafeId, hours),
  );
}

export function useSaveGames(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, gameIds: Uuid[]) => listing.setGames(cafeId, gameIds));
}
