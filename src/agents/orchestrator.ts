import type {
  AgentActivityEvent,
  AuditIssue,
  BudgetItem,
  ChecklistItem,
  DevilsAdvocateAudit,
  EventInput,
  MastermindPlan,
  MastermindStep,
  RiskAndFixEntry,
  ScheduleItem,
  VerifiedPlan,
  WorkhorseStepOutput,
} from '../types/event';
import {
  devilsAdvocateAuditSchema,
  mastermindPlanSchema,
  workhorseStepOutputSchema,
} from '../lib/schemas';
import {
  findMissingEssentials,
  isBudgetSumValid,
  reconcileBudget,
  detectScheduleOverlaps,
  resolveScheduleOverlaps,
  runDeterministicAuditChecks,
} from '../lib/planChecks';
import { formatINR } from '../lib/format';
import type { LLMProvider } from './llmProvider';
import {
  buildDevilsAdvocateUserPrompt,
  buildMastermindUserPrompt,
  buildWorkhorseUserPrompt,
  DEVILS_ADVOCATE_SYSTEM_PROMPT,
  MASTERMIND_SYSTEM_PROMPT,
  WORKHORSE_SYSTEM_PROMPT,
} from './prompts';
import {
  buildDemoDevilsAdvocateAudit,
  buildDemoMastermindPlan,
  buildDemoWorkhorseStep,
} from './demoEngine';

export interface OrchestratorOptions {
  provider?: LLMProvider | null;
  referenceDate?: string;
  maxRounds?: number;
  onProgress?: (event: AgentActivityEvent) => void;
}

const DEFAULT_MAX_ROUNDS = 3;

function makeEvent(
  round: number,
  agent: AgentActivityEvent['agent'],
  status: AgentActivityEvent['status'],
  message: string,
  extra?: Partial<AgentActivityEvent>,
): AgentActivityEvent {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    round,
    agent,
    status,
    message,
    ...extra,
  };
}

/**
 * Groups steps into topological execution waves so independent steps execute in parallel via Promise.all.
 */
export function buildExecutionWaves(steps: MastermindStep[]): MastermindStep[][] {
  const remaining = new Map(steps.map((s) => [s.id, s]));
  const completed = new Set<string>();
  const waves: MastermindStep[][] = [];

  while (remaining.size > 0) {
    const ready: MastermindStep[] = [];
    for (const step of remaining.values()) {
      const depsMet = step.dependsOn.every(
        (depId) => completed.has(depId) || !remaining.has(depId),
      );
      if (depsMet) {
        ready.push(step);
      }
    }

    // Break any accidental dependency cycle by taking the first remaining step
    if (ready.length === 0) {
      const first = remaining.values().next().value;
      if (first) ready.push(first);
    }

    waves.push(ready);
    for (const step of ready) {
      remaining.delete(step.id);
      completed.add(step.id);
    }
  }

  return waves;
}

/**
 * Normalizes Mastermind step budget amounts so they match total budget cleanly.
 */
function normalizeMastermindBudgets(plan: MastermindPlan, totalBudget: number): MastermindPlan {
  const totalShare =
    plan.steps.reduce((acc, s) => acc + Math.max(0, s.maxBudgetSharePct), 0) || 100;
  return {
    ...plan,
    steps: plan.steps.map((step, idx) => {
      const normalizedPct = Number(
        ((Math.max(0, step.maxBudgetSharePct) / totalShare) * 100).toFixed(1),
      );
      return {
        ...step,
        order: idx + 1,
        maxBudgetSharePct: normalizedPct,
        maxBudgetAmount: Math.round((normalizedPct / 100) * totalBudget),
      };
    }),
  };
}

/**
 * Merges step outputs into sorted Schedule, BudgetSplit, and Checklist arrays.
 */
function combineStepOutputs(
  steps: MastermindStep[],
  outputsMap: Map<string, WorkhorseStepOutput>,
): {
  schedule: ScheduleItem[];
  budgetSplit: BudgetItem[];
  checklist: ChecklistItem[];
} {
  const schedule: ScheduleItem[] = [];
  const budgetSplit: BudgetItem[] = [];
  const checklist: ChecklistItem[] = [];

  for (const step of steps) {
    const output = outputsMap.get(step.id);
    if (!output) continue;
    schedule.push(...output.scheduleItems);
    budgetSplit.push(...output.budgetItems);
    checklist.push(...output.checklistItems);
  }

  schedule.sort((a, b) => a.startTime.localeCompare(b.startTime));
  checklist.sort((a, b) => b.deadlineDaysBefore - a.deadlineDaysBefore);

  return { schedule, budgetSplit, checklist };
}

/**
 * Deduplicates LLM and deterministic Devil's Advocate issues.
 */
