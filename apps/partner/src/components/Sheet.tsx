'use client';

import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  /** Under the title, what it is about. */
  lead?: ReactNode;
  /** What the button that leaves it says. */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Something to do before going back to the page: at the bottom of a phone, by the thumb, and in the
 * middle of a wider screen. It is there while it is rendered. The browser's own modal `<dialog>` keeps
 * the focus inside, closes on Escape and gives the focus back to the button that opened it.
 */
export function Sheet({ title, lead, closeLabel, onClose, children }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Before it leaves the page: only closing gives the focus back.
    return () => {
      element?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={(event) => {
        // The event comes late, so it can be about an earlier turn of the effect above.
        if (!event.currentTarget.open) {
          onClose();
        }
      }}
      onClick={(event) => {
        // The dialog itself is only hit beside its content, on what darkens the page.
        if (event.target === event.currentTarget) {
          event.currentTarget.close();
        }
      }}
      className="border-border bg-surface text-text mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-xl border backdrop:bg-black/70 md:m-auto md:max-w-lg md:rounded-xl"
    >
      <div className="p-4 md:p-6">
        <h2 id={titleId} className="page-title">
          {title}
        </h2>
        {lead === undefined ? null : <div className="text-muted mt-1 text-sm">{lead}</div>}
        <div className="mt-4">{children}</div>
        <button
          type="button"
          onClick={() => {
            dialog.current?.close();
          }}
          className="btn btn-secondary mt-6 w-full"
        >
          {closeLabel}
        </button>
      </div>
    </dialog>
  );
}
