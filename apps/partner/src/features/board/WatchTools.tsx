'use client';

import { copy } from './copy';
import { playAlert } from './sound';
import { useWakeLock } from './useWakeLock';

function KeepScreenOn() {
  const { state, toggle } = useWakeLock();
  return (
    <>
      <button
        type="button"
        aria-pressed={state === 'on'}
        onClick={toggle}
        className="btn btn-secondary aria-pressed:border-accent aria-pressed:text-accent"
      >
        {copy.keepScreenOn}
      </button>
      {state === 'refused' ? (
        <p role="alert" className="text-danger w-full text-sm">
          {copy.keepScreenOnFailed}
        </p>
      ) : null}
    </>
  );
}

/** For a screen that is watched all shift: to hear that it can be heard, and to keep it awake. */
export function WatchTools({ isSoundOn }: { isSoundOn: boolean }) {
  return (
    <div className="flex max-w-md flex-wrap items-center gap-3">
      {isSoundOn ? (
        <button type="button" onClick={playAlert} className="btn btn-secondary">
          {copy.testSound}
        </button>
      ) : null}
      {'wakeLock' in navigator ? <KeepScreenOn /> : null}
      <p className="text-muted w-full text-xs max-md:hidden">{copy.keepTabVisible}</p>
      <p className="text-muted w-full text-xs md:hidden">{copy.keepPhoneOpen}</p>
    </div>
  );
}