function mergeAuditIssues(
  llmIssues: AuditIssue[],
  deterministicIssues: AuditIssue[],
): AuditIssue[] {
  const merged = new Map<string, AuditIssue>();
  for (const issue of deterministicIssues) {
    merged.set(issue.id, issue);
  }
  for (const issue of llmIssues) {
    const duplicate = Array.from(merged.values()).some(
      (existing) =>
        existing.category === issue.category &&
        existing.stepId === issue.stepId &&
        existing.title.toLowerCase() === issue.title.toLowerCase(),
    );
    if (!duplicate) {
      merged.set(issue.id, issue);
    }
  }
  return Array.from(merged.values());
}

/**
 * Runs Mastermind to decompose the event into 5-8 constrained steps.
 */
export async function runMastermindAgent(
  input: EventInput,
  provider: LLMProvider | null,
): Promise<MastermindPlan> {
  if (!provider) {
    return buildDemoMastermindPlan(input);
  }

  const raw = await provider.completeJson({
    systemPrompt: MASTERMIND_SYSTEM_PROMPT,
    userPrompt: buildMastermindUserPrompt(input),
    maxTokens: 1500,
    temperature: 0.2,
  });

  const parsed = mastermindPlanSchema.parse(raw);
  return normalizeMastermindBudgets(parsed, input.budget);
}

/**
 * Runs Workhorse on a subset of steps, executing independent steps concurrently via Promise.all.
 */
export async function runWorkhorseSteps(
  input: EventInput,
  stepsToRun: MastermindStep[],
  provider: LLMProvider | null,
  feedbackByStep: Map<string, AuditIssue[]>,
  round: number,
  referenceDate?: string,
): Promise<WorkhorseStepOutput[]> {
  const waves = buildExecutionWaves(stepsToRun);
  const results: WorkhorseStepOutput[] = [];

  for (const wave of waves) {
    const waveResults = await Promise.all(
      wave.map(async (step) => {
        const feedback = feedbackByStep.get(step.id) ?? [];
        if (!provider) {
          return buildDemoWorkhorseStep(input, step, feedback, round, referenceDate);
        }

        const raw = await provider.completeJson({
          systemPrompt: WORKHORSE_SYSTEM_PROMPT,
          userPrompt: buildWorkhorseUserPrompt(input, step, feedback),
          maxTokens: 1200,
          temperature: 0.25,
        });

        const parsed = workhorseStepOutputSchema.parse(raw);
        return {
          ...parsed,
          stepId: step.id,
        };
      }),
    );
    results.push(...waveResults);
  }

  return results;
}

/**
 * Runs Devil's Advocate adversarial audit on the combined draft plan.
 */
export async function runDevilsAdvocateAgent(
  input: EventInput,
  mastermind: MastermindPlan,
  schedule: ScheduleItem[],
  budgetSplit: BudgetItem[],
  checklist: ChecklistItem[],
  round: number,
  provider: LLMProvider | null,
  referenceDate?: string,
): Promise<DevilsAdvocateAudit> {
  if (!provider) {
    return buildDemoDevilsAdvocateAudit(
      input,
      mastermind,
      schedule,
      budgetSplit,
      checklist,
      referenceDate,
    );
  }

  const raw = await provider.completeJson({
    systemPrompt: DEVILS_ADVOCATE_SYSTEM_PROMPT,
    userPrompt: buildDevilsAdvocateUserPrompt(
      input,
      mastermind,
      schedule,
      budgetSplit,
      checklist,
      round,
    ),
    maxTokens: 1400,
    temperature: 0.2,
  });

  const llmAudit = devilsAdvocateAuditSchema.parse(raw);
  const deterministicIssues = runDeterministicAuditChecks(
    input,
    mastermind,
    schedule,
    budgetSplit,
    checklist,
    referenceDate,
  );
  const mergedIssues = mergeAuditIssues(llmAudit.issues, deterministicIssues);
  const hasBlocking = mergedIssues.some((i) => i.severity === 'critical' || i.severity === 'major');

  return {
    approved: !hasBlocking,
    overallRiskScore: Math.max(llmAudit.overallRiskScore, hasBlocking ? 35 : 5),
    summary: llmAudit.summary,
    issues: mergedIssues,
  };
}

/**
 * Ensures the final Verified Plan satisfies hard mathematical & operational invariants
 * even if the 3-round loop hits maxRounds with remaining edge issues.
 */
