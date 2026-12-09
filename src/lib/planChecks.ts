import type {
  AuditIssue,
  BudgetItem,
  ChecklistItem,
  EventInput,
  MastermindPlan,
  ScheduleItem,
} from '../types/event';
import { formatINR, timeToMinutes } from './format';

export interface ScheduleOverlap {
  first: ScheduleItem;
  second: ScheduleItem;
}

/**
 * Finds all overlapping pairs of schedule items.
 */
export function detectScheduleOverlaps(schedule: ScheduleItem[]): ScheduleOverlap[] {
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  );
  const overlaps: ScheduleOverlap[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    if (!current) continue;
    const currentEnd = timeToMinutes(current.endTime);

    for (let j = i + 1; j < sorted.length; j += 1) {
      const next = sorted[j];
      if (!next) continue;
      const nextStart = timeToMinutes(next.startTime);
      if (nextStart < currentEnd) {
        overlaps.push({ first: current, second: next });
      } else {
        break;
      }
    }
  }

  return overlaps;
}

/**
 * Checks whether the budget split sum matches the target total budget within tolerance.
 */
export function isBudgetSumValid(budgetSplit: BudgetItem[], totalBudget: number): boolean {
  const sum = budgetSplit.reduce((acc, item) => acc + item.amount, 0);
  return Math.abs(sum - totalBudget) <= 1;
}

/**
 * Scales and reconciles budget items so their sum equals totalBudget exactly and percentages sum to 100.
 */
export function reconcileBudget(items: BudgetItem[], totalBudget: number): BudgetItem[] {
  if (items.length === 0) return [];
  const rawTotal = items.reduce((acc, item) => acc + Math.max(0, item.amount), 0);

  const scaled = items.map((item) => {
    const share = rawTotal > 0 ? Math.max(0, item.amount) / rawTotal : 1 / items.length;
    const amount = Math.floor(share * totalBudget);
    return {
      ...item,
      amount,
      percentage: Number(((amount / totalBudget) * 100).toFixed(1)),
    };
  });

  const allocated = scaled.reduce((acc, item) => acc + item.amount, 0);
  let remainder = Math.round(totalBudget - allocated);
  let idx = 0;
  while (remainder !== 0 && scaled.length > 0) {
    const target = scaled[idx % scaled.length];
    if (target) {
      const step = remainder > 0 ? 1 : -1;
      if (target.amount + step >= 0) {
        target.amount += step;
        remainder -= step;
      }
    }
    idx += 1;
    if (idx > scaled.length * 100) break;
  }

  const finalItems = scaled.map((item) => ({
    ...item,
    percentage: Number(((item.amount / totalBudget) * 100).toFixed(1)),
  }));

  const pctSum = finalItems.reduce((acc, item) => acc + item.percentage, 0);
  const last = finalItems[finalItems.length - 1];
  if (last && Math.abs(100 - pctSum) > 0.01) {
    last.percentage = Number((last.percentage + (100 - pctSum)).toFixed(1));
  }

  return finalItems;
}

/**
 * Resolves any schedule overlaps by shifting subsequent items forward sequentially.
 */
export function resolveScheduleOverlaps(schedule: ScheduleItem[]): ScheduleItem[] {
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  );
  const resolved: ScheduleItem[] = [];

  for (const item of sorted) {
    const duration = Math.max(15, timeToMinutes(item.endTime) - timeToMinutes(item.startTime));
    const prev = resolved[resolved.length - 1];
    let startMin = timeToMinutes(item.startTime);
    if (prev) {
      const prevEnd = timeToMinutes(prev.endTime);
      if (startMin < prevEnd) {
        startMin = prevEnd;
      }
    }
    const endMin = Math.min(23 * 60 + 55, startMin + duration);
    const adjustedStart = Math.min(startMin, endMin - 10);

    const toHHMM = (mins: number) => {
      const h = String(Math.floor(mins / 60)).padStart(2, '0');
      const m = String(mins % 60).padStart(2, '0');
      return `${h}:${m}`;
    };

    resolved.push({
      ...item,
      startTime: toHHMM(adjustedStart),
      endTime: toHHMM(endMin),
    });
  }

  return resolved;
}

