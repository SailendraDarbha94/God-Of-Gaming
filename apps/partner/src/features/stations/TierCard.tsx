'use client';

import {
  formatRateCard,
  formatTierRate,
  STATION_KIND_LABELS,
  type PartnerTier,
  type Uuid,
} from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { useInPlace } from '@/components/useInPlace';
import { describeStations } from '@/features/cafes/stations';
import { saveErrorMessage } from '@/lib/save-error';

import { AddStations } from './AddStations';
import { copy, deleteTierQuestion } from './copy';
import { useDeleteTier } from './queries';
import { StationRow } from './StationRow';
import { TierForm } from './TierForm';

function TierFacts({ tier }: { tier: PartnerTier }) {
  const specs = Object.values(tier.specs);
  return (
    <div className="mt-1 text-sm">
      <p>{formatRateCard(tier) ?? formatTierRate(tier)}</p>
      <p className="text-muted">
        {STATION_KIND_LABELS[tier.kind]} · {describeStations(tier)}
      </p>
      {tier.description === null ? null : <p className="mt-2">{tier.description}</p>}
      {specs.length === 0 ? null : <p className="text-muted mt-2">{specs.join(' · ')}</p>}
    </div>
  );
}

/** A tier and its stations to read only, for staff. */
export function TierSummaryCard({ tier }: { tier: PartnerTier }) {
  return (
    <section className="panel">
      <h2 className="panel-title">{tier.name}</h2>
      <TierFacts tier={tier} />
      <ul className="divide-border mt-3 divide-y text-sm">
        {tier.stations.map((station) => (
          <li key={station.id} className="flex justify-between gap-4 py-2">
            <span className="font-semibold">{station.label}</span>
            <span className="text-muted">
              {station.isActive
                ? station.isAppBookable
                  ? copy.forApp
                  : copy.counterOnly
                : copy.outOfService}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Props {
  cafeId: Uuid;
  tier: PartnerTier;
  tiers: readonly PartnerTier[];
}

export function TierCard({ cafeId, tier, tiers }: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  const remove = useDeleteTier(cafeId);

  return (
    <section className="panel">
      <h2 className="panel-title">{tier.name}</h2>
      {isOpen ? (
        <div ref={contentRef} className="mt-4">
          <TierForm cafeId={cafeId} tier={tier} tiers={tiers} onDone={close} />
        </div>
      ) : (
        <>
          <TierFacts tier={tier} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              ref={openerRef}
              type="button"
              aria-label={`${copy.editTier}: ${tier.name}`}
              onClick={open}
              className="btn btn-secondary"
            >
              {copy.editTier}
            </button>
            <ConfirmButton
              label={copy.deleteTier}
              name={`${copy.deleteTier}: ${tier.name}`}
              question={deleteTierQuestion(tier.name, tier.stations.length)}
              confirmLabel={copy.deleteTier}
              isPending={remove.isPending}
              onConfirm={() => {
                remove.mutate(tier.id);
              }}
            />
          </div>
          <p role="alert" className="text-danger mt-2 text-sm empty:hidden">
            {remove.isError ? saveErrorMessage(remove.error, { conflict: copy.tierBooked }) : null}
          </p>
        </>
      )}
      {tier.stations.length === 0 ? null : (
        <ul className="divide-border border-border mt-4 divide-y border-t">
          {tier.stations.map((station) => (
            <StationRow key={station.id} cafeId={cafeId} station={station} />
          ))}
        </ul>
      )}
      <div className="border-border mt-2 border-t pt-4">
        <AddStations cafeId={cafeId} tier={tier} />
      </div>
    </section>
  );
}
