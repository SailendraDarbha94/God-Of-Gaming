/** Placeholder rows while a screen loads; the label is what a screen reader hears. */
export function Skeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} aria-hidden="true" className="bg-surface h-20 animate-pulse rounded-lg" />
      ))}
    </div>
  );
}
