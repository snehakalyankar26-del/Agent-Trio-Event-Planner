import { useState } from 'react';
import type { ChecklistItem, Priority } from '../../types/event';

interface ChecklistPanelProps {
  checklist: ChecklistItem[];
  onToggleItem: (itemId: string) => void;
  isActive: boolean;
}

const PRIORITY_BADGE_CLASSES: Record<Priority, string> = {
  high: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  medium: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  low: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
};

/**
 * Displays the interactive, filterable task checklist inside the Checklist tabpanel.
 */
export function ChecklistPanel({ checklist, onToggleItem, isActive }: ChecklistPanelProps) {
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const completedCount = checklist.filter((c) => c.completed).length;
  const filtered =
    priorityFilter === 'all' ? checklist : checklist.filter((c) => c.priority === priorityFilter);

  return (
    <div
      id="panel-checklist"
      role="tabpanel"
      aria-labelledby="tab-checklist"
      hidden={!isActive}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="text-sm font-semibold text-slate-800 dark:text-slate-200"
          aria-live="polite"
        >
          Progress: {completedCount} of {checklist.length} tasks completed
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
              setPriorityFilter(e.target.value as 'all' | Priority);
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
        {filtered.map((item) => (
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
                  onToggleItem(item.id);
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
                    className={`rounded-full px-2 py-0.5 font-bold uppercase ${PRIORITY_BADGE_CLASSES[item.priority]}`}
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
  );
}
