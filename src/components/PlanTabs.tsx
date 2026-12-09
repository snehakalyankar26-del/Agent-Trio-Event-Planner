import { memo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarClock, CheckCircle2, CheckSquare, IndianRupee, ShieldCheck } from 'lucide-react';
import { formatDisplayDate, formatINR } from '../lib/format';
import type { VerifiedPlan } from '../types/event';
import { ExportToolbar } from './ExportToolbar';
import { AgentLogPanel } from './tabs/AgentLogPanel';
import { BudgetPanel } from './tabs/BudgetPanel';
import { ChecklistPanel } from './tabs/ChecklistPanel';
import { SchedulePanel } from './tabs/SchedulePanel';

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

/**
 * Renders the Verified Plan summary header, verification badges, and WAI-ARIA tab panels.
 */
export const PlanTabs = memo(function PlanTabs({
  plan,
  onToggleChecklistItem,
  cachedHit,
}: PlanTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keyMap: Record<string, number> = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const nextIndex = keyMap[event.key];
    if (nextIndex === undefined) return;

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.key);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const completedCount = plan.checklist.filter((c) => c.completed).length;
  const budgetTotal = plan.budgetSplit.reduce((acc, b) => acc + b.amount, 0);

  const verificationBadges = [
    plan.verificationChecks.budgetMatchesTotal
      ? `Budget Reconciled (${formatINR(budgetTotal)})`
      : 'Budget Variance Flagged',
    plan.verificationChecks.noScheduleClashes
      ? 'Zero Schedule Clashes'
      : 'Schedule Overlap Detected',
    plan.verificationChecks.essentialsCovered
      ? 'Safety & Essentials Covered'
      : 'Essentials Advisory',
  ];

  return (
    <section
      aria-labelledby="verified-plan-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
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

      <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {verificationBadges.map((label) => (
          <div
            key={label}
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>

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

      <SchedulePanel schedule={plan.schedule} isActive={activeTab === 'schedule'} />
      <BudgetPanel
        items={plan.budgetSplit}
        totalBudget={plan.input.budget}
        guests={plan.input.guests}
        isActive={activeTab === 'budget'}
      />
      <ChecklistPanel
        checklist={plan.checklist}
        onToggleItem={onToggleChecklistItem}
        isActive={activeTab === 'checklist'}
      />
      <AgentLogPanel
        risksAndFixes={plan.risksAndFixes}
        mastermind={plan.mastermind}
        isActive={activeTab === 'agent-log'}
      />
    </section>
  );
});
