import { useCallback, useRef } from 'react';

import { Badge } from '@/components/Badge';

import { copy, nextUp, stationState } from './copy';
import type { FloorStation } from './floor';

interface Props {
  onFloor: FloorStation;
  onWalkIn: () => void;
  onMore: () => void;
}

/** The button that is on every station's row, whatever its state; the focus comes back to it. */
export function moreButtonId(stationId: string): string {
  return `more-${stationId}`;
}

/** One station on the floor: its state in words, what comes next on it today, and what to do with it. */
export function StationRow({ onFloor: { station, state, next }, onWalkIn, onMore }: Props) {
  const stateId = `state-${station.id}`;
  const more = useRef<HTMLButtonElement>(null);
  // "Walk-in" goes once the station is taken. If the focus was on it, it stays in the row.
  const walkIn = useCallback(
    (button: HTMLButtonElement) => () => {
      if (document.activeElement === button) {
        more.current?.focus({ preventScroll: true });
      }
    },
    [],
  );
  return (
    <li data-station={station.id} className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-display text-base font-bold break-words">{station.label}</span>
          {station.isAppBookable ? <Badge>{copy.forTheApp}</Badge> : null}
        </p>
        <div id={stateId}>
          <p
            className={`font-semibold ${state.kind === 'free' ? 'text-accent' : state.kind === 'out_of_service' ? 'text-muted' : ''}`}
          >
            {stationState(state)}
          </p>
          {next === null ? null : <p className="text-muted">{nextUp(next)}</p>}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {state.kind === 'free' ? (
          <button
            ref={walkIn}
            type="button"
            data-action="walk-in"
            aria-label={`${copy.walkIn}: ${station.label}`}
            onClick={onWalkIn}
            className="btn btn-primary px-3"
          >
            {copy.walkIn}
          </button>
        ) : null}
        <button
          ref={more}
          id={moreButtonId(station.id)}
          type="button"
          data-action="more"
          aria-label={`${copy.more}: ${station.label}`}
          aria-describedby={stateId}
          onClick={onMore}
          className="btn btn-secondary px-3"
        >
          {copy.more}
        </button>
      </div>
    </li>
  );
}
