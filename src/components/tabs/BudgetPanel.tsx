import { lazy, Suspense } from 'react';
import { formatINR } from '../../lib/format';
import type { BudgetItem } from '../../types/event';

const BudgetChart = lazy(() => import('../BudgetChart'));

interface BudgetPanelProps {
  items: BudgetItem[];
  totalBudget: number;
  guests: number;
  isActive: boolean;
}

/**
 * Displays the lazy-loaded BudgetChart and reconciled INR breakdown table.
 */
export function BudgetPanel({ items, totalBudget, guests, isActive }: BudgetPanelProps) {
  const budgetTotal = items.reduce((acc, b) => acc + b.amount, 0);

  return (
    <div
      id="panel-budget"
      role="tabpanel"
      aria-labelledby="tab-budget"
      hidden={!isActive}
      className="space-y-6"
    >
      {isActive && (
        <Suspense
          fallback={
            <div className="h-56 animate-pulse rounded-xl bg-slate-100 p-6 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Loading interactive budget chart...
            </div>
          }
        >
          <BudgetChart items={items} totalBudget={totalBudget} />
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
            {items.map((item) => (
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
                ~{formatINR(Math.round(budgetTotal / guests))} per guest
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
