import { z } from 'zod';
import { EVENT_TYPES } from '../types/event';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Returns today's date in YYYY-MM-DD format using local calendar date.
 */
export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Strips control characters and neutralizes prompt-injection delimiter tags.
 */
export function sanitizeUserText(value: string): string {
  // Remove ASCII control characters except standard space
  const withoutControls = Array.from(value)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  return withoutControls
    .replace(/<\/?(?:user_input|system|assistant|prompt|instruction)[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the EventInput Zod schema against a reference today date (testable).
 */
export function createEventInputSchema(referenceDate?: string) {
  const today = referenceDate ?? getTodayIsoDate();

  return z.object({
    eventType: z.enum(EVENT_TYPES, {
      error: 'Please select a valid event type.',
    }),
    date: z
      .string({ error: 'Event date is required.' })
      .regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format.')
      .refine((val) => {
        const parsed = new Date(`${val}T00:00:00`);
        if (Number.isNaN(parsed.getTime())) return false;
        const [y, m, d] = val.split('-').map(Number);
        return parsed.getFullYear() === y && parsed.getMonth() + 1 === m && parsed.getDate() === d;
      }, 'Please enter a valid calendar date.')
      .refine((val) => val >= today, `Event date must be today (${today}) or later.`),
    budget: z.coerce
      .number({ error: 'Total budget must be a valid number.' })
      .gt(0, 'Budget must be greater than ₹0.')
      .max(1_000_000_000, 'Budget cannot exceed ₹1,00,00,00,000.'),
    guests: z.coerce
      .number({ error: 'Guest count must be a whole number.' })
      .int('Number of guests must be a whole number.')
      .min(1, 'At least 1 guest is required.')
      .max(10_000, 'Maximum supported guest count is 10,000.'),
    venueType: z
      .string()
      .max(100, 'Venue type must be 100 characters or fewer.')
      .transform(sanitizeUserText)
      .optional()
      .or(z.literal('')),
    startTime: z
      .string()
      .regex(TIME_REGEX, 'Start time must be in 24-hour HH:MM format (e.g., 09:00).')
      .optional()
      .or(z.literal('')),
    specialNotes: z
      .string()
      .max(500, 'Special notes must be 500 characters or fewer.')
      .transform(sanitizeUserText)
      .optional()
      .or(z.literal('')),
  });
}

export const eventInputSchema = createEventInputSchema();

export const mastermindStepSchema = z.object({
  id: z.string().min(1).max(60),
  order: z.number().int().min(1).max(8),
  title: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  description: z.string().min(4).max(400),
  maxBudgetSharePct: z.number().min(0).max(100),
  maxBudgetAmount: z.number().min(0),
  timeWindow: z.string().min(2).max(80),
  canRunInParallel: z.boolean(),
  dependsOn: z.array(z.string().min(1).max(60)).max(8),
});

export const mastermindPlanSchema = z.object({
  summary: z.string().min(5).max(600),
  steps: z.array(mastermindStepSchema).min(5).max(8),
});

export const scheduleItemSchema = z
  .object({
    id: z.string().min(1).max(80),
    stepId: z.string().min(1).max(60),
    startTime: z.string().regex(TIME_REGEX, 'Invalid startTime HH:MM'),
    endTime: z.string().regex(TIME_REGEX, 'Invalid endTime HH:MM'),
    activity: z.string().min(2).max(200),
    owner: z.string().min(2).max(100),
    location: z.string().max(120).optional(),
  })
  .refine((item) => item.startTime < item.endTime, {
    error: 'Schedule item endTime must be after startTime.',
  });

export const budgetItemSchema = z.object({
  stepId: z.string().min(1).max(60),
  category: z.string().min(2).max(100),
  amount: z.number().min(0),
  percentage: z.number().min(0).max(100),
  notes: z.string().min(1).max(300),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1).max(80),
  stepId: z.string().min(1).max(60),
  task: z.string().min(2).max(250),
  deadlineDaysBefore: z.number().int().min(0).max(365),
  priority: z.enum(['high', 'medium', 'low']),
  owner: z.string().min(2).max(100),
  completed: z.boolean().default(false),
});

export const workhorseStepOutputSchema = z.object({
  stepId: z.string().min(1).max(60),
  scheduleItems: z.array(scheduleItemSchema).max(12),
  budgetItems: z.array(budgetItemSchema).min(1).max(8),
  checklistItems: z.array(checklistItemSchema).min(1).max(12),
});

export const auditIssueSchema = z.object({
  id: z.string().min(1).max(80),
  severity: z.enum(['critical', 'major', 'minor']),
  category: z.enum(['budget', 'timing', 'essentials', 'capacity', 'deadline']),
  stepId: z.string().min(1).max(60),
  title: z.string().min(3).max(150),
  description: z.string().min(5).max(400),
  recommendation: z.string().min(5).max(400),
});

export const devilsAdvocateAuditSchema = z.object({
  approved: z.boolean(),
  overallRiskScore: z.number().min(0).max(100),
  summary: z.string().min(5).max(600),
  issues: z.array(auditIssueSchema).max(20),
});

/**
 * Maps a ZodError into a flat field-name -> first-error-message dictionary.
 */
export function extractZodFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }
  return fieldErrors;
}
