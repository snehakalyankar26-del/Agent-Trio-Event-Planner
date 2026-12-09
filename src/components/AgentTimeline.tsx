import { memo } from 'react';
import { AlertTriangle, Brain, CheckCircle2, Cog, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AgentActivityEvent, AgentName } from '../types/event';

interface AgentTimelineProps {
  events: AgentActivityEvent[];
  isLoading: boolean;
  roundsCompleted?: number;
}

function getAgentBadge(agent: AgentName) {
  switch (agent) {
    case 'Mastermind':
      return {
        icon: Brain,
        pillClass:
          'bg-indigo-100 text-indigo-900 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-800',
      };
    case 'Workhorse':
      return {
        icon: Cog,
        pillClass:
          'bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-800',
      };
    case "Devil's Advocate":
      return {
        icon: ShieldAlert,
        pillClass:
          'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800',
      };
  }
}

function getStatusBadge(status: AgentActivityEvent['status']) {
  switch (status) {
    case 'started':
      return {
        label: 'WORKING',
        icon: RefreshCw,
        className: 'text-indigo-700 dark:text-indigo-300',
      };
    case 'completed':
      return {
        label: 'DONE',
        icon: CheckCircle2,
        className: 'text-emerald-800 dark:text-emerald-300',
      };
    case 'revision_requested':
      return {
        label: 'SENT BACK',
        icon: AlertTriangle,
        className: 'text-rose-800 dark:text-rose-300',
      };
    case 'fallback':
      return {
        label: 'FALLBACK',
        icon: AlertTriangle,
        className: 'text-amber-800 dark:text-amber-300',
      };
  }
}

export const AgentTimeline = memo(function AgentTimeline({
  events,
  isLoading,
  roundsCompleted,
}: AgentTimelineProps) {
  const latestMessage = events[events.length - 1]?.message ?? '';

  return (
    <section
      aria-labelledby="agent-activity-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="agent-activity-heading"
          className="text-base font-bold text-slate-900 dark:text-slate-100"
        >
          Live Agent Activity
        </h2>
        <div className="flex items-center gap-2">
          {roundsCompleted !== undefined && roundsCompleted > 0 && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
              {roundsCompleted} Audit Round{roundsCompleted > 1 ? 's' : ''}
            </span>
          )}
          {isLoading && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              In Progress
            </span>
          )}
        </div>
      </div>

      {/* Screen reader live announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {isLoading ? `Working: ${latestMessage}` : latestMessage}
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Submit the event form to watch Mastermind, Workhorse, and Devil&apos;s Advocate
          collaborate in real time.
        </p>
      ) : (
        <ol className="space-y-3" aria-label="Agent collaboration steps">
          {events.map((evt) => {
            const agentMeta = getAgentBadge(evt.agent);
            const statusMeta = getStatusBadge(evt.status);
            const AgentIcon = agentMeta.icon;
            const StatusIcon = statusMeta.icon;

            return (
              <li
                key={evt.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${agentMeta.pillClass}`}
                    >
                      <AgentIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {evt.agent}
                    </span>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Round {evt.round}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${statusMeta.className}`}
                  >
                    <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {statusMeta.label}
                  </span>
                </div>

                <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">{evt.message}</p>

                {evt.details && (
                  <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {evt.details}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
});
