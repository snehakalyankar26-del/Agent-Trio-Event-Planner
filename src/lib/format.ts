import type { EventInput } from '../types/event';

/**
 * Formats an amount in INR (₹) using the Indian numbering system.
 */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/**
 * Formats a YYYY-MM-DD date string into a readable date.
 */
export function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/**
 * Converts HH:MM to minutes since midnight.
 */
export function timeToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Converts minutes since midnight (clamped to 00:00..23:59) to HH:MM.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Computes a deterministic short hash key for an EventInput (for session caching).
 */
export function hashEventInput(input: EventInput): string {
  const normalized = JSON.stringify({
    eventType: input.eventType,
    date: input.date,
    budget: input.budget,
    guests: input.guests,
    venueType: (input.venueType ?? '').trim().toLowerCase(),
    startTime: (input.startTime ?? '09:00').trim(),
    specialNotes: (input.specialNotes ?? '').trim().toLowerCase(),
  });
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash + normalized.charCodeAt(i)) >>> 0;
  }
  return `evt-${hash.toString(16)}`;
}
