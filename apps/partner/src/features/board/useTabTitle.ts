import { useEffect } from 'react';

import { copy } from './copy';

/**
 * Keeps the tab's title current, for a board that is open behind something else. The next page sets its
 * own, so there is nothing to put back.
 */
export function useTabTitle(title: string, isSoundOn: boolean): void {
  useEffect(() => {
    document.title = isSoundOn ? title : `${copy.soundOff} · ${title}`;
  }, [title, isSoundOn]);
}
