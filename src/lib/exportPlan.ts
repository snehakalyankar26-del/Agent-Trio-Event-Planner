import type { VerifiedPlan } from '../types/event';
import { formatDisplayDate, formatINR } from './format';

/**
 * Formats a VerifiedPlan as structured plain text for clipboard sharing.
 */
export function formatPlanAsText(plan: VerifiedPlan): string {
  const lines: string[] = [];
  lines.push(`AGENT TRIO: VERIFIED EVENT PLAN`);
  lines.push(`========================================`);
  lines.push(`Event: ${plan.input.eventType}`);
  lines.push(`Date: ${formatDisplayDate(plan.input.date)} (${plan.input.date})`);
  lines.push(`Guests: ${plan.input.guests}`);
  lines.push(`Total Budget: ${formatINR(plan.input.budget)}`);
  if (plan.input.venueType) lines.push(`Venue: ${plan.input.venueType}`);
  lines.push(
    `Mode: ${plan.mode === 'live' ? 'Live AI Trio' : 'Deterministic Demo Mode'} (${plan.roundsCompleted} round(s))`,
  );
  lines.push('');

  lines.push('SCHEDULE');
  lines.push('----------------------------------------');
  for (const item of plan.schedule) {
    lines.push(`${item.startTime} - ${item.endTime} | ${item.activity} (${item.owner})`);
  }
  lines.push('');

  lines.push('BUDGET SPLIT');
  lines.push('----------------------------------------');
  for (const item of plan.budgetSplit) {
    lines.push(`${item.category}: ${formatINR(item.amount)} (${item.percentage}%) - ${item.notes}`);
  }
  lines.push('');

  lines.push('CHECKLIST');
  lines.push('----------------------------------------');
  for (const item of plan.checklist) {
    const box = item.completed ? '[x]' : '[ ]';
    lines.push(
      `${box} [${item.priority.toUpperCase()}] T-${item.deadlineDaysBefore}d: ${item.task} (${item.owner})`,
    );
  }
  lines.push('');

  lines.push("RISKS & FIXES (DEVIL'S ADVOCATE LOG)");
  lines.push('----------------------------------------');
  if (plan.risksAndFixes.length === 0) {
    lines.push('No critical or major risks detected.');
  } else {
    for (const entry of plan.risksAndFixes) {
      lines.push(
        `[Round ${entry.round} | ${entry.severity.toUpperCase()}] ${entry.issueTitle} -> Fix: ${entry.fixApplied} (${entry.resolved ? 'Resolved' : 'Advisory'})`,
      );
    }
  }

  return lines.join('\n');
}

/**
 * Lazy-loads jsPDF & jspdf-autotable to generate and download a formatted PDF report.
 */
export async function exportPlanAsPdf(plan: VerifiedPlan): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFontSize(18);
  doc.text('Agent Trio: Verified Event Plan', 40, 46);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${plan.input.eventType} | Date: ${plan.input.date} | Guests: ${plan.input.guests} | Budget: ${formatINR(plan.input.budget)}`,
    40,
    66,
  );
  doc.text(
    `Verified in ${plan.roundsCompleted} round(s) · Mode: ${plan.mode === 'live' ? 'Live AI' : 'Demo Engine'}`,
    40,
    82,
  );

  let yPos = 104;

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Event Schedule', 40, yPos);

  autoTable(doc, {
    startY: yPos + 8,
    head: [['Time', 'Activity', 'Owner', 'Location']],
    body: plan.schedule.map((s) => [
      `${s.startTime} - ${s.endTime}`,
      s.activity,
      s.owner,
      s.location ?? 'Main Venue',
    ]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [79, 70, 229] },
  });

  const afterSchedule =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yPos + 100;
  yPos = afterSchedule + 24;

  doc.setFontSize(13);
  doc.text('2. Budget Split', 40, yPos);

  autoTable(doc, {
    startY: yPos + 8,
    head: [['Category', 'Amount (INR)', 'Share', 'Notes']],
    body: plan.budgetSplit.map((b) => [
      b.category,
      formatINR(b.amount),
      `${b.percentage}%`,
      b.notes,
    ]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [16, 185, 129] },
  });

  const afterBudget =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yPos + 100;
  yPos = afterBudget + 24;

  doc.setFontSize(13);
  doc.text('3. Action Checklist', 40, yPos);

  autoTable(doc, {
    startY: yPos + 8,
    head: [['Status', 'Priority', 'Timeline', 'Task', 'Owner']],
    body: plan.checklist.map((c) => [
      c.completed ? 'Done' : 'Pending',
      c.priority.toUpperCase(),
      `T-${c.deadlineDaysBefore}d`,
      c.task,
      c.owner,
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [51, 65, 85] },
  });

  if (plan.risksAndFixes.length > 0) {
    const afterChecklist =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      yPos + 100;
    yPos = afterChecklist + 24;
    doc.setFontSize(13);
    doc.text("4. Devil's Advocate Risks & Fixes", 40, yPos);

    autoTable(doc, {
      startY: yPos + 8,
      head: [['Round', 'Severity', 'Issue Caught', 'Fix Applied', 'Status']],
      body: plan.risksAndFixes.map((r) => [
        `Round ${r.round}`,
        r.severity.toUpperCase(),
        r.issueTitle,
        r.fixApplied,
        r.resolved ? 'Resolved' : 'Advisory',
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [217, 119, 6] },
    });
  }

  const slug = plan.input.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`agent-trio-${slug}-${plan.input.date}.pdf`);
}
