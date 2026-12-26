import 'client-only';

import { createServerClock } from '@gog/data/client';
import type { IsoInstant } from '@gog/domain';

let clock: ReturnType<typeof createServerClock> | undefined;

/**
 * The one clock of the tab, corrected by the server's responses: a counter PC's own can be minutes out,
 * and the board says who is playing now. Built on the first call, like the repositories.
 */
export function getClock(): ReturnType<typeof createServerClock> {
  clock ??= createServerClock();
  return clock;
}

export function nowIso(): IsoInstant {
  return getClock().now();
}
