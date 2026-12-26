'use client';

import { copy } from './copy';
import { turnSoundOn } from './sound';

/**
 * Nothing hides this while sound is off, whatever was chosen before: the board would be silent and
 * nobody would know.
 */
export function SoundOff() {
  return (
    <button
      type="button"
      onClick={turnSoundOn}
      className="border-danger bg-surface text-danger hover:border-text min-h-14 w-full rounded-lg border-2 px-4 py-3 text-base font-bold"
    >
      {copy.turnSoundOn}
    </button>
  );
}
