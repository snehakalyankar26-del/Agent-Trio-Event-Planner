import { useState } from 'react';
import { Check, Copy, Download, FileJson, Printer } from 'lucide-react';
import { exportPlanAsPdf, formatPlanAsText } from '../lib/exportPlan';
import type { VerifiedPlan } from '../types/event';

interface ExportToolbarProps {
  plan: VerifiedPlan;
}

export function ExportToolbar({ plan }: ExportToolbarProps) {
  const [copiedMode, setCopiedMode] = useState<'text' | 'json' | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleCopy = async (mode: 'text' | 'json') => {
    const content = mode === 'text' ? formatPlanAsText(plan) : JSON.stringify(plan, null, 2);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMode(mode);
      window.setTimeout(() => {
        setCopiedMode(null);
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handlePdfDownload = async () => {
    setDownloadingPdf(true);
    try {
      await exportPlanAsPdf(plan);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className="no-print flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Export verified plan"
    >
      <button
        type="button"
        disabled={downloadingPdf}
        onClick={() => void handlePdfDownload()}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
      </button>

      <button
        type="button"
        onClick={() => {
          window.print();
        }}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        <Printer className="h-4 w-4" aria-hidden="true" />
        Print
      </button>

      <button
        type="button"
        onClick={() => void handleCopy('text')}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        {copiedMode === 'text' ? (
          <>
            <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
            Copied Text
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy Text
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => void handleCopy('json')}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        {copiedMode === 'json' ? (
          <>
            <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
            Copied JSON
          </>
        ) : (
          <>
            <FileJson className="h-4 w-4" aria-hidden="true" />
            Copy JSON
          </>
        )}
      </button>

      <span className="sr-only" aria-live="polite">
        {copiedMode ? `Plan copied as ${copiedMode}` : ''}
      </span>
    </div>
  );
}
