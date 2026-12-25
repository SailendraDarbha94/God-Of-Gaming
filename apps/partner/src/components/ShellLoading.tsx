import { copy } from './copy';

/** What the server renders in place of the client-only shell, and what shows while it loads. */
export function ShellLoading() {
  return (
    <div
      role="status"
      className="text-muted flex min-h-[60dvh] flex-1 items-center justify-center text-sm"
    >
      {copy.loading}
    </div>
  );
}
