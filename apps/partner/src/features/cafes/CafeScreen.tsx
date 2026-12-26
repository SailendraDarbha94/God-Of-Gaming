'use client';

import type { PartnerCafe } from '@gog/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Banner } from '@/components/Banner';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { isNotFound } from '@/lib/errors';
import { useCurrentCafe } from '@/providers/CafeProvider';

import { copy, loadErrorMessage, refreshErrorMessage } from './copy';
import { useCafe } from './queries';

/** Every screen inside a cafe: it waits for the cafe, and says why when there is none to show. */
export function CafeScreen({ children }: { children: (cafe: PartnerCafe) => ReactNode }) {
  const { cafeId } = useCurrentCafe();
  const cafe = useCafe(cafeId);

  // Someone removed from the cafe lands here too, so the cafe on screen goes with their access.
  if (cafeId === null || isNotFound(cafe.error)) {
    return (
      <ErrorState title={copy.unavailableTitle} message={copy.unavailable}>
        <Link href="/cafes" className="btn btn-primary">
          {copy.backToCafes}
        </Link>
      </ErrorState>
    );
  }
  if (cafe.data === undefined) {
    if (cafe.isError) {
      return (
        <ErrorState title={copy.cafeFailedTitle} message={loadErrorMessage(cafe.error)}>
          <button
            type="button"
            disabled={cafe.isFetching}
            onClick={() => {
              void cafe.refetch();
            }}
            className="btn btn-primary"
          >
            {copy.tryAgain}
          </button>
        </ErrorState>
      );
    }
    return (
      <div className="page">
        <Skeleton label={copy.loadingCafe} rows={4} />
      </div>
    );
  }
  return (
    <div className="page">
      {cafe.isError ? <Banner>{refreshErrorMessage(cafe.error)}</Banner> : null}
      {children(cafe.data)}
    </div>
  );
}
