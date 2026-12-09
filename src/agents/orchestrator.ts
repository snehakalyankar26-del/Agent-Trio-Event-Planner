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
  detectScheduleOverlaps,
  findMissingEssentials,
  isBudgetSumValid,
  runDeterministicAuditChecks,
} from '../lib/planChecks';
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
import {
  applyFinalSafetyNet,
  buildExecutionWaves,
  combineStepOutputs,
  mergeAuditIssues,
  normalizeMastermindBudgets,
} from './planAssembler';

export interface OrchestratorOptions {
  provider?: LLMProvider | null;
  referenceDate?: string;
  maxRounds?: number;
  onProgress?: (event: AgentActivityEvent) => void;
}

const DEFAULT_MAX_ROUNDS = 3;

function makeActivityEvent(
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
 * Runs Mastermind to decompose the event into 5-8 constrained steps.
 */
export async function runMastermindAgent(
  input: EventInput,
  provider: LLMProvider | null,
): Promise<MastermindPlan> {
  if (!provider) return buildDemoMastermindPlan(input);

  const raw = await provider.completeJson({
    systemPrompt: MASTERMIND_SYSTEM_PROMPT,
    userPrompt: buildMastermindUserPrompt(input),
    maxTokens: 1500,
    temperature: 0.2,
  });

  return normalizeMastermindBudgets(mastermindPlanSchema.parse(raw), input.budget);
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

        return { ...workhorseStepOutputSchema.parse(raw), stepId: step.id };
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

function groupIssuesByStep(
  blockingIssues: AuditIssue[],
  mastermind: MastermindPlan,
  stepOutputs: Map<string, WorkhorseStepOutput>,
  round: number,
  risksAndFixes: RiskAndFixEntry[],
): Map<string, AuditIssue[]> {
  const feedbackByStep = new Map<string, AuditIssue[]>();
  const fallbackStepId = mastermind.steps[0]?.id ?? 'step-1';

  for (const issue of blockingIssues) {
    const targetStepId = stepOutputs.has(issue.stepId) ? issue.stepId : fallbackStepId;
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

  return feedbackByStep;
}

async function runAuditRevisionLoop(
  input: EventInput,
  mastermind: MastermindPlan,
  stepOutputs: Map<string, WorkhorseStepOutput>,
  provider: LLMProvider | null,
  maxRounds: number,
  pushActivity: (event: AgentActivityEvent) => void,
  referenceDate?: string,
): Promise<{
  risksAndFixes: RiskAndFixEntry[];
  roundsCompleted: number;
  remainingMinorIssues: AuditIssue[];
}> {
  const risksAndFixes: RiskAndFixEntry[] = [];
  let roundsCompleted = 0;
  let remainingMinorIssues: AuditIssue[] = [];

  for (let round = 1; round <= maxRounds; round += 1) {
    roundsCompleted = round;
    const combined = combineStepOutputs(mastermind.steps, stepOutputs);
    const daStart = Date.now();
    pushActivity(
      makeActivityEvent(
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
      provider,
      referenceDate,
    );

    const blocking = audit.issues.filter(
      (i) => i.severity === 'critical' || i.severity === 'major',
    );
    remainingMinorIssues = audit.issues.filter((i) => i.severity === 'minor');

    if (blocking.length === 0) {
      risksAndFixes.forEach((entry) => {
        entry.resolved = true;
      });
      pushActivity(
        makeActivityEvent(
          round,
          "Devil's Advocate",
          'completed',
          `Round ${round}: Plan approved! Zero critical/major issues remaining (${remainingMinorIssues.length} minor note(s)).`,
          { issuesFound: remainingMinorIssues.length, durationMs: Date.now() - daStart },
        ),
      );
      break;
    }

    const feedbackByStep = groupIssuesByStep(
      blocking,
      mastermind,
      stepOutputs,
      round,
      risksAndFixes,
    );
    pushActivity(
      makeActivityEvent(
        round,
        "Devil's Advocate",
        'revision_requested',
        `Round ${round}: Caught ${blocking.length} critical/major issue(s). Sending ${feedbackByStep.size} step(s) back to Workhorse.`,
        {
          issuesFound: blocking.length,
          details: blocking.map((i) => `[${i.severity.toUpperCase()}] ${i.title}`).join('; '),
          durationMs: Date.now() - daStart,
        },
      ),
    );

    if (round >= maxRounds) break;

    const stepsToRevise = mastermind.steps.filter((s) => feedbackByStep.has(s.id));
    const revStart = Date.now();
    pushActivity(
      makeActivityEvent(
        round + 1,
        'Workhorse',
        'started',
        `Revising ${stepsToRevise.length} flagged step(s) in parallel based on Devil's Advocate feedback...`,
      ),
    );

    const revisedOutputs = await runWorkhorseSteps(
      input,
      stepsToRevise,
      provider,
      feedbackByStep,
      round + 1,
      referenceDate,
    );
    for (const revised of revisedOutputs) {
      stepOutputs.set(revised.stepId, revised);
    }
    for (const entry of risksAndFixes) {
      if (entry.round === round) entry.resolved = true;
    }

    pushActivity(
      makeActivityEvent(
        round + 1,
        'Workhorse',
        'completed',
        `Applied targeted fixes across ${revisedOutputs.length} step(s). Resubmitting to Devil's Advocate.`,
        { durationMs: Date.now() - revStart },
      ),
    );
  }

  return { risksAndFixes, roundsCompleted, remainingMinorIssues };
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

  const executePipeline = async (
    provider: LLMProvider | null,
    mode: 'live' | 'demo',
  ): Promise<VerifiedPlan> => {
    const mmStart = Date.now();
    pushActivity(
      makeActivityEvent(
        1,
        'Mastermind',
        'started',
        `Analyzing ${input.eventType} requirements and constraints...`,
      ),
    );
    const mastermind = await runMastermindAgent(input, provider);
    pushActivity(
      makeActivityEvent(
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

    const whStart = Date.now();
    const parallelCount = mastermind.steps.filter((s) => s.canRunInParallel).length;
    pushActivity(
      makeActivityEvent(
        1,
        'Workhorse',
        'started',
        `Executing ${mastermind.steps.length} steps (${parallelCount} parallelizable) via Promise.all...`,
      ),
    );
    const initialOutputs = await runWorkhorseSteps(
      input,
      mastermind.steps,
      provider,
      new Map(),
      1,
      options.referenceDate,
    );
    const stepOutputs = new Map(initialOutputs.map((out) => [out.stepId, out]));
    pushActivity(
      makeActivityEvent(
        1,
        'Workhorse',
        'completed',
        'Drafted initial schedule, budget split, and checklist.',
        { durationMs: Date.now() - whStart },
      ),
    );

    const { risksAndFixes, roundsCompleted, remainingMinorIssues } = await runAuditRevisionLoop(
      input,
      mastermind,
      stepOutputs,
      provider,
      maxRounds,
      pushActivity,
      options.referenceDate,
    );

    const combinedFinal = combineStepOutputs(mastermind.steps, stepOutputs);
    const safeFinal = applyFinalSafetyNet(
      input,
      mastermind,
      combinedFinal.schedule,
      combinedFinal.budgetSplit,
      combinedFinal.checklist,
      risksAndFixes,
    );

    return {
      input,
      mode,
      providerUsed: provider ? provider.name : 'deterministic-demo',
      mastermind,
      schedule: safeFinal.schedule,
      budgetSplit: safeFinal.budgetSplit,
      checklist: safeFinal.checklist,
      risksAndFixes,
      activityLog,
      roundsCompleted,
      remainingMinorIssues,
      verifiedAt: new Date().toISOString(),
      verificationChecks: {
        budgetMatchesTotal: isBudgetSumValid(safeFinal.budgetSplit, input.budget),
        noScheduleClashes: detectScheduleOverlaps(safeFinal.schedule).length === 0,
        essentialsCovered: findMissingEssentials(safeFinal.checklist).length === 0,
      },
    };
  };

  const initialProvider = options.provider ?? null;
  try {
    return await executePipeline(initialProvider, initialProvider ? 'live' : 'demo');
  } catch (error) {
    if (initialProvider) {
      console.error('[orchestrator] Live LLM provider error; switching to fallback:', error);
      pushActivity(
        makeActivityEvent(
          1,
          'Mastermind',
          'fallback',
          'Live AI provider was unavailable or returned invalid output. Switched to verified deterministic fallback engine.',
        ),
      );
      return await executePipeline(null, 'demo');
    }
    throw error;
  }
}
