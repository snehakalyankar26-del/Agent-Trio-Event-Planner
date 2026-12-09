import { Play, Sparkles } from 'lucide-react';
import { EXAMPLE_SCENARIOS, type ExampleScenario } from '../lib/examples';

interface DemoScenariosBarProps {
  disabled: boolean;
  onSelectScenario: (scenario: ExampleScenario) => void;
}

/**
 * Renders the three one-click demo scenario buttons for quick evaluation.
 */
export function DemoScenariosBar({ disabled, onSelectScenario }: DemoScenariosBarProps) {
  return (
    <div className="mb-6" role="group" aria-label="Quick example scenarios">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        One-Click Demo Scenarios
      </p>
      <div className="grid grid-cols-1 gap-2">
        {EXAMPLE_SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            disabled={disabled}
            onClick={() => {
              onSelectScenario(scenario);
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-100/80 disabled:cursor-not-allowed disabled:opacity-60 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/80"
          >
            <div>
              <div className="text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                {scenario.label}
              </div>
              <div className="text-xs text-indigo-800 dark:text-indigo-300">{scenario.badge}</div>
            </div>
            <Play
              className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-300"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
