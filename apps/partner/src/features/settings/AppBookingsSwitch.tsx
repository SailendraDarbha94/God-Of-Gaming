'use client';

import { appBookingsChecklist, type AppBookingsRequirement, type PartnerCafe } from '@gog/domain';
import Link from 'next/link';

import { ConfirmButton } from '@/components/ConfirmButton';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { appBookingsMeaning } from '@/features/cafes/copy';
import { Panel } from '@/features/cafes/summaries';
import { formatOnOff } from '@/lib/format';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, FIXES, REQUIREMENTS } from './copy';
import { useSetAppBookings } from './queries';

/** The way to the screen that puts it right, where there is one. */
function Fix({ cafe, requirement }: { cafe: PartnerCafe; requirement: AppBookingsRequirement }) {
  switch (requirement) {
    case 'listed':
      return (
        <Link href={`/cafes/${cafe.id}/preview`} className="text-link">
          {FIXES.listed}
        </Link>
      );
    case 'pledged_station':
      return (
        <Link href={`/cafes/${cafe.id}/stations`} className="text-link">
          {FIXES.pledged_station}
        </Link>
      );
    case 'not_suspended':
    case 'approved':
      return null;
  }
}

function TurnOn({ cafe }: { cafe: PartnerCafe }) {
  const missing = appBookingsChecklist(cafe);
  const set = useSetAppBookings(cafe.id);
  if (cafe.role === 'staff') {
    return <p className="text-muted">{copy.ownerTurnsOn}</p>;
  }
  return (
    <>
      {missing.length === 0 ? (
        <button
          type="button"
          aria-disabled={set.isPending}
          onClick={() => {
            if (!set.isPending) {
              set.mutate(true);
            }
          }}
          className="btn btn-primary aria-disabled:opacity-60"
        >
          {set.isPending ? copy.turningOn : copy.turnOn}
        </button>
      ) : (
        <>
          <p className="font-semibold">{copy.missingTitle}</p>
          <ul className="divide-border divide-y">
            {missing.map((requirement) => (
              <li key={requirement} className="py-2">
                <p>{REQUIREMENTS[requirement]}</p>
                <Fix cafe={cafe} requirement={requirement} />
              </li>
            ))}
          </ul>
        </>
      )}
      <p role="alert" className="text-danger mt-2 empty:hidden">
        {set.isError ? saveErrorMessage(set.error, { not_ready: copy.notReady }) : null}
      </p>
    </>
  );
}

function TurnOff({ cafe }: { cafe: PartnerCafe }) {
  const set = useSetAppBookings(cafe.id);
  return (
    <>
      <ConfirmButton
        label={copy.turnOff}
        question={cafe.role === 'staff' ? copy.turnOffQuestionStaff : copy.turnOffQuestion}
        confirmLabel={copy.turnOff}
        isPending={set.isPending}
        onConfirm={() => {
          set.mutate(false);
        }}
      />
      <p role="alert" className="text-danger mt-2 empty:hidden">
        {set.isError ? saveErrorMessage(set.error) : null}
      </p>
    </>
  );
}

/** The cafe's own switch. Anyone there may turn it off; what it takes to turn it on is listed. */
export function AppBookingsSwitch({ cafe }: { cafe: PartnerCafe }) {
  const isOn = cafe.appBookingsEnabled;
  const state = useFocusAfterChange<HTMLDivElement>(isOn);
  return (
    <Panel title={copy.appBookings}>
      <div ref={state} tabIndex={-1} role="status">
        <p className="font-display text-lg font-bold">{formatOnOff(isOn)}</p>
        <p className="text-muted">{appBookingsMeaning(isOn)}</p>
      </div>
      <div className="mt-4">{isOn ? <TurnOff cafe={cafe} /> : <TurnOn cafe={cafe} />}</div>
    </Panel>
  );
}
