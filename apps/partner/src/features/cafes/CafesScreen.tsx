'use client';

import { formatCount, type PartnerCafeSummary } from '@gog/domain';
import Link from 'next/link';

import { Badge } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateMessage';
import { CAFE_STATUS_LABELS, formatOnOff, PARTNER_ROLE_LABELS } from '@/lib/format';

import { CheckInvitations } from './CheckInvitations';
import { copy, loadErrorMessage, refreshErrorMessage } from './copy';
import { useMyCafes } from './queries';

function CafeCard({ cafe }: { cafe: PartnerCafeSummary }) {
  return (
    <Link
      href={`/cafes/${cafe.id}`}
      className="border-border bg-surface hover:border-muted block rounded-lg border p-4 transition-colors"
    >
      <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <span className="font-display text-lg font-bold">{cafe.name}</span>
        {cafe.unacknowledgedCount > 0 ? (
          <Badge tone="accent">{formatCount(cafe.unacknowledgedCount, 'new booking')}</Badge>
        ) : null}
      </span>
      <span className="text-muted mt-1 block text-sm">
        {cafe.areaName} · {PARTNER_ROLE_LABELS[cafe.role]}
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Badge tone={cafe.status === 'live' ? 'accent' : 'neutral'}>
          {CAFE_STATUS_LABELS[cafe.status]}
        </Badge>
        <span>
          <span className="text-muted">{copy.appBookings}:</span>{' '}
          {formatOnOff(cafe.appBookingsEnabled)}
        </span>
      </span>
    </Link>
  );
}

/** Every visit reads the list again, so someone invited a moment ago sees the cafe. */
export function CafesScreen() {
  const cafes = useMyCafes({ refetchOnMount: 'always' });

  if (cafes.data === undefined) {
    if (cafes.isError) {
      return (
        <ErrorState title={copy.cafesFailedTitle} message={loadErrorMessage(cafes.error)}>
          <button
            type="button"
            disabled={cafes.isFetching}
            onClick={() => {
              void cafes.refetch();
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
        <h1 className="page-title">{copy.title}</h1>
        <div className="mt-6">
          <Skeleton label={copy.loadingCafes} />
        </div>
      </div>
    );
  }

  if (cafes.data.length === 0) {
    return (
      <EmptyState title={copy.noCafesTitle} message={copy.noCafes}>
        <CheckInvitations className="btn btn-primary" />
      </EmptyState>
    );
  }

  return (
    <div className="page">
      <h1 className="page-title">{copy.title}</h1>
      <div className="mt-6">
        {cafes.isError ? <Banner>{refreshErrorMessage(cafes.error)}</Banner> : null}
        <ul className="grid gap-3 md:grid-cols-2">
          {cafes.data.map((cafe) => (
            <li key={cafe.id}>
              <CafeCard cafe={cafe} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
