import { PARTNER_TERMS_VERSION, type CafeStatus, type Uuid } from '@gog/domain';

import { useCafeWrite } from '@/features/cafes/queries';

/** Records the version on this page, so what was accepted is what was shown. */
export function useAcceptTerms(cafeId: Uuid) {
  return useCafeWrite<void, void>(cafeId, ({ listing }) =>
    listing.acceptTerms(cafeId, PARTNER_TERMS_VERSION),
  );
}

export function useSuspendCafe(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, isSuspended: boolean) =>
    listing.suspendCafe(cafeId, isSuspended),
  );
}

export function useSetStatus(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, status: CafeStatus) =>
    listing.setStatus(cafeId, status),
  );
}
