import { AgentTimeline } from './components/AgentTimeline';
import { EmptyState } from './components/EmptyState';
import { ErrorBanner } from './components/ErrorBanner';
import { EventForm } from './components/EventForm';
import { Header } from './components/Header';
import { PlanSkeleton } from './components/PlanSkeleton';
import { PlanTabs } from './components/PlanTabs';
import { useEventPlanner } from './hooks/useEventPlanner';
import { useTheme } from './hooks/useTheme';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    status,
    plan,
    liveEvents,
    errorMessage,
    cachedHit,
    generatePlan,
    retry,
    toggleChecklistItem,
  } = useEventPlanner();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header theme={theme} onToggleTheme={toggleTheme} modeBadge={plan ? plan.mode : null} />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Input Form & Live Agent Activity */}
          <div className="space-y-6 lg:col-span-4">
            <EventForm
              onSubmit={(input) => void generatePlan(input)}
              isLoading={status === 'loading'}
            />

            <AgentTimeline
              events={liveEvents}
              isLoading={status === 'loading'}
              roundsCompleted={plan?.roundsCompleted}
            />
          </div>

          {/* Right column: Verified Plan Output */}
          <div className="lg:col-span-8">
            {status === 'idle' && <EmptyState />}
            {status === 'loading' && <PlanSkeleton />}
            {status === 'error' && errorMessage && (
              <ErrorBanner message={errorMessage} onRetry={retry} />
            )}
            {status === 'success' && plan && (
              <PlanTabs
                plan={plan}
                onToggleChecklistItem={toggleChecklistItem}
                cachedHit={cachedHit}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
