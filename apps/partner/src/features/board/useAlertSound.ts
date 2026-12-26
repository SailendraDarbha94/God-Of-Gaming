import { useEffect, useRef, useSyncExternalStore } from 'react';

import { nextAlert, NOTHING_HEARD, type AlertReasons } from './alerts';
import { isSoundOn, onSoundChange, playAlert, turnSoundOn, wasSoundTurnedOnHere } from './sound';

/** What counts as touching the page, on a mouse, a touch screen and a keyboard. */
const TOUCHES = ['pointerup', 'click', 'keydown'] as const;

/** Whether the alert can be heard. Where it was turned on before, any tap turns it on again. */
function useSound(): boolean {
  const isOn = useSyncExternalStore(onSoundChange, isSoundOn);
  useEffect(() => {
    if (isOn || !wasSoundTurnedOnHere()) {
      return;
    }
    for (const touch of TOUCHES) {
      document.addEventListener(touch, turnSoundOn);
    }
    return () => {
      for (const touch of TOUCHES) {
        document.removeEventListener(touch, turnSoundOn);
      }
    };
  }, [isOn]);
  return isOn;
}

/** Sounds the alert for as long as `alerts.ts` finds a reason to. Returns whether it can be heard. */
export function useAlertSound({ untilSeen, once }: AlertReasons): boolean {
  const isOn = useSound();
  const last = useRef(NOTHING_HEARD);
  // Each poll brings new arrays that mostly say the same, which must not restart the minute.
  const reasons = JSON.stringify({ untilSeen, once });

  useEffect(() => {
    if (!isOn) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const next = nextAlert(last.current, JSON.parse(reasons) as AlertReasons, performance.now());
      last.current = next.state;
      if (next.sounds) {
        playAlert();
      }
      if (next.dueInMs !== null) {
        timer = setTimeout(check, next.dueInMs);
      }
    };
    check();
    return () => {
      clearTimeout(timer);
    };
  }, [isOn, reasons]);

  return isOn;
}
