import {
  amenityLabel,
  formatHourlyRate,
  groupHoursForDisplay,
  STATION_KIND_LABELS,
  type OpeningHours,
  type PartnerCafe,
  type PartnerTier,
} from '@gog/domain';
import type { ReactNode } from 'react';

import { copy } from './copy';
import { describeStations } from './stations';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <h2 className="panel-title">{title}</h2>
      <div className="mt-3 text-sm">{children}</div>
    </section>
  );
}

/** The parts of a cafe to read only: on its overview, and wherever staff may look but not change. */
export function DetailsSummary({ cafe }: { cafe: PartnerCafe }) {
  return (
    <>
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
        <span className="text-muted">{copy.whatsapp}:</span> {cafe.whatsapp ?? copy.noWhatsapp}
      </p>
    </>
  );
}

export function HoursSummary({ hours }: { hours: OpeningHours[] }) {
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

export function StationsSummary({ tiers }: { tiers: PartnerTier[] }) {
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
