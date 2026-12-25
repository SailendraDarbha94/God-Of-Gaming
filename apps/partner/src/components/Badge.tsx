import type { ReactNode } from 'react';

const TONES = {
  neutral: 'border-field-border text-muted',
  /** Something is on, public or waiting; the words always say what. */
  accent: 'border-accent text-accent',
} as const;

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
