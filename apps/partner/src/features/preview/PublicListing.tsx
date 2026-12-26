import {
  amenityLabel,
  formatCount,
  formatRateCard,
  formatTierRate,
  mapsUrlFor,
  STATION_KIND_LABELS,
  whatsappUrl,
  type Cafe,
  type CafeImage,
  type StationTier,
} from '@gog/domain';
import Image from 'next/image';
import type { ReactNode } from 'react';

import { HoursSummary } from '@/features/cafes/summaries';

import { copy } from './copy';

function Photos({ images, cafeName }: { images: CafeImage[]; cafeName: string }) {
  const [cover, ...rest] = [...images].sort((a, b) => a.sortOrder - b.sortOrder);
  if (cover === undefined) {
    return (
      <p className="bg-surface-2 text-muted grid aspect-3/1 place-items-center rounded-md text-sm">
        {copy.noPhotos}
      </p>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="bg-surface-2 relative col-span-3 aspect-3/2 overflow-hidden rounded-md">
        <Image
          src={cover.url}
          alt={cover.alt || cafeName}
          fill
          preload
          sizes="(min-width: 1024px) 40rem, 100vw"
          className="object-cover"
        />
      </div>
      {rest.map((image) => (
        <div key={image.id} className="bg-surface-2 relative aspect-3/2 overflow-hidden rounded-md">
          <Image src={image.url} alt={image.alt} fill sizes="13rem" className="object-cover" />
        </div>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="font-display text-base font-bold">{title}</h3>
      <div className="mt-2 text-sm">{children}</div>
    </section>
  );
}

function Tier({ tier }: { tier: StationTier }) {
  const specs = Object.values(tier.specs);
  const rateCard = formatRateCard(tier);
  return (
    <li className="py-3">
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="font-semibold">{tier.name}</span>
        <span>{formatTierRate(tier)}</span>
      </p>
      <p className="text-muted">
        {[STATION_KIND_LABELS[tier.kind], formatCount(tier.stationCount, 'station'), ...specs].join(
          ' · ',
        )}
      </p>
      {rateCard === null ? null : <p>{rateCard}</p>}
      {tier.description === null ? null : <p className="mt-1">{tier.description}</p>}
    </li>
  );
}

/**
 * A cafe as the website and the player app show it (`previewCafe`), with this app's own components:
 * no UI is shared with the website (ADR 0007).
 */
export function PublicListing({ cafe, haveGamesFailed }: { cafe: Cafe; haveGamesFailed: boolean }) {
  return (
    <section aria-label={copy.listingLabel} className="panel">
      <Photos images={cafe.images} cafeName={cafe.name} />
      <h2 className="font-display mt-4 text-xl font-bold">{cafe.name}</h2>
      <p className="text-muted text-sm">
        {cafe.area.name}, {cafe.city.name}
      </p>
      <p className="mt-2 text-sm">{cafe.addressLine}</p>
      <a href={mapsUrlFor(cafe)} target="_blank" rel="noreferrer" className="text-link text-sm">
        {copy.openMap}
      </a>
      {cafe.appBookingsEnabled ? null : (
        <div className="border-field-border mt-3 rounded-md border px-4 py-3 text-sm">
          <p className="font-semibold">{copy.notTakingBookings}</p>
          <p className="text-muted">{copy.notTakingBookingsLead}</p>
          {cafe.whatsapp === null ? null : (
            <a
              href={whatsappUrl(cafe.whatsapp)}
              target="_blank"
              rel="noreferrer"
              className="text-link"
            >
              {copy.whatsapp}
            </a>
          )}
        </div>
      )}
      <p className={`mt-4 text-sm ${cafe.description === '' ? 'text-muted' : ''}`}>
        {cafe.description === '' ? copy.noDescription : cafe.description}
      </p>
      <Section title={copy.priceTitle}>
        {cafe.tiers.length === 0 ? (
          <p className="text-muted">{copy.noTiers}</p>
        ) : (
          <ul className="divide-border divide-y">
            {cafe.tiers.map((tier) => (
              <Tier key={tier.id} tier={tier} />
            ))}
          </ul>
        )}
      </Section>
      <Section title={copy.hoursTitle}>
        <HoursSummary hours={cafe.hours} />
      </Section>
      <Section title={copy.gamesTitle}>
        {haveGamesFailed ? (
          <p className="text-muted">{copy.gamesFailed}</p>
        ) : cafe.games.length === 0 ? (
          <p className="text-muted">{copy.noGames}</p>
        ) : (
          <p>{cafe.games.map((game) => game.name).join(', ')}</p>
        )}
      </Section>
      {cafe.amenities.length === 0 ? null : (
        <Section title={copy.amenitiesTitle}>
          <p>{cafe.amenities.map(amenityLabel).join(', ')}</p>
        </Section>
      )}
    </section>
  );
}
