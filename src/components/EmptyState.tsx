import { Brain, Cog, ShieldAlert } from 'lucide-react';

export function EmptyState() {
  const agents = [
    {
      name: '1. Mastermind',
      icon: Brain,
      role: 'Breaks your event into 5–8 ordered steps with budget caps and time windows.',
      color: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/60',
    },
    {
      name: '2. Workhorse',
      icon: Cog,
      role: 'Executes independent steps in parallel to draft the schedule, budget split, and checklist.',
      color: 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-950/60',
    },
    {
      name: "3. Devil's Advocate",
      icon: ShieldAlert,
      role: 'Hunts for budget mismatches, timing clashes, and missing safety essentials—sending flaws back to fix.',
      color: 'text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/60',
    },
  ];

  return (
    <section
      aria-labelledby="empty-state-heading"
      className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center sm:p-8 dark:border-slate-700 dark:bg-slate-900"
    >
      <h2 id="empty-state-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
        Ready to Stress-Test Your Event Plan
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
        Fill in your event details or pick one of the three quick demo scenarios on the left to
        watch all three AI agents collaborate.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-4 text-left md:grid-cols-3">
        {agents.map((agent) => {
          const Icon = agent.icon;
          return (
            <div
              key={agent.name}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${agent.color}`}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                {agent.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {agent.role}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
