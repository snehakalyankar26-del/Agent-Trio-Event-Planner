import type {
  AuditIssue,
  BudgetItem,
  ChecklistItem,
  DevilsAdvocateAudit,
  EventInput,
  MastermindPlan,
  MastermindStep,
  ScheduleItem,
  WorkhorseStepOutput,
} from '../types/event';
import { formatINR, minutesToTime, timeToMinutes } from '../lib/format';
import { runDeterministicAuditChecks } from '../lib/planChecks';
import { EVENT_TEMPLATES, REVISION_SAFEGUARDS } from './demoTemplates';

function getDaysUntilEvent(eventDate: string, referenceDate?: string): number {
  const todayStr = referenceDate ?? new Date().toISOString().slice(0, 10);
  const diff =
    new Date(`${eventDate}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime();
  return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)));
}

/**
 * Generates Mastermind step breakdown deterministically for Demo/Fallback mode.
 */
export function buildDemoMastermindPlan(input: EventInput): MastermindPlan {
  const templates = EVENT_TEMPLATES[input.eventType];
  const baseStart = timeToMinutes(input.startTime || '09:00');
  const venueLabel = input.venueType || 'Selected Venue';

  const steps: MastermindStep[] = templates.map((tpl) => {
    const startStr = minutesToTime(baseStart + tpl.offsetStartMin);
    const endStr = minutesToTime(baseStart + tpl.offsetStartMin + tpl.durationMin);
    const maxBudgetAmount = Math.round((input.budget * tpl.sharePct) / 100);
    return {
      id: tpl.id,
      order: tpl.order,
      title: tpl.title,
      category: tpl.category,
      description: `${tpl.description} Tailored for ${input.guests} guests at ${venueLabel}.`,
      maxBudgetSharePct: tpl.sharePct,
      maxBudgetAmount,
      timeWindow: `${startStr} - ${endStr}`,
      canRunInParallel: tpl.canRunInParallel,
      dependsOn: tpl.dependsOn,
    };
  });

  return {
    summary: `6-step execution plan for ${input.eventType} (${input.guests} guests, ${formatINR(input.budget)}) at ${venueLabel}, starting ${input.startTime || '09:00'}.`,
    steps,
  };
}

/**
 * Generates Workhorse step output in Demo/Fallback mode.
 * On round 1 without feedback, introduces realistic flaws in step-4 and step-6
 * so Devil's Advocate catches them and triggers targeted Round 2 fixes.
 */
export function buildDemoWorkhorseStep(
  input: EventInput,
  step: MastermindStep,
  feedbackIssues: AuditIssue[] = [],
  round: number = 1,
  referenceDate?: string,
): WorkhorseStepOutput {
  const templates = EVENT_TEMPLATES[input.eventType];
  const tpl = templates.find((t) => t.id === step.id) ?? templates[0];
  if (!tpl) {
    throw new Error(`Missing demo template for step ${step.id}`);
  }

  const baseStart = timeToMinutes(input.startTime || '09:00');
  const daysLeft = getDaysUntilEvent(input.date, referenceDate);
  const clampDays = (d: number) => Math.min(d, daysLeft);
  const isRevision = round > 1 || feedbackIssues.length > 0;
  const overlapOffset = !isRevision && step.id === 'step-4' ? -15 : 0;

  const startMin = Math.max(0, baseStart + tpl.offsetStartMin + overlapOffset);
  const endMin = Math.min(23 * 60 + 50, startMin + tpl.durationMin);

  const scheduleItems: ScheduleItem[] = [
    {
      id: `sch-${step.id}`,
      stepId: step.id,
      startTime: minutesToTime(startMin),
      endTime: minutesToTime(endMin),
      activity: tpl.activityTitle,
      owner: tpl.owner,
      location: input.venueType ? `${tpl.location} (${input.venueType})` : tpl.location,
    },
  ];

  const amountMultiplier = !isRevision && step.id === 'step-6' ? 0.85 : 1;
  const rawAmount = Math.round(step.maxBudgetAmount * amountMultiplier);
  const perGuest = Math.round(rawAmount / input.guests);

  const budgetItems: BudgetItem[] = [
    {
      stepId: step.id,
      category: step.category,
      amount: rawAmount,
      percentage: step.maxBudgetSharePct,
      notes: `${formatINR(rawAmount)} allocated (~${formatINR(perGuest)}/guest for ${input.guests} guests).`,
    },
  ];

  const checklistItems: ChecklistItem[] = tpl.tasks.map((t, idx) => ({
    id: `chk-${step.id}-${idx + 1}`,
    stepId: step.id,
    task: t.task,
    deadlineDaysBefore: isRevision ? clampDays(t.daysBefore) : t.daysBefore,
    priority: t.priority,
    owner: tpl.owner,
    completed: false,
  }));

  if (isRevision) {
    const safeguards = REVISION_SAFEGUARDS[step.id] ?? [];
    for (const guard of safeguards) {
      checklistItems.push({
        id: `chk-${step.id}-${guard.idSuffix}`,
        stepId: step.id,
        task: guard.task,
        deadlineDaysBefore: clampDays(guard.daysBefore),
        priority: 'high',
        owner: tpl.owner,
        completed: false,
      });
    }
  }

  return { stepId: step.id, scheduleItems, budgetItems, checklistItems };
}

/**
 * Runs Devil's Advocate deterministic audit in Demo mode.
 */
export function buildDemoDevilsAdvocateAudit(
  input: EventInput,
  mastermind: MastermindPlan,
  schedule: ScheduleItem[],
  budgetSplit: BudgetItem[],
  checklist: ChecklistItem[],
  referenceDate?: string,
): DevilsAdvocateAudit {
  const issues = runDeterministicAuditChecks(
    input,
    mastermind,
    schedule,
    budgetSplit,
    checklist,
    referenceDate,
  );
  const hasBlocking = issues.some((i) => i.severity === 'critical' || i.severity === 'major');
  const riskScore = Math.min(100, issues.length * 14 + (hasBlocking ? 20 : 0));

  return {
    approved: !hasBlocking,
    overallRiskScore: riskScore,
    summary: hasBlocking
      ? `Devil's Advocate flagged ${issues.length} issue(s) requiring Workhorse revision before sign-off.`
      : `All critical and major checks passed (${issues.length} minor advisory item(s)). Plan verified.`,
    issues,
  };
}
