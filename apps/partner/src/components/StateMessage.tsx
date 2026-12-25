import type { ReactNode } from 'react';

interface Props {
  title: string;
  message?: string;
  /** Buttons or links that lead on. */
  children?: ReactNode;
}

function StateMessage({ title, message, children, role }: Props & { role?: 'alert' }) {
  return (
    <div role={role} className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
      {message === undefined ? null : <p className="text-muted mt-3">{message}</p>}
      {children === undefined ? null : (
        <div className="mt-8 flex flex-col items-center gap-3">{children}</div>
      )}
    </div>
  );
}

/** Nothing to show, and what to do about it. */
export function EmptyState(props: Props) {
  return <StateMessage {...props} />;
}

/** A screen that could not load. */
export function ErrorState(props: Props) {
  return <StateMessage {...props} role="alert" />;
}