function applyFinalSafetyNet(
  input: EventInput,
  mastermind: MastermindPlan,
  schedule: ScheduleItem[],
  budgetSplit: BudgetItem[],
  checklist: ChecklistItem[],
  risksAndFixes: RiskAndFixEntry[],
): {
  schedule: ScheduleItem[];
  budgetSplit: BudgetItem[];
  checklist: ChecklistItem[];
} {
  let finalSchedule = schedule;
  if (detectScheduleOverlaps(finalSchedule).length > 0) {
    finalSchedule = resolveScheduleOverlaps(finalSchedule);
  }

  let finalBudget = budgetSplit;
  if (!isBudgetSumValid(finalBudget, input.budget)) {
    finalBudget = reconcileBudget(finalBudget, input.budget);
    for (const entry of risksAndFixes) {
      if (entry.category === 'budget' && !entry.resolved) {
        entry.resolved = true;
        entry.fixApplied = `Reconciled budget categories to match ${formatINR(input.budget)} exactly.`;
      }
    }
  } else {
    finalBudget = reconcileBudget(finalBudget, input.budget);
  }

  const finalChecklist = [...checklist];
  const missing = findMissingEssentials(finalChecklist);
  const fallbackStepId = mastermind.steps[mastermind.steps.length - 1]?.id ?? 'step-1';
  for (const rule of missing) {
    finalChecklist.push({
      id: `chk-auto-${rule.id}`,
      stepId: fallbackStepId,
      task: rule.recommendation,
      deadlineDaysBefore: 2,
      priority: 'high',
      owner: 'Safety & Operations Lead',
      completed: false,
    });
  }

  return {
    schedule: finalSchedule,
    budgetSplit: finalBudget,
    checklist: finalChecklist,
  };
}

/**
 * Orchestrates the 3 collaborating AI agents (Mastermind -> Workhorse -> Devil's Advocate)
 * with parallel Workhorse step execution, targeted revision loop (max 3 rounds), and graceful fallback.
 */
