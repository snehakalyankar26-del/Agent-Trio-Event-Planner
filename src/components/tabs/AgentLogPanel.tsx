import { CheckCircle2 } from 'lucide-react';
import { formatINR } from '../../lib/format';
import type { MastermindPlan, RiskAndFixEntry } from '../../types/event';
import { SeverityBadge } from './SeverityBadge';

interface AgentLogPanelProps {
  risksAndFixes: RiskAndFixEntry[];
  mastermind: MastermindPlan;
  isActive: boolean;
}

/**
 * Displays Devil's Advocate Risks & Fixes alongside Mastermind's step blueprint.
 */
export function AgentLogPanel({ risksAndFixes, mastermind, isActive }: AgentLogPanelProps) {
  return (
    <div
      id="panel-agent-log"
      role="tabpanel"
      aria-labelledby="tab-agent-log"
      hidden={!isActive}
      className="space-y-6"
    >
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Risks &amp; Fixes (Devil&apos;s Advocate Audit Log)
        </h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Issues caught by Devil&apos;s Advocate and automatically routed back to Workhorse for
          targeted resolution.
        </p>

        {risksAndFixes.length === 0 ? (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            Devil&apos;s Advocate found zero critical or major flaws on the first pass.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {risksAndFixes.map((entry) => (
              <article
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={entry.severity} />
                    <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      Round {entry.round} · {entry.stepId}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {entry.resolved ? 'Fixed by Workhorse' : 'Reconciled'}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {entry.issueTitle}
                </h4>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {entry.issueDescription}
                </p>
                <p className="mt-2 rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  <strong className="text-indigo-800 dark:text-indigo-300">Fix Applied: </strong>
                  {entry.fixApplied}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Mastermind Step Breakdown
        </h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{mastermind.summary}</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {mastermind.steps.map((step) => (
            <div
              key={step.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Step {step.order} · {step.canRunInParallel ? 'Parallel' : 'Sequential'}
                </span>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cap: {formatINR(step.maxBudgetAmount)} ({step.maxBudgetSharePct}%)
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                {step.title}
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Window: {step.timeWindow}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
