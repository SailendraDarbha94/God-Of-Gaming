'use client';

import type { PartnerCafe } from '@gog/domain';

import { CafeScreen } from '@/features/cafes/CafeScreen';
import { DetailsSummary, HoursSummary, Panel } from '@/features/cafes/summaries';
import { env } from '@/lib/env';

import { copy } from './copy';
import { DetailsForm } from './DetailsForm';
import { GamesPicker, GamesSummary } from './GamesPicker';
import { HoursForm } from './HoursForm';

function PublicPageLink({ cafe }: { cafe: PartnerCafe }) {
  if (cafe.status !== 'live' || env.websiteUrl === null) {
    return null;
  }
  return (
    <a
      href={`${env.websiteUrl}/cafes/${cafe.slug}`}
      target="_blank"
      rel="noreferrer"
      className="text-link text-sm"
    >
      {copy.viewPublicPage}
    </a>
  );
}

function Listing({ cafe }: { cafe: PartnerCafe }) {
  const canEdit = cafe.role !== 'staff';
  return (
    <>
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-1">{canEdit ? copy.lead : copy.readOnly}</p>
      <PublicPageLink cafe={cafe} />
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <Panel title={copy.detailsTitle}>
          {canEdit ? <DetailsForm cafe={cafe} /> : <DetailsSummary cafe={cafe} />}
        </Panel>
        <div className="grid gap-4">
          <Panel title={copy.hoursTitle}>
            {canEdit ? <HoursForm cafe={cafe} /> : <HoursSummary hours={cafe.hours} />}
          </Panel>
          <Panel title={copy.gamesTitle}>
            {canEdit ? <GamesPicker cafe={cafe} /> : <GamesSummary cafe={cafe} />}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** What the public sees of a cafe, in three parts that are saved on their own; staff may read it. */
export function ListingScreen() {
  // Keyed by the cafe, so one cafe's unsaved words never end up in another's form.
  return <CafeScreen>{(cafe) => <Listing key={cafe.id} cafe={cafe} />}</CafeScreen>;
}