export async function runAgentTrio(
  input: EventInput,
  options: OrchestratorOptions = {},
): Promise<VerifiedPlan> {
  const maxRounds = Math.min(3, Math.max(1, options.maxRounds ?? DEFAULT_MAX_ROUNDS));
  const activityLog: AgentActivityEvent[] = [];
  const pushActivity = (event: AgentActivityEvent) => {
    activityLog.push(event);
    options.onProgress?.(event);
  };

  let activeProvider = options.provider ?? null;
  let mode: 'live' | 'demo' = activeProvider ? 'live' : 'demo';

  const executePipeline = async (): Promise<VerifiedPlan> => {
    // 1. MASTERMIND
    const mmStart = Date.now();
    pushActivity(
      makeEvent(
        1,
        'Mastermind',
        'started',
        `Analyzing ${input.eventType} requirements and constraints...`,
      ),
    );
    const mastermind = await runMastermindAgent(input, activeProvider);
    pushActivity(
      makeEvent(
        1,
        'Mastermind',
        'completed',
        `Decomposed event into ${mastermind.steps.length} constrained steps and assigned them to Workhorse.`,
        {
          details: mastermind.steps
            .map((s) => `${s.order}. ${s.title} (${s.maxBudgetSharePct}%)`)
            .join(' | '),
          durationMs: Date.now() - mmStart,
        },
      ),
    );

    // 2. INITIAL WORKHORSE (parallel waves)
    const whStart = Date.now();
    const parallelCount = mastermind.steps.filter((s) => s.canRunInParallel).length;
    pushActivity(
      makeEvent(
        1,
        'Workhorse',
        'started',
        `Executing ${mastermind.steps.length} steps (${parallelCount} parallelizable) via Promise.all...`,
      ),
    );
    const stepOutputs = new Map<string, WorkhorseStepOutput>();
    const initialOutputs = await runWorkhorseSteps(
      input,
      mastermind.steps,
      activeProvider,
      new Map(),
      1,
      options.referenceDate,
    );
    for (const out of initialOutputs) {
      stepOutputs.set(out.stepId, out);
    }
    pushActivity(
      makeEvent(
        1,
        'Workhorse',
        'completed',
        `Drafted initial schedule, budget split, and checklist.`,
        {
          durationMs: Date.now() - whStart,
        },
      ),
    );

    // 3. DEVIL'S ADVOCATE LOOP (max 3 rounds; send ONLY affected steps back)
    const risksAndFixes: RiskAndFixEntry[] = [];
    let roundsCompleted = 0;
    let remainingMinorIssues: AuditIssue[] = [];

    for (let round = 1; round <= maxRounds; round += 1) {
      roundsCompleted = round;
      const combined = combineStepOutputs(mastermind.steps, stepOutputs);

      const daStart = Date.now();
      pushActivity(
        makeEvent(
          round,
          "Devil's Advocate",
          'started',
          `Round ${round}: Auditing budget math, schedule timings, essentials, and capacity risks...`,
        ),
      );

      const audit = await runDevilsAdvocateAgent(
        input,
        mastermind,
        combined.schedule,
        combined.budgetSplit,
        combined.checklist,
        round,
        activeProvider,
        options.referenceDate,
      );

      const blockingIssues = audit.issues.filter(
        (i) => i.severity === 'critical' || i.severity === 'major',
      );
      remainingMinorIssues = audit.issues.filter((i) => i.severity === 'minor');

      if (blockingIssues.length === 0) {
        for (const entry of risksAndFixes) {
          entry.resolved = true;
        }
        pushActivity(
          makeEvent(
            round,
            "Devil's Advocate",
            'completed',
            `Round ${round}: Plan approved! Zero critical/major issues remaining (${remainingMinorIssues.length} minor note(s)).`,
            {
              issuesFound: remainingMinorIssues.length,
              durationMs: Date.now() - daStart,
            },
          ),
        );
        break;
      }

      // Group blocking issues by stepId so ONLY changed steps are sent back
      const feedbackByStep = new Map<string, AuditIssue[]>();
      for (const issue of blockingIssues) {
        const targetStepId = stepOutputs.has(issue.stepId)
          ? issue.stepId
          : (mastermind.steps[0]?.id ?? 'step-1');
        const list = feedbackByStep.get(targetStepId) ?? [];
        list.push(issue);
        feedbackByStep.set(targetStepId, list);

        risksAndFixes.push({
          id: `${issue.id}-r${round}`,
          round,
          severity: issue.severity,
          category: issue.category,
          stepId: targetStepId,
          issueTitle: issue.title,
          issueDescription: issue.description,
          fixApplied: issue.recommendation,
          resolved: false,
        });
      }

      pushActivity(
        makeEvent(
          round,
          "Devil's Advocate",
          'revision_requested',
          `Round ${round}: Caught ${blockingIssues.length} critical/major issue(s). Sending ${feedbackByStep.size} step(s) back to Workhorse.`,
          {
            issuesFound: blockingIssues.length,
            details: blockingIssues
              .map((i) => `[${i.severity.toUpperCase()}] ${i.title}`)
              .join('; '),
            durationMs: Date.now() - daStart,
          },
        ),
      );

      if (round >= maxRounds) {
        break;
      }

      // Targeted Workhorse revision ONLY for steps flagged by Devil's Advocate
      const stepsToRevise = mastermind.steps.filter((s) => feedbackByStep.has(s.id));
      const revStart = Date.now();
      pushActivity(
        makeEvent(
          round + 1,
          'Workhorse',
          'started',
          `Revising ${stepsToRevise.length} flagged step(s) in parallel based on Devil's Advocate feedback...`,
        ),
      );

      const revisedOutputs = await runWorkhorseSteps(
        input,
        stepsToRevise,
        activeProvider,
        feedbackByStep,
        round + 1,
        options.referenceDate,
      );
      for (const revised of revisedOutputs) {
        stepOutputs.set(revised.stepId, revised);
      }

      for (const entry of risksAndFixes) {
        if (entry.round === round) {
          entry.resolved = true;
        }
      }

      pushActivity(
        makeEvent(
          round + 1,
          'Workhorse',
          'completed',
          `Applied targeted fixes across ${revisedOutputs.length} step(s). Resubmitting to Devil's Advocate.`,
          { durationMs: Date.now() - revStart },
        ),
      );
    }

    const combinedFinal = combineStepOutputs(mastermind.steps, stepOutputs);
    const safeFinal = applyFinalSafetyNet(
      input,
      mastermind,
      combinedFinal.schedule,
      combinedFinal.budgetSplit,
      combinedFinal.checklist,
      risksAndFixes,
    );

    const verificationChecks = {
      budgetMatchesTotal: isBudgetSumValid(safeFinal.budgetSplit, input.budget),
      noScheduleClashes: detectScheduleOverlaps(safeFinal.schedule).length === 0,
      essentialsCovered: findMissingEssentials(safeFinal.checklist).length === 0,
    };

    return {
      input,
      mode,
      providerUsed: activeProvider ? activeProvider.name : 'deterministic-demo',
      mastermind,
      schedule: safeFinal.schedule,
      budgetSplit: safeFinal.budgetSplit,
      checklist: safeFinal.checklist,
      risksAndFixes,
      activityLog,
      roundsCompleted,
      remainingMinorIssues,
      verifiedAt: new Date().toISOString(),
      verificationChecks,
    };
  };

  try {
    return await executePipeline();
  } catch (error) {
    // Graceful fallback to deterministic demo mode if live LLM fails or times out
    if (activeProvider) {
      console.error('[orchestrator] Live LLM provider error; switching to fallback:', error);
      pushActivity(
        makeEvent(
          1,
          'Mastermind',
          'fallback',
          'Live AI provider was unavailable or returned invalid output. Switched to verified deterministic fallback engine.',
        ),
      );
      activeProvider = null;
      mode = 'demo';
      return await executePipeline();
    }
    throw error;
  }
}