const ESSENTIAL_RULES: Array<{
  id: string;
  keywordPattern: RegExp;
  title: string;
  description: string;
  recommendation: string;
  severity: 'critical' | 'major';
}> = [
  {
    id: 'essential-permissions',
    keywordPattern: /permission|permit|noc|approval|license/i,
    title: 'Missing Venue & Event Permissions',
    description:
      'No checklist task covers venue booking confirmation, municipal/campus NOC, or noise/fire permissions.',
    recommendation:
      'Add a high-priority task to secure venue approval, sound/fire NOC, and written booking confirmation at least 14 days before the event.',
    severity: 'major',
  },
  {
    id: 'essential-first-aid',
    keywordPattern: /first[\s-]?aid|medical|paramedic|emergency/i,
    title: 'Missing First Aid & Medical Readiness',
    description: 'No first-aid kit, medical desk, or emergency contact plan is listed.',
    recommendation:
      'Include a stocked first-aid station, nearest hospital/ambulance contacts, and volunteer medical lead in the checklist.',
    severity: 'critical',
  },
  {
    id: 'essential-backup-power',
    keywordPattern: /backup power|generator|ups|dg set|power backup/i,
    title: 'Missing Backup Power Plan',
    description:
      'AV, lighting, and registration desks lack an explicit backup power/UPS/generator contingency.',
    recommendation:
      'Confirm venue generator/UPS load capacity or reserve a portable power backup before event day.',
    severity: 'major',
  },
  {
    id: 'essential-allergies',
    keywordPattern: /allerg|dietary|vegan|jain|gluten|nut[\s-]?free/i,
    title: 'Missing Food Allergy & Dietary Labelling',
    description: 'Catering tasks do not account for guest food allergies or dietary preferences.',
    recommendation:
      'Collect dietary/allergy notes during RSVP and mandate clear allergen labels on all food counters.',
    severity: 'major',
  },
  {
    id: 'essential-rain-plan',
    keywordPattern: /rain|weather|contingency|covered|tent|indoor backup/i,
    title: 'Missing Weather / Rain Contingency',
    description:
      'There is no documented rain or bad-weather fallback plan for attendees and equipment.',
    recommendation:
      'Add a weather contingency plan (covered backup hall, waterproof canopies, or equipment tarps).',
    severity: 'major',
  },
];

/**
 * Checks whether all 5 core safety/operational essentials are addressed in the checklist.
 */
export function findMissingEssentials(checklist: ChecklistItem[]): typeof ESSENTIAL_RULES {
  const combinedText = checklist.map((item) => item.task).join(' \n ');
  return ESSENTIAL_RULES.filter((rule) => !rule.keywordPattern.test(combinedText));
}

/**
 * Deterministic Devil's Advocate validator that catches objective math, timing,
 * essential, capacity, and deadline issues regardless of LLM output.
 */
