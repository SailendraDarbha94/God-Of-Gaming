import { useEffect, useRef, type RefObject } from 'react';

/**
 * For a button that goes away with what it did: when `value` changes and nothing has the focus any more,
 * the element that says the result gets it, instead of the keyboard starting over at the top of the page.
 */
export function useFocusAfterChange<T extends HTMLElement>(
  value: string | number | boolean | null,
): RefObject<T | null> {
  const result = useRef<T>(null);
  const last = useRef(value);
  useEffect(() => {
    if (last.current !== value && document.activeElement === document.body) {
      result.current?.focus({ preventScroll: true });
    }
    last.current = value;
  }, [value]);
  return result;
}
