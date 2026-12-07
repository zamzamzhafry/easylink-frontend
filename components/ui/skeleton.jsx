export function Skeleton({ className = '', ...props }) {
  return <div aria-hidden="true" className={`ui-skeleton ${className}`.trim()} {...props} />;
}

export function PageSkeleton({ titleWidth = 'w-48', rows = 4 }) {
  return (
    <section
      aria-label="Memuat halaman"
      aria-busy="true"
      className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6"
    >
      <div className="space-y-3">
        <Skeleton className={`h-3 ${titleWidth}`} />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-xl" />
      <div className="space-y-2">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="h-12 rounded-lg" />
        ))}
      </div>
    </section>
  );
}

export function FilteredTableSkeleton({ columns = 5, rows = 6, label = 'Memuat tabel' }) {
  return (
    <section aria-label={label} aria-busy="true" className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: Math.min(columns, 4) }, (_, index) => (
          <Skeleton key={index} className="h-10 w-32 max-w-full rounded-lg" />
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex gap-3 bg-muted/60 p-3">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-3 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex gap-3 border-t border-border p-3">
            {Array.from({ length: columns }, (_, cell) => (
              <Skeleton key={cell} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
