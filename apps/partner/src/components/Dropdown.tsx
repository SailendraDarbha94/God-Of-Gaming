'use client';

import { useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react';

interface Props {
  /** What the button shows. */
  label: ReactNode;
  /** The button's accessible name, when the label alone does not say what opens. */
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
  children: (close: () => void) => ReactNode;
}

/**
 * A button that opens a panel of links and buttons: a disclosure, not an ARIA menu, so Tab moves
 * through it like the rest of the page. Escape closes it and returns to the button; clicking or tabbing
 * away closes it too.
 */
export function Dropdown({ label, ariaLabel, align = 'left', className = '', children }: Props) {
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const close = () => {
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target) === false) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    // No related target means focus left for nothing in particular, as when Safari clicks a button.
    if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)) {
      close();
    }
  };

  return (
    <div ref={root} className={`relative ${className}`} onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={() => {
          setIsOpen((open) => !open);
        }}
        className="btn btn-secondary max-w-full"
      >
        {label}
        <span aria-hidden="true" className={`text-muted text-xs ${isOpen ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>
      {isOpen ? (
        <div
          id={panelId}
          className={`border-border bg-surface-2 absolute top-full z-10 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-lg border p-2 shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}
