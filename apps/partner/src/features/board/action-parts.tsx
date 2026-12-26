import type { PartnerBooking } from '@gog/domain';
import type { UseMutationResult } from '@tanstack/react-query';

export interface ActionProps {
  booking: PartnerBooking;
  onDone: () => void;
}

/**
 * Makes the change, then `onDone`. Not by the mutation's own callback, which is dropped when what
 * changed also took the button off the page.
 */
export function apply<T>(
  change: UseMutationResult<PartnerBooking, Error, T>,
  input: T,
  onDone: () => void,
): void {
  change.mutateAsync(input).then(onDone, () => undefined);
}

/** What is wrong, on a line of its own below the buttons. */
export function Refusal({ children }: { children: string | null }) {
  return (
    <p role="alert" className="text-danger w-full text-sm empty:hidden">
      {children}
    </p>
  );
}
