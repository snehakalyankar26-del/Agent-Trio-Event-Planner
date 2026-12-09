import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import * as exportPlanModule from '../../lib/exportPlan';
import App from '../../App';

describe('App UI, Accessibility & Interactive Flows', () => {
  it('renders accessible form, validates past date and out-of-range inputs with inline errors', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    expect(
      screen.getByRole('heading', { name: /agent trio: ai event planner/i }),
    ).toBeInTheDocument();

    const dateInput = screen.getByLabelText(/event date/i);
    await user.clear(dateInput);
    await user.type(dateInput, '2020-01-01');

    const guestsInput = screen.getByLabelText(/guests/i);
    await user.clear(guestsInput);
    await user.type(guestsInput, '10001');

    const submitBtn = screen.getByRole('button', { name: /run agent trio planner/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/event date must be today/i)).toBeInTheDocument();
      expect(screen.getByText(/maximum supported guest count is 10,000/i)).toBeInTheDocument();
    });

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('runs one-click example scenario, navigates ARIA tabs via keyboard, and toggles checklist items', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 }));

    const { container } = render(<App />);

    const demoBtn = screen.getByRole('button', { name: /college tech fest/i });
    await user.click(demoBtn);

    await waitFor(() => {
      expect(screen.getByText(/verified plan/i)).toBeInTheDocument();
    });

    // Verify Schedule tab is active initially
    const scheduleTab = screen.getByRole('tab', { name: /schedule/i });
    expect(scheduleTab).toHaveAttribute('aria-selected', 'true');

    // Keyboard navigation across tabs using ArrowRight
    scheduleTab.focus();
    await user.keyboard('{ArrowRight}');
    const budgetTab = screen.getByRole('tab', { name: /budget/i });
    expect(budgetTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowRight}');
    const checklistTab = screen.getByRole('tab', { name: /checklist/i });
    expect(checklistTab).toHaveAttribute('aria-selected', 'true');

    // Toggle first checklist checkbox
    const checkboxes = screen.getAllByRole('checkbox');
    const firstCheckbox = checkboxes[0];
    expect(firstCheckbox).toBeDefined();
    if (firstCheckbox) {
      await user.click(firstCheckbox);
      expect(firstCheckbox).toBeChecked();
    }

    // Navigate to Agent Log tab from Checklist tab and verify Risks & Fixes are shown
    checklistTab.focus();
    await user.keyboard('{ArrowRight}');
    const agentLogTab = screen.getByRole('tab', { name: /agent log/i });
    expect(agentLogTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/risks & fixes/i)).toBeInTheDocument();

    // Run axe accessibility check on the rendered Verified Plan view
    const axeResults = await axe.run(container);
    expect(axeResults.violations).toEqual([]);
  });

  it('toggles light and dark theme accessibly', async () => {
    const user = userEvent.setup();
    render(<App />);

    const toggleBtn = screen.getByRole('button', { name: /switch to dark mode/i });
    await user.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: /switch to light mode/i })).toBeInTheDocument();
  });

  it('displays error banner and supports Retry, plus Copy Text/JSON and Priority filter', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    render(<App />);
    await user.click(screen.getByRole('button', { name: /birthday party/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/rate limit exceeded/i);
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/verified plan/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /copy text/i }));
    await user.click(screen.getByRole('button', { name: /copy json/i }));
    expect(writeTextMock).toHaveBeenCalledTimes(2);

    const pdfSpy = vi.spyOn(exportPlanModule, 'exportPlanAsPdf').mockResolvedValueOnce(undefined);
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: /download pdf/i }));
    await user.click(screen.getByRole('button', { name: /print/i }));
    expect(pdfSpy).toHaveBeenCalledTimes(1);
    expect(printSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('tab', { name: /checklist/i }));
    await user.selectOptions(screen.getByLabelText(/filter:/i), 'high');
    expect(screen.getByRole('tab', { name: /checklist/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('submits custom form with optional fields, uses 200 API response, and hits session cache on repeat', async () => {
    const user = userEvent.setup();
    const { runAgentTrio } = await import('../../agents/orchestrator');
    const mockPlan = await runAgentTrio(
      {
        eventType: 'Corporate Meetup',
        date: '2099-12-25',
        budget: 40000,
        guests: 50,
        venueType: 'Conference Room',
        startTime: '10:30',
        specialNotes: 'Vegan snacks required',
      },
      { provider: null, referenceDate: '2026-12-09' },
    );

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ plan: mockPlan }), { status: 200 }))
      .mockRejectedValueOnce(new Error('Network offline'));

    render(<App />);
    await user.selectOptions(screen.getByLabelText(/event type/i), 'Corporate Meetup');
    const dateEl = screen.getByLabelText(/event date/i);
    await user.clear(dateEl);
    await user.type(dateEl, '2099-12-25');
    const budgetEl = screen.getByLabelText(/total budget/i);
    await user.clear(budgetEl);
    await user.type(budgetEl, '40000');
    const guestsEl = screen.getByLabelText(/guests/i);
    await user.clear(guestsEl);
    await user.type(guestsEl, '50');
    await user.selectOptions(screen.getByLabelText(/venue type/i), 'Conference Room');
    await user.type(screen.getByLabelText(/special notes/i), 'Vegan snacks required');

    await user.click(screen.getByRole('button', { name: /run agent trio planner/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /corporate meetup/i })).toBeInTheDocument();
    });

    // Repeat identical submission -> served from session cache (no extra fetch!)
    await user.click(screen.getByRole('button', { name: /run agent trio planner/i }));
    await waitFor(() => {
      expect(screen.getByText(/session cached/i)).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
