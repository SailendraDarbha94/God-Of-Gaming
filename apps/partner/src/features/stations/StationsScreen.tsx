'use client';

import type { PartnerCafe } from '@gog/domain';

import { useInPlace } from '@/components/useInPlace';
import { CafeScreen } from '@/features/cafes/CafeScreen';

import { copy } from './copy';
import { TierCard, TierSummaryCard } from './TierCard';
import { TierForm } from './TierForm';

function NewTier({ cafe }: { cafe: PartnerCafe }) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  if (!isOpen) {
    return (
      <button
        ref={openerRef}
        type="button"
        onClick={open}
        className="btn btn-primary justify-self-start"
      >
        {copy.addTier}
      </button>
    );
  }
  return (
    <section className="panel">
      <h2 className="panel-title">{copy.newTier}</h2>
      <div ref={contentRef} className="mt-4">
        <TierForm cafeId={cafe.id} tier={null} tiers={cafe.tiers} onDone={close} />
      </div>
    </section>
  );
}

function Stations({ cafe }: { cafe: PartnerCafe }) {
  const canEdit = cafe.role !== 'staff';
  return (
    <>
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-1">{canEdit ? copy.lead : copy.readOnly}</p>
      {cafe.tiers.length === 0 ? <p className="mt-6">{copy.noTiers}</p> : null}
      <div className="mt-6 grid max-w-3xl gap-4">
        {cafe.tiers.map((tier) =>
          canEdit ? (
            <TierCard key={tier.id} cafeId={cafe.id} tier={tier} tiers={cafe.tiers} />
          ) : (
            <TierSummaryCard key={tier.id} tier={tier} />
          ),
        )}
        {canEdit ? <NewTier cafe={cafe} /> : null}
      </div>
    </>
  );
}

/** What a cafe has to play on, and at what price; staff may read it. */
export function StationsScreen() {
  return <CafeScreen>{(cafe) => <Stations key={cafe.id} cafe={cafe} />}</CafeScreen>;
}
