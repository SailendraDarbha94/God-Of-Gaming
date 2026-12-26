'use client';

import { useId } from 'react';

import { copy } from './copy';

/** Where staff type the code a player shows them; `search.ts` finds the booking. */
export function CodeSearch({
  typed,
  onChange,
}: {
  typed: string;
  onChange: (typed: string) => void;
}) {
  const id = useId();
  return (
    <div className="w-full max-w-md">
      <label htmlFor={id} className="text-sm font-semibold">
        {copy.search}
      </label>
      <input
        id={id}
        type="search"
        value={typed}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="field mt-1"
      />
      <p id={`${id}-hint`} className="text-muted mt-1 text-sm">
        {copy.searchHint}
      </p>
    </div>
  );
}
