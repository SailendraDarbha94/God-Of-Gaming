'use client';

import type { PartnerCafe } from '@gog/domain';
import Link from 'next/link';

import { ErrorState } from '@/components/StateMessage';
import { CafeScreen } from '@/features/cafes/CafeScreen';

import { AddPhotos } from './AddPhotos';
import { copy } from './copy';
import { ListedPhotos } from './ListedPhotos';

function Photos({ cafe }: { cafe: PartnerCafe }) {
  if (cafe.role !== 'operator') {
    return (
      <ErrorState title={copy.refusalTitle} message={copy.refusal}>
        <Link href={`/cafes/${cafe.id}/listing`} className="btn btn-primary">
          {copy.backToListing}
        </Link>
      </ErrorState>
    );
  }
  return (
    <>
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-1">{copy.lead}</p>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <AddPhotos cafe={cafe} />
        <ListedPhotos cafe={cafe} />
      </div>
    </>
  );
}

/** A cafe's photos, which only an operator may change; the database refuses everyone else. */
export function PhotosScreen() {
  return <CafeScreen>{(cafe) => <Photos key={cafe.id} cafe={cafe} />}</CafeScreen>;
}