export function runDeterministicAuditChecks(
  input: EventInput,
  mastermind: MastermindPlan,
  schedule: ScheduleItem[],
  budgetSplit: BudgetItem[],
  checklist: ChecklistItem[],
  referenceDate?: string,
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const fallbackStepId = mastermind.steps[0]?.id ?? 'step-1';
  const venueStepId =
    mastermind.steps.find((s) => /venue|permit/i.test(s.title + s.category))?.id ?? fallbackStepId;
  const cateringStepId =
    mastermind.steps.find((s) => /cater|food|refresh/i.test(s.title + s.category))?.id ??
    fallbackStepId;
  const safetyStepId =
    mastermind.steps.find((s) => /safety|contingency|backup/i.test(s.title + s.category))?.id ??
    mastermind.steps[mastermind.steps.length - 1]?.id ??
    fallbackStepId;

  // 1. Budget sum vs total
  const budgetSum = budgetSplit.reduce((acc, b) => acc + b.amount, 0);
  if (!isBudgetSumValid(budgetSplit, input.budget)) {
    issues.push({
      id: 'det-budget-mismatch',
      severity: 'critical',
      category: 'budget',
      stepId: safetyStepId,
      title: 'Budget Split Does Not Equal Total Budget',
      description: `Allocated budget sums to ${formatINR(budgetSum)}, which differs from target total ${formatINR(input.budget)}.`,
      recommendation: `Reconcile category allocations so the total equals exactly ${formatINR(input.budget)}.`,
    });
  }

  // 2. Per-guest budget realism
  const perGuestBudget = input.budget / input.guests;
  if (perGuestBudget < 100) {
    issues.push({
      id: 'det-low-per-guest-budget',
      severity: 'major',
      category: 'budget',
      stepId: cateringStepId,
      title: 'Tight Per-Guest Budget Allocation',
      description: `Total budget is only ${formatINR(Math.round(perGuestBudget))} per guest for ${input.guests} guests, making full catering risky.`,
      recommendation:
        'Prioritize essential hydration/light snacks or community/sponsor support and trim non-essential decor.',
    });
  }

  // 3. Schedule overlap check
  const overlaps = detectScheduleOverlaps(schedule);
  for (const [index, overlap] of overlaps.entries()) {
    issues.push({
      id: `det-overlap-${index + 1}`,
      severity: 'critical',
      category: 'timing',
      stepId: overlap.second.stepId || fallbackStepId,
      title: 'Overlapping Schedule Time Slots',
      description: `"${overlap.first.activity}" (${overlap.first.startTime}-${overlap.first.endTime}) overlaps with "${overlap.second.activity}" (${overlap.second.startTime}-${overlap.second.endTime}).`,
      recommendation: `Shift "${overlap.second.activity}" to start at or after ${overlap.first.endTime}.`,
    });
  }

  // 4. Missing essentials
  const missing = findMissingEssentials(checklist);
  for (const rule of missing) {
    const targetStep = /allerg/i.test(rule.id)
      ? cateringStepId
      : /permission/i.test(rule.id)
        ? venueStepId
        : safetyStepId;
    issues.push({
      id: `det-${rule.id}`,
      severity: rule.severity,
      category: 'essentials',
      stepId: targetStep,
      title: rule.title,
      description: rule.description,
      recommendation: rule.recommendation,
    });
  }

  // 5. Capacity & tight deadline check
  if (input.guests >= 500 && !input.venueType) {
    issues.push({
      id: 'det-capacity-venue-unconfirmed',
      severity: 'minor',
      category: 'capacity',
      stepId: venueStepId,
      title: 'Large Crowd Requires Explicit Venue Capacity Sign-Off',
      description: `With ${input.guests} guests and no venue type specified, crowd flow and exit gates must be verified.`,
      recommendation:
        'Confirm fire-code standing/seating capacity and dual entry/exit lanes with the venue.',
    });
  }

  const todayStr = referenceDate ?? new Date().toISOString().slice(0, 10);
  const msDiff =
    new Date(`${input.date}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime();
  const daysUntilEvent = Math.max(0, Math.round(msDiff / (1000 * 60 * 60 * 24)));
  const impossibleDeadline = checklist.find((item) => item.deadlineDaysBefore > daysUntilEvent);
  if (impossibleDeadline) {
    issues.push({
      id: 'det-tight-deadline',
      severity: 'major',
      category: 'deadline',
      stepId: impossibleDeadline.stepId || fallbackStepId,
      title: 'Checklist Deadline Exceeds Days Remaining',
      description: `Task "${impossibleDeadline.task}" requires ${impossibleDeadline.deadlineDaysBefore} days lead time, but the event is in ${daysUntilEvent} day(s).`,
      recommendation: `Compress lead times to ${daysUntilEvent} day(s) or less and mark urgent vendor bookings as immediate priority.`,
    });
  }

  return issues;
}
