import type { ReactNode } from 'react';

import { copy } from './copy';

interface Props {
  isPending: boolean;
  isEdited: boolean;
  isSaved: boolean;
  /** Why the last attempt was refused, in words. */
  error: string | null;
  label?: string;
  /** What to say once it is saved. */
  savedMessage?: string;
  children?: ReactNode;
}

/** The button that sends a form and, beside it, how that went. */
export function SaveRow({
  isPending,
  isEdited,
  isSaved,
  error,
  label = copy.save,
  savedMessage = copy.saved,
  children,
}: Props) {
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          aria-disabled={isPending}
          className="btn btn-primary aria-disabled:opacity-60"
        >
          {isPending ? copy.saving : label}
        </button>
        {children}
        <p role="status" className="text-muted text-sm empty:hidden">
          {isPending ? null : isEdited ? copy.notSavedYet : isSaved ? savedMessage : null}
        </p>
      </div>
      <p role="alert" className="text-danger mt-3 text-sm empty:hidden">
        {error}
      </p>
    </div>
  );
}
