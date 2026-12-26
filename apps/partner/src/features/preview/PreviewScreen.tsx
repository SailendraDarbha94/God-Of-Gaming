'use client';

import { previewCafe, publishChecklist, type PartnerCafe } from '@gog/domain';

import { Skeleton } from '@/components/Skeleton';
import { CafeScreen } from '@/features/cafes/CafeScreen';
import { STATUS_MEANING } from '@/features/cafes/copy';
import { PublicPageLink } from '@/features/cafes/PublicPageLink';
import { Panel } from '@/features/cafes/summaries';
import { useGames } from '@/features/listing/queries';
import { CAFE_STATUS_LABELS } from '@/lib/format';

import { Checklist } from './Checklist';
import { copy } from './copy';
import { PublicListing } from './PublicListing';
import { PublishControls } from './PublishControls';
import { Suspension } from './Suspension';
import { TermsAcceptance } from './TermsAcceptance';

function Preview({ cafe }: { cafe: PartnerCafe }) {
  const games = useGames();
  const missing = publishChecklist(cafe);
  return (
    <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      {games.isPending ? (
        <Skeleton label={copy.loading} rows={4} />
      ) : (
        <PublicListing cafe={previewCafe(cafe, games.data ?? [])} haveGamesFailed={games.isError} />
      )}
      <div className="grid gap-4">
        <Panel title={copy.statusTitle}>
          <p className="font-semibold">{CAFE_STATUS_LABELS[cafe.status]}</p>
          <p className="text-muted">{STATUS_MEANING[cafe.status]}</p>
          <PublicPageLink cafe={cafe} />
        </Panel>
        {cafe.status === 'live' && missing.length === 0 ? null : (
          <Panel title={cafe.status === 'live' ? copy.checklistTitleLive : copy.checklistTitle}>
            <Checklist cafe={cafe} missing={missing} />
          </Panel>
        )}
        <Panel title={copy.termsTitle}>
          <TermsAcceptance cafe={cafe} />
        </Panel>
        {cafe.role === 'staff' ? null : (
          <Panel title={copy.publishTitle}>
            <PublishControls cafe={cafe} isReady={missing.length === 0} />
          </Panel>
        )}
        {cafe.role === 'operator' ? (
          <Panel title={copy.suspensionTitle}>
            <Suspension cafe={cafe} />
          </Panel>
        ) : null}
      </div>
    </div>
  );
}

/** The cafe as the public will see it and, beside it, what it takes to list it. */
export function PreviewScreen() {
  return (
    <CafeScreen>
      {(cafe) => (
        <>
          <h1 className="page-title">{copy.title}</h1>
          <p className="text-muted mt-1">{copy.lead}</p>
          <Preview key={cafe.id} cafe={cafe} />
        </>
      )}
    </CafeScreen>
  );
}
