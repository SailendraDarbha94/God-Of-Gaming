import type { PartnerCafe, PublishRequirement } from '@gog/domain';
import Link from 'next/link';

import { copy, FIXES, REQUIREMENTS } from './copy';

/** The way to the screen that puts it right, for those who can. An owner accepts the terms below. */
function Fix({ cafe, requirement }: { cafe: PartnerCafe; requirement: PublishRequirement }) {
  if (cafe.role === 'staff') {
    return null;
  }
  switch (requirement) {
    case 'hours':
      return (
        <Link href={`/cafes/${cafe.id}/listing`} className="text-link">
          {FIXES.hours}
        </Link>
      );
    case 'stations':
      return (
        <Link href={`/cafes/${cafe.id}/stations`} className="text-link">
          {FIXES.stations}
        </Link>
      );
    case 'owner_terms':
      return cafe.role === 'owner' ? null : (
        <Link href={`/cafes/${cafe.id}/team`} className="text-link">
          {FIXES.owner_terms}
        </Link>
      );
    case 'live_city':
    case 'not_suspended':
      return null;
  }
}

/** What still keeps the cafe from being listed (`publishChecklist`). */
export function Checklist({ cafe, missing }: { cafe: PartnerCafe; missing: PublishRequirement[] }) {
  if (missing.length === 0) {
    return <p>{copy.checklistClear}</p>;
  }
  return (
    <ul className="divide-border divide-y">
      {missing.map((requirement) => (
        <li key={requirement} className="py-2">
          <p>{REQUIREMENTS[requirement]}</p>
          <Fix cafe={cafe} requirement={requirement} />
        </li>
      ))}
    </ul>
  );
}
