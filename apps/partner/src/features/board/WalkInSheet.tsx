'use client';

import { formatDuration, type IsoInstant, type PartnerCafe } from '@gog/domain';

import { Sheet } from '@/components/Sheet';
import { saveErrorMessage } from '@/lib/save-error';

import { endOfWalkIn, isOverBy, WALK_IN_MINUTES } from './blocks';
import { bookedFrom, copy, untilTime, walkInTitle } from './copy';
import type { FloorStation } from './floor';
import { useCreateBlock } from './queries';

interface Props {
  cafe: PartnerCafe;
  onFloor: FloorStation;
  now: IsoInstant;
  onClose: () => void;
}

/** The second of the two taps a walk-in takes: how long. It starts at once. */
export function WalkInSheet({ cafe, onFloor: { station, freeUntil }, now, onClose }: Props) {
  const create = useCreateBlock(cafe.id);
  const lengths = WALK_IN_MINUTES.map((minutes) => {
    const endsAt = endOfWalkIn(now, minutes);
    return { minutes, endsAt, isFree: isOverBy(endsAt, freeUntil) };
  });
  return (
    <Sheet
      title={walkInTitle(station.label)}
      lead={copy.walkInLead}
      closeLabel={copy.close}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        {lengths.map(({ minutes, endsAt, isFree }) => (
          <button
            key={minutes}
            type="button"
            aria-disabled={!isFree || create.isPending}
            onClick={() => {
              if (isFree && !create.isPending) {
                create.mutate(
                  {
                    cafeId: cafe.id,
                    tierId: station.tierId,
                    stationIds: [station.id],
                    seatCount: null,
                    startsAt: null,
                    durationMinutes: minutes,
                    kind: 'walk_in',
                    note: null,
                  },
                  { onSuccess: onClose },
                );
              }
            }}
            className="btn btn-primary min-h-16 flex-col gap-0 text-base aria-disabled:opacity-60"
          >
            {formatDuration(minutes)}
            <span className="text-xs font-normal">{untilTime(endsAt)}</span>
          </button>
        ))}
      </div>
      {freeUntil === null || lengths.every(({ isFree }) => isFree) ? null : (
        <p className="mt-3 text-sm">{bookedFrom(freeUntil, now)}</p>
      )}
      <p role="alert" className="text-danger mt-3 text-sm empty:hidden">
        {create.isError
          ? saveErrorMessage(create.error, { not_enough_seats: copy.stationTaken })
          : null}
      </p>
    </Sheet>
  );
}
