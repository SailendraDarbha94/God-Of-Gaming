'use client';

import {
  formatRateCard,
  formatTierRate,
  STATION_KIND_LABELS,
  type PartnerCafe,
  type PartnerTier,
} from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { useInPlace } from '@/components/useInPlace';
import { describeStations } from '@/features/cafes/stations';
import { saveErrorMessage } from '@/lib/save-error';

import { AddStations } from './AddStations';
import { copy, deleteTierQuestion } from './copy';
import { useDeleteTier } from './queries';
import { ServiceSwitch } from './ServiceSwitch';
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

interface Props {
  cafe: PartnerCafe;
  tier: PartnerTier;
}

/** A tier for staff, who may only take its stations out of service. */
export function TierSummaryCard({ cafe, tier }: Props) {
  return (
    <section className="panel">
      <h2 className="panel-title">{tier.name}</h2>
      <TierFacts tier={tier} />
      <ul className="divide-border mt-3 divide-y text-sm">
        {tier.stations.map((station) => (
          <li
            key={station.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
          >
            <span>
              <span className="font-semibold">{station.label}</span>{' '}
              <span className="text-muted">
                {station.isAppBookable ? copy.forApp : copy.counterOnly}
              </span>
            </span>
            <ServiceSwitch cafe={cafe} station={station} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TierCard({ cafe, tier }: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  const remove = useDeleteTier(cafe.id);

  return (
    <section className="panel">
      <h2 className="panel-title">{tier.name}</h2>
      {isOpen ? (
        <div ref={contentRef} className="mt-4">
          <TierForm cafeId={cafe.id} tier={tier} tiers={cafe.tiers} onDone={close} />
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
            <StationRow key={station.id} cafe={cafe} station={station} />
          ))}
        </ul>
      )}
      <div className="border-border mt-2 border-t pt-4">
        <AddStations cafeId={cafe.id} tier={tier} />
      </div>
    </section>
  );
}
