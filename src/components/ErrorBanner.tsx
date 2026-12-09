import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onRetry: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-300 bg-rose-50 p-5 sm:flex-row sm:items-center dark:border-rose-900 dark:bg-rose-950/40"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300"
          aria-hidden="true"
        />
        <div>
          <h3 className="text-sm font-bold text-rose-900 dark:text-rose-100">
            Could Not Complete Plan
          </h3>
          <p className="mt-1 text-sm text-rose-800 dark:text-rose-200">{message}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-500"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}
