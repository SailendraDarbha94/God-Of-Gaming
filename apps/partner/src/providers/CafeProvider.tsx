'use client';

import { Uuid, type PartnerCafeSummary } from '@gog/domain';
import { useParams } from 'next/navigation';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useMyCafes } from '@/features/cafes/queries';

export interface CafeContextValue {
  /** Whether the route is a cafe's, `/cafes/[cafeId]` or below. */
  isCafeRoute: boolean;
  /** The id in the route; `null` outside a cafe, and when what is there is not an id. */
  cafeId: Uuid | null;
  /** The cafe in the caller's own list, with their `role`; `null` until loaded or when not theirs. */
  cafe: PartnerCafeSummary | null;
}

const CafeContext = createContext<CafeContextValue | null>(null);

/** Which cafe the route is about, for the header and every screen inside a cafe. */
export function CafeProvider({ children }: { children: ReactNode }) {
  const { cafeId: param } = useParams<{ cafeId?: string }>();
  const cafes = useMyCafes().data;

  const value = useMemo<CafeContextValue>(() => {
    const cafeId = Uuid.safeParse(param).data ?? null;
    return {
      isCafeRoute: param !== undefined,
      cafeId,
      cafe: cafes?.find((candidate) => candidate.id === cafeId) ?? null,
    };
  }, [param, cafes]);

  return <CafeContext.Provider value={value}>{children}</CafeContext.Provider>;
}

export function useCurrentCafe(): CafeContextValue {
  const value = useContext(CafeContext);
  if (value === null) {
    throw new Error('useCurrentCafe must be used inside CafeProvider');
  }
  return value;
}
