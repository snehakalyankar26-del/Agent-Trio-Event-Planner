import { describe, expect, it, vi } from 'vitest';
import {
  createProviderFromEnv,
  extractJsonPayload,
  type LLMCompletionRequest,
  type LLMProvider,
} from '../../agents/llmProvider';
import { runAgentTrio } from '../../agents/orchestrator';
import {
  detectScheduleOverlaps,
  findMissingEssentials,
  isBudgetSumValid,
} from '../../lib/planChecks';
import type { EventInput } from '../../types/event';

const BASE_INPUT: EventInput = {
  eventType: 'Workshop',
  date: '2026-12-25',
  budget: 30000,
  guests: 60,
  venueType: 'Indoor Auditorium',
  startTime: '10:00',
};

function makeValidSteps() {
  return [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue & Permits',
      category: 'Venue',
      description: 'Lock hall and permissions',
      maxBudgetSharePct: 25,
      maxBudgetAmount: 7500,
      timeWindow: '09:00 - 10:00',
      canRunInParallel: false,
      dependsOn: [],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Allergies',
      category: 'Catering',
      description: 'Lunch and coffee',
      maxBudgetSharePct: 35,
      maxBudgetAmount: 10500,
      timeWindow: '12:30 - 13:30',
      canRunInParallel: true,
      dependsOn: ['step-1'],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'AV & Tech',
      category: 'AV',
      description: 'Projector and mics',
      maxBudgetSharePct: 15,
      maxBudgetAmount: 4500,
      timeWindow: '10:00 - 11:00',
      canRunInParallel: true,
      dependsOn: ['step-1'],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Hands-on Curriculum',
      category: 'Curriculum',
      description: 'Lab materials',
      maxBudgetSharePct: 15,
      maxBudgetAmount: 4500,
      timeWindow: '11:00 - 12:30',
      canRunInParallel: true,
      dependsOn: ['step-1'],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'Safety & Contingency',
      category: 'Safety',
      description: 'First aid, power backup, rain plan',
      maxBudgetSharePct: 10,
      maxBudgetAmount: 3000,
      timeWindow: '13:30 - 14:30',
      canRunInParallel: true,
      dependsOn: ['step-1'],
    },
  ];
}

