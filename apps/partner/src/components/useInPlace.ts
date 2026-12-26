import { useEffect, useRef, useState, type RefObject } from 'react';

export interface InPlace {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** The button that opens it, which gets the focus back when it closes. */
  openerRef: RefObject<HTMLButtonElement | null>;
  /** What stands in the button's place, whose first control gets the focus when it opens. */
  contentRef: RefObject<HTMLDivElement | null>;
}

/** Something that opens where its button was, so the focus has to move along both ways. */
export function useInPlace(): InPlace {
  const [isOpen, setIsOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (isOpen) {
      contentRef.current?.querySelector<HTMLElement>('input, select, button')?.focus();
    } else if (wasOpen.current) {
      openerRef.current?.focus();
    }
    wasOpen.current = isOpen;
  }, [isOpen]);

  return {
    isOpen,
    open: () => {
      setIsOpen(true);
    },
    close: () => {
      setIsOpen(false);
    },
    openerRef,
    contentRef,
  };
}
