import { describe, expect, it } from 'vitest';
import {
  detectScheduleOverlaps,
  findMissingEssentials,
  isBudgetSumValid,
  reconcileBudget,
  resolveScheduleOverlaps,
  runDeterministicAuditChecks,
} from '../../lib/planChecks';
import { formatDisplayDate, formatINR, hashEventInput } from '../../lib/format';
import type {
  BudgetItem,
  ChecklistItem,
  EventInput,
  MastermindPlan,
  ScheduleItem,
} from '../../types/event';

describe('Budget Math, Schedule Overlap & Deterministic Audit Checks', () => {
  it('reconciles budget so amounts sum exactly to totalBudget and percentages sum to 100', () => {
    const raw: BudgetItem[] = [
      { stepId: 'step-1', category: 'Venue', amount: 3333, percentage: 33.3, notes: 'Hall' },
      { stepId: 'step-2', category: 'Food', amount: 3333, percentage: 33.3, notes: 'Snacks' },
      { stepId: 'step-3', category: 'AV', amount: 3333, percentage: 33.3, notes: 'Mic' },
    ];
    const reconciled = reconcileBudget(raw, 10000);
    const sum = reconciled.reduce((acc, b) => acc + b.amount, 0);
    const pctSum = reconciled.reduce((acc, b) => acc + b.percentage, 0);

    expect(sum).toBe(10000);
    expect(pctSum).toBeCloseTo(100, 1);
    expect(isBudgetSumValid(reconciled, 10000)).toBe(true);
  });

  it('detects schedule overlaps and resolves them sequentially without clashes', () => {
    const schedule: ScheduleItem[] = [
      {
        id: '1',
        stepId: 'step-1',
        startTime: '09:00',
        endTime: '10:30',
        activity: 'Opening Keynote',
        owner: 'Host',
      },
      {
        id: '2',
        stepId: 'step-2',
        startTime: '10:00',
        endTime: '11:00',
        activity: 'Panel Talk',
        owner: 'Moderator',
      },
      {
        id: '3',
        stepId: 'step-3',
        startTime: '11:00',
        endTime: '12:00',
        activity: 'Lunch',
        owner: 'Catering',
      },
    ];

    const overlaps = detectScheduleOverlaps(schedule);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0]?.first.id).toBe('1');
    expect(overlaps[0]?.second.id).toBe('2');

    const resolved = resolveScheduleOverlaps(schedule);
    expect(detectScheduleOverlaps(resolved)).toHaveLength(0);
    expect(resolved[1]?.startTime).toBe('10:30');
  });

  it('flags budget mismatch, low per-guest budget, overlaps, missing essentials, and tight deadlines', () => {
    const input: EventInput = {
      eventType: 'College Fest',
      date: '2026-12-11',
      budget: 20000,
      guests: 500, // ₹40/guest (< ₹100 threshold)
    };
    const mastermind: MastermindPlan = {
      summary: 'Test',
      steps: [
        {
          id: 'step-1',
          order: 1,
          title: 'Catering & Venue',
          category: 'Catering',
          description: 'Food and hall',
          maxBudgetSharePct: 100,
          maxBudgetAmount: 20000,
          timeWindow: '09:00 - 12:00',
          canRunInParallel: false,
          dependsOn: [],
        },
      ],
    };
    const schedule: ScheduleItem[] = [
      {
        id: 'a',
        stepId: 'step-1',
        startTime: '09:00',
        endTime: '10:30',
        activity: 'Setup',
        owner: 'Ops',
      },
      {
        id: 'b',
        stepId: 'step-1',
        startTime: '10:00',
        endTime: '11:00',
        activity: 'Check-in',
        owner: 'Team',
      },
    ];
    const budget: BudgetItem[] = [
      { stepId: 'step-1', category: 'Catering', amount: 15000, percentage: 75, notes: 'Short' },
    ];
    const checklist: ChecklistItem[] = [
      {
        id: 'c1',
        stepId: 'step-1',
        task: 'Print posters',
        deadlineDaysBefore: 10, // Only 2 days left from 2026-12-09
        priority: 'medium',
        owner: 'PR',
        completed: false,
      },
    ];

    const issues = runDeterministicAuditChecks(
      input,
      mastermind,
      schedule,
      budget,
      checklist,
      '2026-12-09',
    );
    const categories = new Set(issues.map((i) => i.category));
    expect(categories.has('budget')).toBe(true);
    expect(categories.has('timing')).toBe(true);
    expect(categories.has('essentials')).toBe(true);
    expect(categories.has('deadline')).toBe(true);
    expect(categories.has('capacity')).toBe(true);
    expect(findMissingEssentials(checklist)).toHaveLength(5);
  });

  it('formats INR, dates, and hashes inputs deterministically', () => {
    expect(formatINR(200000)).toContain('2,00,000');
    expect(formatDisplayDate('2026-12-25')).toContain('2026');
    const sample: EventInput = {
      eventType: 'Workshop',
      date: '2026-12-20',
      budget: 30000,
      guests: 60,
    };
    expect(hashEventInput(sample)).toBe(hashEventInput({ ...sample, venueType: '  ' }));
  });
});
