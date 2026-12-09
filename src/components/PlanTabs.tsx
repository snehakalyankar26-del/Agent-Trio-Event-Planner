import { lazy, memo, Suspense, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  IndianRupee,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { formatDisplayDate, formatINR } from '../lib/format';
import type { Severity, VerifiedPlan } from '../types/event';
import { ExportToolbar } from './ExportToolbar';

const BudgetChart = lazy(() => import('./BudgetChart'));

interface PlanTabsProps {
  plan: VerifiedPlan;
  onToggleChecklistItem: (itemId: string) => void;
  cachedHit?: boolean;
}

type TabKey = 'schedule' | 'budget' | 'checklist' | 'agent-log';

const TABS: Array<{ key: TabKey; label: string; icon: typeof CalendarClock }> = [
  { key: 'schedule', label: 'Schedule', icon: CalendarClock },
  { key: 'budget', label: 'Budget', icon: IndianRupee },
  { key: 'checklist', label: 'Checklist', icon: CheckSquare },
  { key: 'agent-log', label: 'Agent Log', icon: ShieldCheck },
];

function SeverityBadge({ severity }: { severity: Severity }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-900 dark:bg-rose-950 dark:text-rose-200">
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        CRITICAL
      </span>
    );
  }
  if (severity === 'major') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        MAJOR
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
      MINOR
    </span>
  );
}

