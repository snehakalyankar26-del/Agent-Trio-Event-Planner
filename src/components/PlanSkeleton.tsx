export function PlanSkeleton() {
  return (
    <div
      role="status"
      aria-label="Generating verified event plan"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="h-6 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-4 w-72 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-10 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-10 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-10 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="space-y-2.5 pt-2">
        <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
      </div>
    </div>
  );
}