describe('Agent Trio Orchestrator & LLM Provider', () => {
  it('runs deterministic demo loop with Devils Advocate catching flaws and Workhorse fixing them', async () => {
    const plan = await runAgentTrio(
      {
        eventType: 'College Fest',
        date: '2026-12-30',
        budget: 200000,
        guests: 500,
      },
      { provider: null, referenceDate: '2026-12-09' },
    );

    expect(plan.mode).toBe('demo');
    expect(plan.mastermind.steps.length).toBeGreaterThanOrEqual(5);
    expect(plan.roundsCompleted).toBe(2);
    expect(plan.risksAndFixes.length).toBeGreaterThan(0);
    expect(plan.risksAndFixes.every((r) => r.resolved)).toBe(true);
    expect(plan.verificationChecks.budgetMatchesTotal).toBe(true);
    expect(plan.verificationChecks.noScheduleClashes).toBe(true);
    expect(plan.verificationChecks.essentialsCovered).toBe(true);
  });

  it('handles 1 guest, 10000 guests, and ultra-tight budget edge cases cleanly', async () => {
    const oneGuest = await runAgentTrio(
      { eventType: 'Birthday Party', date: '2026-12-20', budget: 15000, guests: 1 },
      { provider: null, referenceDate: '2026-12-09' },
    );
    expect(isBudgetSumValid(oneGuest.budgetSplit, 15000)).toBe(true);
    expect(detectScheduleOverlaps(oneGuest.schedule)).toHaveLength(0);

    const megaEvent = await runAgentTrio(
      { eventType: 'College Fest', date: '2026-12-28', budget: 500000, guests: 10000 },
      { provider: null, referenceDate: '2026-12-09' },
    );
    expect(isBudgetSumValid(megaEvent.budgetSplit, 500000)).toBe(true);
    expect(findMissingEssentials(megaEvent.checklist)).toHaveLength(0);
  });

  it('sends ONLY flagged steps back to Workhorse and terminates within max 3 rounds', async () => {
    const workhorseCalls: string[] = [];
    let auditCallCount = 0;

    const mockProvider: LLMProvider = {
      name: 'mock-llm',
      completeJson: vi.fn((req: LLMCompletionRequest): Promise<unknown> => {
        if (req.systemPrompt.includes('You are MASTERMIND')) {
          return Promise.resolve({ summary: '5-step mock blueprint', steps: makeValidSteps() });
        }
        if (req.systemPrompt.includes('You are WORKHORSE')) {
          const parsedStepMatch = req.userPrompt.match(/"id": "(step-\d)"/);
          const stepId = parsedStepMatch?.[1] ?? 'step-1';
          workhorseCalls.push(stepId);
          const slotMap: Record<string, [string, string]> = {
            'step-1': ['09:00', '10:00'],
            'step-2': ['12:30', '13:30'],
            'step-3': ['10:00', '11:00'],
            'step-4': ['11:00', '12:30'],
            'step-5': ['13:30', '14:30'],
          };
          const [startTime, endTime] = slotMap[stepId] ?? ['14:30', '15:00'];
          const amounts: Record<string, number> = {
            'step-1': 7500,
            'step-2': 10500,
            'step-3': 4500,
            'step-4': 4500,
            'step-5': 3000,
          };
          return Promise.resolve({
            stepId,
            scheduleItems: [
              {
                id: `sch-${stepId}`,
                stepId,
                startTime,
                endTime,
                activity: `Run ${stepId}`,
                owner: 'Lead',
              },
            ],
            budgetItems: [
              {
                stepId,
                category: `Cat ${stepId}`,
                amount: amounts[stepId] ?? 3000,
                percentage: 20,
                notes: 'Mocked',
              },
            ],
            checklistItems: [
              {
                id: `chk-${stepId}`,
                stepId,
                task: 'Permissions, first aid, backup power, food allergies, and rain contingency verified',
                deadlineDaysBefore: 2,
                priority: 'high',
                owner: 'Lead',
                completed: false,
              },
            ],
          });
        }

        // Devil's Advocate: reject ONLY step-2 on round 1, approve on round 2
        auditCallCount += 1;
        if (auditCallCount === 1) {
          return Promise.resolve({
            approved: false,
            overallRiskScore: 45,
            summary: 'Need dietary fix in step-2',
            issues: [
              {
                id: 'da-1',
                severity: 'major',
                category: 'essentials',
                stepId: 'step-2',
                title: 'Specify vegan count',
                description: 'Need vegan headcount confirmation.',
                recommendation: 'Confirm vegan meal split.',
              },
            ],
          });
        }
        return Promise.resolve({
          approved: true,
          overallRiskScore: 5,
          summary: 'All clear',
          issues: [],
        });
      }),
    };

    const plan = await runAgentTrio(BASE_INPUT, {
      provider: mockProvider,
      referenceDate: '2026-12-09',
    });

    expect(plan.mode).toBe('live');
    expect(plan.roundsCompleted).toBe(2);
    // 5 initial Workhorse calls + 1 targeted call for step-2 = 6 calls
    expect(workhorseCalls).toHaveLength(6);
    expect(workhorseCalls[5]).toBe('step-2');
    expect(plan.risksAndFixes).toHaveLength(1);
    expect(plan.risksAndFixes[0]?.resolved).toBe(true);
  });

  it('respects max 3 rounds cap when Devils Advocate keeps flagging issues', async () => {
    const perpetualRejectProvider: LLMProvider = {
      name: 'mock-reject',
      completeJson: vi.fn((req: LLMCompletionRequest): Promise<unknown> => {
        if (req.systemPrompt.includes('You are MASTERMIND')) {
          return Promise.resolve({ summary: 'Blueprint', steps: makeValidSteps() });
        }
        if (req.systemPrompt.includes('You are WORKHORSE')) {
          const stepId = req.userPrompt.match(/"id": "(step-\d)"/)?.[1] ?? 'step-1';
          return Promise.resolve({
            stepId,
            scheduleItems: [
              {
                id: `s-${stepId}`,
                stepId,
                startTime: '09:00',
                endTime: '09:30',
                activity: 'Task',
                owner: 'Ops',
              },
            ],
            budgetItems: [
              { stepId, category: stepId, amount: 6000, percentage: 20, notes: 'Note' },
            ],
            checklistItems: [
              {
                id: `c-${stepId}`,
                stepId,
                task: 'Permissions, first aid, backup power, allergy, rain cover',
                deadlineDaysBefore: 1,
                priority: 'high',
                owner: 'Ops',
                completed: false,
              },
            ],
          });
        }
        return Promise.resolve({
          approved: false,
          overallRiskScore: 70,
          summary: 'Persistent issue',
          issues: [
            {
              id: 'loop-issue',
              severity: 'critical',
              category: 'capacity',
              stepId: 'step-1',
              title: 'Persistent capacity concern',
              description: 'Still tight.',
              recommendation: 'Add overflow hall.',
            },
          ],
        });
      }),
    };

    const plan = await runAgentTrio(BASE_INPUT, {
      provider: perpetualRejectProvider,
      maxRounds: 3,
      referenceDate: '2026-12-09',
    });

    expect(plan.roundsCompleted).toBe(3);
    // Final safety net still resolves overlaps & reconciles budget
    expect(plan.verificationChecks.budgetMatchesTotal).toBe(true);
    expect(plan.verificationChecks.noScheduleClashes).toBe(true);
  });

  it('gracefully falls back to deterministic demo engine when live LLM throws or returns malformed JSON', async () => {
    const failingProvider: LLMProvider = {
      name: 'broken-llm',
      completeJson: vi.fn().mockRejectedValue(new Error('LLM returned malformed JSON output.')),
    };

    const plan = await runAgentTrio(BASE_INPUT, {
      provider: failingProvider,
      referenceDate: '2026-12-09',
    });

    expect(plan.mode).toBe('demo');
    expect(plan.activityLog.some((e) => e.status === 'fallback')).toBe(true);
    expect(plan.verificationChecks.budgetMatchesTotal).toBe(true);
  });

  it('parses fenced JSON cleanly and selects provider from env', () => {
    expect(extractJsonPayload('```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(() => extractJsonPayload('not json at all')).toThrow();
    expect(createProviderFromEnv({})).toBeNull();
    expect(
      createProviderFromEnv({ LLM_API_KEY: 'secret-1', LLM_PROVIDER: 'gemini' })?.name,
    ).toContain('gemini');
    expect(
      createProviderFromEnv({ LLM_API_KEY: 'secret-2', LLM_PROVIDER: 'anthropic' })?.name,
    ).toContain('anthropic');
  });
});