export const PlanTabs = memo(function PlanTabs({
  plan,
  onToggleChecklistItem,
  cachedHit,
}: PlanTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.key);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const completedCount = plan.checklist.filter((c) => c.completed).length;
  const budgetTotal = plan.budgetSplit.reduce((acc, b) => acc + b.amount, 0);
  const filteredChecklist =
    priorityFilter === 'all'
      ? plan.checklist
      : plan.checklist.filter((c) => c.priority === priorityFilter);

  return (
    <section
      aria-labelledby="verified-plan-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Top Plan Header */}
      <div className="mb-5 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Verified Plan
            </span>
            {cachedHit && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Session Cached
              </span>
            )}
          </div>
          <h2
            id="verified-plan-heading"
            className="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100"
          >
            {plan.input.eventType} · {formatDisplayDate(plan.input.date)}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {plan.input.guests} guests · {formatINR(plan.input.budget)} total budget
            {plan.input.venueType ? ` · ${plan.input.venueType}` : ''}
          </p>
        </div>

        <ExportToolbar plan={plan} />
      </div>

      {/* Verification Badges */}
      <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {plan.verificationChecks.budgetMatchesTotal
              ? `Budget Reconciled (${formatINR(budgetTotal)})`
              : 'Budget Variance Flagged'}
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {plan.verificationChecks.noScheduleClashes
              ? 'Zero Schedule Clashes'
              : 'Schedule Overlap Detected'}
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {plan.verificationChecks.essentialsCovered
              ? 'Safety & Essentials Covered'
              : 'Essentials Advisory'}
          </span>
        </div>
      </div>

      {/* Accessible WAI-ARIA Tabs */}
      <div
        role="tablist"
        aria-label="Verified plan sections"
        className="no-print mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"
      >
        {TABS.map((tab, index) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`tab-${tab.key}`}
              role="tab"
              type="button"
              aria-selected={isSelected}
              aria-controls={`panel-${tab.key}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => {
                setActiveTab(tab.key);
              }}
              onKeyDown={(e) => {
                handleTabKeyDown(e, index);
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                isSelected
                  ? 'bg-indigo-700 text-white shadow-sm dark:bg-indigo-600'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.key === 'checklist' && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    isSelected
                      ? 'bg-indigo-800 text-white dark:bg-indigo-700'
                      : 'bg-white text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {completedCount}/{plan.checklist.length}
                </span>
              )}
              {tab.key === 'agent-log' && plan.risksAndFixes.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    isSelected
                      ? 'bg-indigo-800 text-white dark:bg-indigo-700'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                  }`}
                >
                  {plan.risksAndFixes.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Panel 1: Schedule */}
      <div
        id="panel-schedule"
        role="tabpanel"
        aria-labelledby="tab-schedule"
        hidden={activeTab !== 'schedule'}
        className="print-break-inside-avoid"
      >
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-100 text-xs font-bold uppercase tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Time Slot
                </th>
                <th scope="col" className="px-4 py-3">
                  Activity
                </th>
                <th scope="col" className="px-4 py-3">
                  Owner
                </th>
                <th scope="col" className="px-4 py-3">
                  Location
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {plan.schedule.map((slot) => (
                <tr key={slot.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-indigo-800 dark:text-indigo-300">
                    {slot.startTime} – {slot.endTime}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {slot.activity}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{slot.owner}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {slot.location ?? 'Main Venue'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Panel 2: Budget */}
      <div
        id="panel-budget"
        role="tabpanel"
        aria-labelledby="tab-budget"
        hidden={activeTab !== 'budget'}
        className="space-y-6"
      >
        {activeTab === 'budget' && (
          <Suspense
            fallback={
              <div className="h-56 animate-pulse rounded-xl bg-slate-100 p-6 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Loading interactive budget chart...
              </div>
            }
          >
            <BudgetChart items={plan.budgetSplit} totalBudget={plan.input.budget} />
          </Suspense>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-100 text-xs font-bold uppercase tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Category
                </th>
                <th scope="col" className="px-4 py-3">
                  Amount (INR)
                </th>
                <th scope="col" className="px-4 py-3">
                  Share
                </th>
                <th scope="col" className="px-4 py-3">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {plan.budgetSplit.map((item) => (
                <tr
                  key={item.stepId + item.category}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                    {item.category}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-emerald-800 dark:text-emerald-300">
                    {formatINR(item.amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">
                    {item.percentage}%
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.notes}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 font-bold text-slate-900 dark:bg-slate-800 dark:text-slate-100">
              <tr>
                <td className="px-4 py-3">Total Allocated</td>
                <td className="px-4 py-3">{formatINR(budgetTotal)}</td>
                <td className="px-4 py-3">100%</td>
                <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                  ~{formatINR(Math.round(budgetTotal / plan.input.guests))} per guest
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Panel 3: Checklist */}
      <div
        id="panel-checklist"
        role="tabpanel"
        aria-labelledby="tab-checklist"
        hidden={activeTab !== 'checklist'}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Progress: {completedCount} of {plan.checklist.length} tasks completed
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="priorityFilter"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Filter:
            </label>
            <select
              id="priorityFilter"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as 'all' | 'high' | 'medium' | 'low');
              }}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>
        </div>

        <ul className="space-y-2.5" aria-label="Action checklist">
          {filteredChecklist.map((item) => (
            <li key={item.id}>
              <label
                htmlFor={`chk-${item.id}`}
                className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                  item.completed
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                }`}
              >
                <input
                  id={`chk-${item.id}`}
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => {
                    onToggleChecklistItem(item.id);
                  }}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-400 text-indigo-700 focus:ring-indigo-600"
                />
                <div className="flex-1">
                  <span
                    className={`block text-sm font-medium ${
                      item.completed
                        ? 'text-slate-500 line-through dark:text-slate-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.task}
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                        item.priority === 'high'
                          ? 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200'
                          : item.priority === 'medium'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                            : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {item.priority}
                    </span>
                    <span className="font-semibold text-indigo-800 dark:text-indigo-300">
                      {item.deadlineDaysBefore === 0
                        ? 'Event Day'
                        : `${item.deadlineDaysBefore} day(s) before`}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">Owner: {item.owner}</span>
                  </div>
                </div>
              </label>
            </li>
          ))}
        </ul>
      </div>

      {/* Panel 4: Agent Log (Risks and Fixes + Mastermind Blueprint) */}
      <div
        id="panel-agent-log"
        role="tabpanel"
        aria-labelledby="tab-agent-log"
        hidden={activeTab !== 'agent-log'}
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

          {plan.risksAndFixes.length === 0 ? (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              Devil&apos;s Advocate found zero critical or major flaws on the first pass.
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {plan.risksAndFixes.map((entry) => (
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
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {plan.mastermind.summary}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {plan.mastermind.steps.map((step) => (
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
    </section>
  );
});
