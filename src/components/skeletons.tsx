const Bar = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-lg bg-line/70 ${className}`} />;

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Завантаження" className="space-y-5">
      <Bar className="h-8 w-56" />
      <Bar className="h-4 w-40" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="label-card space-y-3 border-line p-4">
          <Bar className="h-4 w-32" />
          <Bar className="h-10 w-3/4" />
          <Bar className="h-4 w-1/2" />
        </div>
        <div className="label-card grid grid-cols-7 gap-1.5 border-line p-4">
          {Array.from({ length: 7 }, (_, i) => (
            <Bar key={i} className="h-32" />
          ))}
        </div>
      </div>
      <div className="label-card space-y-3 border-line p-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Bar key={i} className="h-10" />
        ))}
      </div>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden h-dvh bg-blue lg:block" />
      <div>
        <div className="h-[60px] bg-blue lg:bg-ground" />
        <main className="mx-auto max-w-[1240px] px-4 pt-4 lg:px-8">
          <PageSkeleton />
        </main>
      </div>
    </div>
  );
}
