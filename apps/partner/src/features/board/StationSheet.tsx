'use client';

import type { IsoInstant, PartnerCafe } from '@gog/domain';

import { Sheet } from '@/components/Sheet';
import { ServiceSwitch } from '@/features/stations/ServiceSwitch';

import { BookingCard } from './BookingCard';
import { copy, nextUp, stationState } from './copy';
import type { FloorStation } from './floor';
import type { Acknowledging } from './SeenButton';

interface Props {
  cafe: PartnerCafe;
  onFloor: FloorStation;
  now: IsoInstant;
  acknowledging: Acknowledging | null;
  onBlock: () => void;
  onClose: () => void;
}

/** All that can be done with one station: what is on it now, a block, and out of service. */
export function StationSheet({ cafe, onFloor, now, acknowledging, onBlock, onClose }: Props) {
  const { station, state, next } = onFloor;
  return (
    <Sheet
      title={station.label}
      lead={
        <>
          <p>{stationState(state)}</p>
          {next === null ? null : <p>{nextUp(next)}</p>}
        </>
      }
      closeLabel={copy.close}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {state.kind === 'in_use' ? (
          <ul>
            <BookingCard
              booking={state.by.booking}
              now={now}
              acknowledging={acknowledging}
              onDone={onClose}
            />
          </ul>
        ) : null}
        {station.isActive ? (
          <button type="button" onClick={onBlock} className="btn btn-secondary w-full">
            {copy.block}
          </button>
        ) : null}
        <ServiceSwitch cafe={cafe} station={station} />
      </div>
    </Sheet>
  );
}
