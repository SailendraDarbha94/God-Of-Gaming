'use client';

import type { PartnerCafe } from '@gog/domain';

import { CafeScreen } from '@/features/cafes/CafeScreen';

import { AppBookingsSwitch } from './AppBookingsSwitch';
import { Approval } from './Approval';
import { Closures } from './Closures';
import { copy } from './copy';
import { RulesForm } from './RulesForm';

function Settings({ cafe }: { cafe: PartnerCafe }) {
  return (
    <>
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-1">{cafe.role === 'staff' ? copy.staffLead : copy.lead}</p>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <AppBookingsSwitch cafe={cafe} />
          {cafe.role === 'operator' ? <Approval cafe={cafe} /> : null}
          <RulesForm cafe={cafe} />
        </div>
        <Closures cafe={cafe} />
      </div>
    </>
  );
}

/** Whether the app sells this cafe's stations, how soon, and when not at all. */
export function SettingsScreen() {
  return <CafeScreen>{(cafe) => <Settings key={cafe.id} cafe={cafe} />}</CafeScreen>;
}
