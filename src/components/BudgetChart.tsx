import { memo } from 'react';
import { formatINR } from '../lib/format';
import type { BudgetItem } from '../types/event';

interface BudgetChartProps {
  items: BudgetItem[];
  totalBudget: number;
}

const PALETTE = [
  '#4338ca', // indigo-700
  '#0369a1', // sky-700
  '#047857', // emerald-700
  '#b45309', // amber-700
  '#be123c', // rose-700
  '#6d28d9', // violet-700
  '#0f766e', // teal-700
  '#334155', // slate-700
];

const BudgetChart = memo(function BudgetChart({ items, totalBudget }: BudgetChartProps) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const slices = items.map((item, idx) => {
    const fraction = totalBudget > 0 ? Math.max(0, item.amount) / totalBudget : 0;
    const dashLength = fraction * circumference;
    const slice = {
      ...item,
      color: PALETTE[idx % PALETTE.length] ?? '#4338ca',
      dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += dashLength;
    return slice;
  });

  const ariaSummary = slices
    .map((s) => `${s.category}: ${formatINR(s.amount)} (${s.percentage}%)`)
    .join(', ');

  return (
    <div className="grid grid-cols-1 items-center gap-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
      {/* Donut Chart */}
      <div className="flex flex-col items-center justify-center">
        <svg
          viewBox="0 0 180 180"
          className="h-48 w-48"
          role="img"
          aria-label={`Budget allocation donut chart totaling ${formatINR(totalBudget)}. ${ariaSummary}`}
        >
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth="24"
            className="text-slate-200 dark:text-slate-800"
          />
          {slices.map((slice) => (
            <circle
              key={slice.stepId + slice.category}
              cx="90"
              cy="90"
              r={radius}
              fill="transparent"
              stroke={slice.color}
              strokeWidth="24"
              strokeDasharray={slice.dashArray}
              strokeDashoffset={slice.dashOffset}
              transform="rotate(-90 90 90)"
            >
              <title>
                {slice.category}: {formatINR(slice.amount)} ({slice.percentage}%)
              </title>
            </circle>
          ))}
          <text
            x="90"
            y="85"
            textAnchor="middle"
            className="fill-slate-600 text-[10px] font-semibold uppercase dark:fill-slate-300"
          >
            Total Budget
          </text>
          <text
            x="90"
            y="104"
            textAnchor="middle"
            className="fill-slate-900 text-[13px] font-bold dark:fill-slate-100"
          >
            {formatINR(totalBudget)}
          </text>
        </svg>
      </div>

      {/* Accessible Horizontal Bar Breakdown */}
      <div className="space-y-3" aria-label="Budget share breakdown bars">
        {slices.map((slice) => (
          <div key={slice.stepId + slice.category}>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                {slice.category}
              </span>
              <span>
                {formatINR(slice.amount)} ({slice.percentage}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${slice.category} budget share`}
              aria-valuenow={Math.round(slice.percentage)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.max(2, slice.percentage))}%`,
                  backgroundColor: slice.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

export default BudgetChart;
