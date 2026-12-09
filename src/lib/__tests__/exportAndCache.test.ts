import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runAgentTrio } from '../../agents/orchestrator';
import { clearPlanCache, getCachedPlan, setCachedPlan } from '../cache';
import { exportPlanAsPdf, formatPlanAsText } from '../exportPlan';
import type { EventInput } from '../../types/event';

const saveMock = vi.fn();
const textMock = vi.fn();
const setFontSizeMock = vi.fn();
const setTextColorMock = vi.fn();
const autoTableMock = vi.fn();

vi.mock('jspdf', () => ({
  jsPDF: class MockJsPDF {
    setFontSize = setFontSizeMock;
    setTextColor = setTextColorMock;
    text = textMock;
    save = saveMock;
    lastAutoTable = { finalY: 220 };
  },
}));

vi.mock('jspdf-autotable', () => ({
  default: (...args: unknown[]) => {
    autoTableMock(...args);
  },
}));

describe('Export Plan & Session Cache', () => {
  beforeEach(() => {
    clearPlanCache();
    saveMock.mockClear();
    autoTableMock.mockClear();
  });

  it('formats VerifiedPlan into readable plain text and exports PDF via lazy jspdf', async () => {
    const input: EventInput = {
      eventType: 'Birthday Party',
      date: '2026-12-20',
      budget: 15000,
      guests: 25,
      venueType: 'Backyard / Private Terrace',
    };
    const plan = await runAgentTrio(input, { provider: null, referenceDate: '2026-12-09' });

    const text = formatPlanAsText(plan);
    expect(text).toContain('AGENT TRIO: VERIFIED EVENT PLAN');
    expect(text).toContain('SCHEDULE');
    expect(text).toContain('BUDGET SPLIT');
    expect(text).toContain('CHECKLIST');
    expect(text).toContain("RISKS & FIXES (DEVIL'S ADVOCATE LOG)");

    await exportPlanAsPdf(plan);
    expect(autoTableMock).toHaveBeenCalled();
    expect(saveMock).toHaveBeenCalledWith('agent-trio-birthday-party-2026-12-20.pdf');
  });

  it('stores, retrieves, and clears plans in session cache', async () => {
    const input: EventInput = {
      eventType: 'Corporate Meetup',
      date: '2026-12-22',
      budget: 45000,
      guests: 80,
    };
    expect(getCachedPlan(input)).toBeNull();

    const plan = await runAgentTrio(input, { provider: null, referenceDate: '2026-12-09' });
    setCachedPlan(input, plan);

    const cached = getCachedPlan(input);
    expect(cached?.input.budget).toBe(45000);

    clearPlanCache();
    expect(getCachedPlan(input)).toBeNull();
  });
});
