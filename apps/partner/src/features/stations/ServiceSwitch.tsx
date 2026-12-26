'use client';

import type { PartnerCafe, Station } from '@gog/domain';
import { useState } from 'react';

import { Checkbox } from '@/components/form/fields';
import { BookingsInTheWay } from '@/features/board/BookingsInTheWay';
import { isConflict } from '@/lib/errors';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, stationInTheWay } from './copy';
import { useSetStationActive } from './queries';

interface Props {
  cafe: PartnerCafe;
  station: Station;
}

/**
 * Takes a station out of service, or puts it back, as it is ticked; staff may too. When app bookings are
 * on it, it says so and shows them.
 */
export function ServiceSwitch({ cafe, station }: Props) {
  // What was just ticked, until the cafe says the same.
  const [ticked, setTicked] = useState<boolean | null>(null);
  if (ticked === !station.isActive) {
    setTicked(null);
  }
  const setActive = useSetStationActive(cafe.id, station.id);
  const hasBookings = isConflict(setActive.error);

  return (
    <div className="min-w-0">
      <Checkbox
        label={
          <>
            <span className="sr-only">{station.label}: </span>
            {copy.outOfService}
          </>
        }
        isChecked={ticked ?? !station.isActive}
        isDisabled={setActive.isPending}
        onChange={(isOut) => {
          setTicked(isOut);
          setActive.mutate(!isOut, {
            onError: () => {
              setTicked(null);
            },
          });
        }}
      />
      <p role="alert" className="text-danger text-sm empty:hidden">
        {setActive.isError && !hasBookings ? saveErrorMessage(setActive.error) : null}
      </p>
      {hasBookings ? (
        <BookingsInTheWay
          cafe={cafe}
          refusal={stationInTheWay(station.label)}
          canMove
          isInTheWay={({ seats }) =>
            seats.some(
              ({ stationId, releasedAt }) => stationId === station.id && releasedAt === null,
            )
          }
        />
      ) : null}
    </div>
  );
}
