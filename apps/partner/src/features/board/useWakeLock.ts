import { useEffect, useState } from 'react';

export type WakeLockState = 'off' | 'on' | 'refused';

/**
 * Keeps the screen on while asked to. The browser lets go whenever the page is hidden, so it is asked
 * again each time the page comes back.
 */
export function useWakeLock(): { state: WakeLockState; toggle: () => void } {
  const [state, setState] = useState<WakeLockState>('off');
  const isWanted = state === 'on';

  useEffect(() => {
    if (!isWanted) {
      return;
    }
    let isOver = false;
    let lock: WakeLockSentinel | undefined;
    const ask = async () => {
      if (document.visibilityState !== 'visible' || lock?.released === false) {
        return;
      }
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (isOver) {
          await granted.release();
        } else {
          lock = granted;
        }
      } catch (error) {
        console.warn('The screen cannot be kept on', error);
        if (!isOver) {
          setState('refused');
        }
      }
    };
    const onVisible = () => {
      void ask();
    };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [isWanted]);

  return {
    state,
    toggle: () => {
      setState(isWanted ? 'off' : 'on');
    },
  };
}
