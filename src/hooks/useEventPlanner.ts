import { useCallback, useRef, useState } from 'react';
import { runAgentTrio } from '../agents/orchestrator';
import { getCachedPlan, setCachedPlan } from '../lib/cache';
import type { AgentActivityEvent, EventInput, VerifiedPlan } from '../types/event';

export type PlannerStatus = 'idle' | 'loading' | 'success' | 'error';

interface ApiErrorPayload {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
}

interface ApiSuccessPayload {
  plan: VerifiedPlan;
}

const STAGE_MESSAGES: Array<{
  delayMs: number;
  round: number;
  agent: AgentActivityEvent['agent'];
  message: string;
}> = [
  {
    delayMs: 0,
    round: 1,
    agent: 'Mastermind',
    message: 'Mastermind is breaking your event into 5–8 constrained steps...',
  },
  {
    delayMs: 700,
    round: 1,
    agent: 'Workhorse',
    message: 'Workhorse is executing independent steps in parallel (Promise.all)...',
  },
  {
    delayMs: 1400,
    round: 1,
    agent: "Devil's Advocate",
    message: "Devil's Advocate is auditing budget math, timings, and safety essentials...",
  },
];

/**
 * Coordinates event planning requests, session caching, live progress timeline, and checklist updates.
 */
export function useEventPlanner() {
  const [status, setStatus] = useState<PlannerStatus>('idle');
  const [plan, setPlan] = useState<VerifiedPlan | null>(null);
  const [liveEvents, setLiveEvents] = useState<AgentActivityEvent[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastInput, setLastInput] = useState<EventInput | null>(null);
  const [cachedHit, setCachedHit] = useState(false);

  const timersRef = useRef<number[]>([]);

  const clearProgressTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const startLiveStageTicker = useCallback(() => {
    clearProgressTimers();
    setLiveEvents([]);

    for (const stage of STAGE_MESSAGES) {
      const id = window.setTimeout(() => {
        setLiveEvents((prev) => [
          ...prev,
          {
            id: `live-${stage.agent}-${stage.round}-${stage.delayMs}`,
            timestamp: new Date().toISOString(),
            round: stage.round,
            agent: stage.agent,
            status: 'started',
            message: stage.message,
          },
        ]);
      }, stage.delayMs);
      timersRef.current.push(id);
    }
  }, [clearProgressTimers]);

  const generatePlan = useCallback(
    async (input: EventInput, bypassCache: boolean = false) => {
      setLastInput(input);
      setErrorMessage(null);
      setCachedHit(false);

      if (!bypassCache) {
        const cached = getCachedPlan(input);
        if (cached) {
          setPlan(cached);
          setLiveEvents(cached.activityLog);
          setCachedHit(true);
          setStatus('success');
          return;
        }
      }

      setStatus('loading');
      startLiveStageTicker();

      try {
        const response = await fetch('/api/plan-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });

        if (response.ok) {
          const data = (await response.json()) as ApiSuccessPayload;
          clearProgressTimers();
          setCachedPlan(input, data.plan);
          setPlan(data.plan);
          setLiveEvents(data.plan.activityLog);
          setStatus('success');
          return;
        }

        // If running under standalone `vite dev` without Netlify Functions (404),
        // transparently fall back to the deterministic local Agent Trio engine.
        if (response.status === 404) {
          const localPlan = await runAgentTrio(input, {
            provider: null,
            onProgress: (evt) => {
              setLiveEvents((prev) => [...prev, evt]);
            },
          });
          clearProgressTimers();
          setCachedPlan(input, localPlan);
          setPlan(localPlan);
          setLiveEvents(localPlan.activityLog);
          setStatus('success');
          return;
        }

        const errPayload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
        clearProgressTimers();
        setErrorMessage(errPayload.error ?? 'Failed to generate event plan. Please try again.');
        setStatus('error');
      } catch {
        // Network error (e.g., offline preview) -> deterministic fallback so the app never shows a blank screen
        try {
          const localPlan = await runAgentTrio(input, { provider: null });
          clearProgressTimers();
          setCachedPlan(input, localPlan);
          setPlan(localPlan);
          setLiveEvents(localPlan.activityLog);
          setStatus('success');
        } catch {
          clearProgressTimers();
          setErrorMessage('Network error while generating your plan. Please retry.');
          setStatus('error');
        }
      }
    },
    [clearProgressTimers, startLiveStageTicker],
  );

  const retry = useCallback(() => {
    if (lastInput) {
      void generatePlan(lastInput, true);
    }
  }, [generatePlan, lastInput]);

  const toggleChecklistItem = useCallback((itemId: string) => {
    setPlan((prev) => {
      if (!prev) return prev;
      const updated: VerifiedPlan = {
        ...prev,
        checklist: prev.checklist.map((item) =>
          item.id === itemId ? { ...item, completed: !item.completed } : item,
        ),
      };
      setCachedPlan(updated.input, updated);
      return updated;
    });
  }, []);

  return {
    status,
    plan,
    liveEvents,
    errorMessage,
    cachedHit,
    generatePlan,
    retry,
    toggleChecklistItem,
  };
}
