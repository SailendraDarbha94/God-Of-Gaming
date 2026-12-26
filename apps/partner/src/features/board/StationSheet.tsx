'use client';

import { Sheet } from '@/components/Sheet';
import { ServiceSwitch } from '@/features/stations/ServiceSwitch';

import type { CounterContext } from './BookingActions';
import { BookingCard } from './BookingCard';
import { copy, nextUp, stationState } from './copy';
import type { FloorStation } from './floor';

interface Props extends CounterContext {
  onFloor: FloorStation;
  onBlock: () => void;
  onClose: () => void;
}

/** All that can be done with one station: what is on it now, a block, and out of service. */
export function StationSheet({ onFloor, onBlock, onClose, ...counter }: Props) {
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
            <BookingCard booking={state.by.booking} {...counter} onDone={onClose} />
          </ul>
        ) : null}
        {station.isActive ? (
          <button type="button" onClick={onBlock} className="btn btn-secondary w-full">
            {copy.block}
          </button>
        ) : null}
        <ServiceSwitch cafe={counter.cafe} station={station} />
      </div>
    </Sheet>
  );
}
