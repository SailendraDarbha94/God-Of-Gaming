import { useEffect, useState } from 'react';

function secondsUntil(deadlineMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
}

/**
 * Whole seconds left until `deadlineMs`, zero once it has passed. Counted from the deadline and not by
 * ticks, because browsers slow the timers of a tab in the background, where a code is often read.
 */
export function useSecondsUntil(deadlineMs: number): number {
  const [seconds, setSeconds] = useState(() => secondsUntil(deadlineMs));
  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds(secondsUntil(deadlineMs));
    }, 500);
    return () => {
      clearInterval(timer);
    };
  }, [deadlineMs]);
  return seconds;
}
