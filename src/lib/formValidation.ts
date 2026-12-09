import type { EventInput, EventType } from '../types/event';
import { createEventInputSchema, extractZodFieldErrors } from './schemas';

export interface EventFormState {
  eventType: EventType;
  date: string;
  budget: string;
  guests: string;
  venueType: string;
  startTime: string;
  specialNotes: string;
}

export type EventFormFieldErrors = Partial<Record<keyof EventFormState, string>>;

/**
 * Validates raw form string state against the EventInput Zod schema.
 */
export function validateEventFormState(
  state: EventFormState,
  referenceDate?: string,
): {
  valid: boolean;
  data?: EventInput;
  errors: EventFormFieldErrors;
} {
  const schema = createEventInputSchema(referenceDate);
  const parsed = schema.safeParse({
    eventType: state.eventType,
    date: state.date,
    budget: state.budget === '' ? undefined : Number(state.budget),
    guests: state.guests === '' ? undefined : Number(state.guests),
    venueType: state.venueType,
    startTime: state.startTime,
    specialNotes: state.specialNotes,
  });

  if (parsed.success) {
    return {
      valid: true,
      data: {
        eventType: parsed.data.eventType,
        date: parsed.data.date,
        budget: parsed.data.budget,
        guests: parsed.data.guests,
        venueType: parsed.data.venueType || undefined,
        startTime: parsed.data.startTime || undefined,
        specialNotes: parsed.data.specialNotes || undefined,
      },
      errors: {},
    };
  }

  const flattened = extractZodFieldErrors(parsed.error);
  const errors: EventFormFieldErrors = {};
  for (const key of Object.keys(flattened) as Array<keyof EventFormState>) {
    const firstMsg = flattened[key]?.[0];
    if (firstMsg) errors[key] = firstMsg;
  }
  return { valid: false, errors };
}
