import type { StationInput, TierInput, Uuid } from '@gog/domain';

import { useCafeWrite } from '@/features/cafes/queries';

export function useSaveTier(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, tier: TierInput) => listing.saveTier(cafeId, tier));
}

export function useDeleteTier(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, tierId: Uuid) => listing.deleteTier(tierId));
}

export function useAddStations(cafeId: Uuid, tierId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, labels: string[]) =>
    listing.addStations(tierId, labels),
  );
}

export function useUpdateStation(cafeId: Uuid, stationId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, station: StationInput) =>
    listing.updateStation(stationId, station),
  );
}

export function useSetStationActive(cafeId: Uuid, stationId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, isActive: boolean) =>
    listing.setStationActive(stationId, isActive),
  );
}

export function useDeleteStation(cafeId: Uuid, stationId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }) => listing.deleteStation(stationId));
}
