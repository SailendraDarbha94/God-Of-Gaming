import { Badge } from '@/components/Badge';

import { copy, inUse, nextUp } from './copy';
import type { FloorStation } from './floor';

/** One station on the floor: its state in words, and what comes next on it today. */
export function StationRow({ station, state, next }: FloorStation) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <span className="font-display w-20 shrink-0 font-bold break-words">{station.label}</span>
      <span className="min-w-0 flex-1 basis-32 text-sm">
        <span
          className={`block font-semibold ${state.kind === 'free' ? 'text-accent' : state.kind === 'out_of_service' ? 'text-muted' : ''}`}
        >
          {state.kind === 'free'
            ? copy.free
            : state.kind === 'in_use'
              ? inUse(state.by)
              : copy.outOfService}
        </span>
        {next === null ? null : <span className="text-muted block">{nextUp(next)}</span>}
      </span>
      {station.isAppBookable ? <Badge>{copy.forTheApp}</Badge> : null}
    </li>
  );
}
