import type { ReactNode } from 'react';

/** A failure that leaves the screen usable, such as a refresh that did not go through. */
export function Banner({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border-danger text-text mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm"
    >
      {children}
    </div>
  );
}
