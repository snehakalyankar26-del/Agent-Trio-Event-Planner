import type {
  AuditIssue,
  BudgetItem,
  ChecklistItem,
  EventInput,
  MastermindPlan,
  MastermindStep,
  RiskAndFixEntry,
  ScheduleItem,
  WorkhorseStepOutput,
} from '../types/event';
import { formatINR } from '../lib/format';
import {
  detectScheduleOverlaps,
  findMissingEssentials,
  isBudgetSumValid,
  reconcileBudget,
  resolveScheduleOverlaps,
} from '../lib/planChecks';

/**
 * Groups steps into topological execution waves so independent steps run concurrently via Promise.all.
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
      if (depsMet) ready.push(step);
    }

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
 * Normalizes Mastermind step budget percentages and INR caps to sum cleanly to totalBudget.
 */
export function normalizeMastermindBudgets(
  plan: MastermindPlan,
  totalBudget: number,
): MastermindPlan {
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
 * Merges individual Workhorse step outputs into sorted Schedule, BudgetSplit, and Checklist arrays.
 */
export function combineStepOutputs(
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
 * Deduplicates LLM-reported and deterministic Devil's Advocate issues.
 */
export function mergeAuditIssues(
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
 * Enforces hard mathematical and operational invariants on the final Verified Plan.
 */
export function applyFinalSafetyNet(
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
  const finalSchedule =
    detectScheduleOverlaps(schedule).length > 0 ? resolveScheduleOverlaps(schedule) : schedule;

  const budgetWasOff = !isBudgetSumValid(budgetSplit, input.budget);
  const finalBudget = reconcileBudget(budgetSplit, input.budget);
  if (budgetWasOff) {
    for (const entry of risksAndFixes) {
      if (entry.category === 'budget' && !entry.resolved) {
        entry.resolved = true;
        entry.fixApplied = `Reconciled budget categories to match ${formatINR(input.budget)} exactly.`;
      }
    }
  }

  const finalChecklist = [...checklist];
  const fallbackStepId = mastermind.steps[mastermind.steps.length - 1]?.id ?? 'step-1';
  for (const rule of findMissingEssentials(finalChecklist)) {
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

  return { schedule: finalSchedule, budgetSplit: finalBudget, checklist: finalChecklist };
}
