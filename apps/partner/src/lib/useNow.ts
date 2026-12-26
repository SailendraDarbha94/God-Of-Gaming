import type { IsoInstant } from '@gog/domain';
import { useEffect, useState } from 'react';

import { nowIso } from './clock';

const TICK_MS = 10_000;

/** The server's time, for a screen that has to keep up with it. */
export function useNow(): IsoInstant {
  const [now, setNow] = useState(nowIso);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(nowIso());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}
