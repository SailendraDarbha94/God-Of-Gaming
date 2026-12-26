import type { AppBookingRulesInput, ClosureInput, Uuid } from '@gog/domain';

import { useCafeWrite } from '@/features/cafes/queries';

export function useSetAppBookings(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, isEnabled: boolean) =>
    listing.setAppBookings(cafeId, isEnabled),
  );
}

export function useApproveAppBookings(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, isApproved: boolean) =>
    listing.approveAppBookings(cafeId, isApproved),
  );
}

export function useSaveRules(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, rules: AppBookingRulesInput) =>
    listing.setAppBookingRules(cafeId, rules),
  );
}

export function useAddClosure(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, closure: ClosureInput) => listing.addClosure(closure));
}

export function useRemoveClosure(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, closureId: Uuid) => listing.removeClosure(closureId));
}
