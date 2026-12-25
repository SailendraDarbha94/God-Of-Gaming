'use client';

import {
  amenityLabel,
  formatHourlyRate,
  formatIstDate,
  formatIstTime,
  groupHoursForDisplay,
  STATION_KIND_LABELS,
  type CafeClosure,
  type OpeningHours,
  type PartnerCafe,
  type PartnerTier,
} from '@gog/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Banner } from '@/components/Banner';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { isNotFound } from '@/lib/errors';
import { CAFE_STATUS_LABELS, formatOnOff } from '@/lib/format';
import { useCurrentCafe } from '@/providers/CafeProvider';

import {
  appBookingsMeaning,
  copy,
  loadErrorMessage,
  refreshErrorMessage,
  ROLE_SENTENCE,
  STATUS_MEANING,
} from './copy';
import { useCafe } from './queries';
import { describeStations } from './stations';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-lg border p-4">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <div className="mt-3 text-sm">{children}</div>
    </section>
  );
}

function StateOf({ label, value, meaning }: { label: string; value: string; meaning: string }) {
  return (
    <div className="border-border bg-surface rounded-lg border p-4">
      <dt className="text-muted text-sm">{label}</dt>
      <dd>
        <span className="font-display block text-lg font-bold">{value}</span>
        <span className="text-muted mt-1 block text-sm">{meaning}</span>
      </dd>
    </div>
  );
}

function Hours({ hours }: { hours: OpeningHours[] }) {
  if (hours.length === 0) {
    return <p className="text-muted">{copy.noHours}</p>;
  }
  return (
    <dl className="divide-border divide-y">
      {groupHoursForDisplay(hours).map((group) => (
        <div key={group.days} className="flex justify-between gap-4 py-2">
          <dt className="font-semibold">{group.days}</dt>
          <dd className="text-right">{group.hours}</dd>
        </div>
      ))}
    </dl>
  );
}

function Stations({ tiers }: { tiers: PartnerTier[] }) {
  if (tiers.length === 0) {
    return <p className="text-muted">{copy.noStations}</p>;
  }
  return (
    <ul className="divide-border divide-y">
      {tiers.map((tier) => (
        <li key={tier.id} className="py-2">
          <p className="flex flex-wrap justify-between gap-x-4">
            <span className="font-semibold">{tier.name}</span>
            <span>{formatHourlyRate(tier.hourlyRatePaise)}</span>
          </p>
          <p className="text-muted">
            {STATION_KIND_LABELS[tier.kind]} · {describeStations(tier)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Closures({ closures }: { closures: CafeClosure[] }) {
  return (
    <ul className="grid gap-2">
      {closures.map(({ id, startsAt, endsAt, note }) => (
        <li key={id}>
          {formatIstDate(startsAt)}, {formatIstTime(startsAt)} – {formatIstDate(endsAt)},{' '}
          {formatIstTime(endsAt)}
          {note === null ? null : <span className="text-muted block">{note}</span>}
        </li>
      ))}
    </ul>
  );
}

function Overview({ cafe }: { cafe: PartnerCafe }) {
  return (
    <>
      <h1 className="page-title">{cafe.name}</h1>
      <p className="text-muted mt-1">
        {cafe.area.name}, {cafe.area.cityName}. {ROLE_SENTENCE[cafe.role]}
      </p>
      <dl className="mt-6 grid gap-3 md:grid-cols-2">
        <StateOf
          label="Status"
          value={CAFE_STATUS_LABELS[cafe.status]}
          meaning={STATUS_MEANING[cafe.status]}
        />
        <StateOf
          label={copy.appBookings}
          value={formatOnOff(cafe.appBookingsEnabled)}
          meaning={appBookingsMeaning(cafe.appBookingsEnabled)}
        />
      </dl>
      <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
        <div className="grid gap-3">
          <Section title={copy.detailsTitle}>
            <p>{cafe.description}</p>
            {cafe.amenities.length === 0 ? null : (
              <p className="text-muted mt-2">{cafe.amenities.map(amenityLabel).join(', ')}</p>
            )}
            <p className="mt-2">{cafe.addressLine}</p>
            {cafe.mapsUrl === null ? null : (
              <a href={cafe.mapsUrl} target="_blank" rel="noreferrer" className="text-link">
                {copy.openMap}
              </a>
            )}
            <p className="mt-2">
              <span className="text-muted">{copy.whatsapp}:</span>{' '}
              {cafe.whatsapp ?? copy.noWhatsapp}
            </p>
          </Section>
          <Section title={copy.hoursTitle}>
            <Hours hours={cafe.hours} />
          </Section>
        </div>
        <div className="grid gap-3">
          <Section title={copy.stationsTitle}>
            <Stations tiers={cafe.tiers} />
          </Section>
          {cafe.closures.length === 0 ? null : (
            <Section title={copy.closuresTitle}>
              <Closures closures={cafe.closures} />
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

/** One cafe as its own people see it, to read only: M2 adds the editors, M3 the counter board. */
export function CafeOverviewScreen() {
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
      <Overview cafe={cafe.data} />
    </div>
  );
}
