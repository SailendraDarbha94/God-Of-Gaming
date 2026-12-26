'use client';

import { copy } from './form/copy';
import { useInPlace } from './useInPlace';

interface Props {
  label: string;
  /** What a screen reader calls it, when `label` alone does not say what it acts on. */
  name?: string;
  /** Says what will happen, and to what. */
  question: string;
  confirmLabel: string;
  /** What leaves everything as it is, where "Cancel" could mean the action itself. */
  keepLabel?: string;
  /** What the button that opens the question looks like. */
  className?: string;
  isPending: boolean;
  onConfirm: () => void;
}

/** A button whose action cannot be taken back: it asks once, in place. */
export function ConfirmButton({
  label,
  name,
  question,
  confirmLabel,
  keepLabel = copy.cancel,
  className = 'btn btn-secondary',
  isPending,
  onConfirm,
}: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();

  if (!isOpen) {
    return (
      <button
        ref={openerRef}
        type="button"
        aria-label={name}
        aria-disabled={isPending}
        className={`${className} aria-disabled:opacity-60`}
        onClick={() => {
          if (!isPending) {
            open();
          }
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <div
      ref={contentRef}
      role="group"
      aria-label={question}
      className="flex w-full flex-wrap items-center gap-3"
    >
      <p className="w-full text-sm">{question}</p>
      <button
        type="button"
        className="btn btn-danger"
        onClick={() => {
          close();
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button type="button" className="btn btn-secondary" onClick={close}>
        {keepLabel}
      </button>
    </div>
  );
}
