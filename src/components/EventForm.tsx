import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, IndianRupee, Loader2, Sparkles, Users } from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { ExampleScenario } from '../lib/examples';
import { formatINR } from '../lib/format';
import {
  type EventFormFieldErrors,
  type EventFormState,
  validateEventFormState,
} from '../lib/formValidation';
import { getTodayIsoDate } from '../lib/schemas';
import { EVENT_TYPES, VENUE_TYPES, type EventInput, type EventType } from '../types/event';
import { DemoScenariosBar } from './DemoScenariosBar';
import { FieldError } from './FieldError';

interface EventFormProps {
  onSubmit: (input: EventInput) => void;
  isLoading: boolean;
  referenceDate?: string;
}

const INPUT_CLASS =
  'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

/**
 * Accessible event configuration form with Zod validation and one-click demo scenarios.
 */
export function EventForm({ onSubmit, isLoading, referenceDate }: EventFormProps) {
  const minDate = referenceDate ?? getTodayIsoDate();

  const [form, setForm] = useState<EventFormState>({
    eventType: 'College Fest',
    date: minDate,
    budget: '50000',
    guests: '100',
    venueType: '',
    startTime: '09:00',
    specialNotes: '',
  });
  const [touched, setTouched] = useState<Partial<Record<keyof EventFormState, boolean>>>({});
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [errors, setErrors] = useState<EventFormFieldErrors>({});

  const debouncedForm = useDebouncedValue(form, 200);

  useEffect(() => {
    if (!submittedOnce && Object.keys(touched).length === 0) return;
    setErrors(validateEventFormState(debouncedForm, referenceDate).errors);
  }, [debouncedForm, referenceDate, submittedOnce, touched]);

  const handleFieldChange = <K extends keyof EventFormState>(
    field: K,
    value: EventFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedOnce(true);
    const result = validateEventFormState(form, referenceDate);
    setErrors(result.errors);
    if (result.valid && result.data) {
      onSubmit(result.data);
    }
  };

  const handleExampleClick = (scenario: ExampleScenario) => {
    const input = scenario.buildInput(referenceDate);
    setForm({
      eventType: input.eventType,
      date: input.date,
      budget: String(input.budget),
      guests: String(input.guests),
      venueType: input.venueType ?? '',
      startTime: input.startTime ?? '09:00',
      specialNotes: input.specialNotes ?? '',
    });
    setErrors({});
    setSubmittedOnce(true);
    onSubmit(input);
  };

  const numericBudget = Number(form.budget);
  const numericGuests = Number(form.guests);
  const perGuestPreview =
    Number.isFinite(numericBudget) && numericBudget > 0 && numericGuests >= 1
      ? Math.round(numericBudget / numericGuests)
      : null;

  const getFieldError = (field: keyof EventFormState) =>
    submittedOnce || touched[field] ? errors[field] : undefined;

  return (
    <section
      aria-labelledby="event-form-heading"
      className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-5">
        <h2
          id="event-form-heading"
          className="text-lg font-bold text-slate-900 dark:text-slate-100"
        >
          Plan Your Event
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Enter event details or try a one-click demo scenario below.
        </p>
      </div>

      <DemoScenariosBar disabled={isLoading} onSelectScenario={handleExampleClick} />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="eventType"
            className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Event Type{' '}
            <span aria-hidden="true" className="text-rose-700 dark:text-rose-400">
              *
            </span>
          </label>
          <select
            id="eventType"
            name="eventType"
            required
            aria-required="true"
            aria-invalid={Boolean(getFieldError('eventType'))}
            aria-describedby={getFieldError('eventType') ? 'eventType-error' : undefined}
            value={form.eventType}
            onChange={(e) => {
              handleFieldChange('eventType', e.target.value as EventType);
            }}
            className={INPUT_CLASS}
          >
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <FieldError id="eventType-error" message={getFieldError('eventType')} />
        </div>

        <div>
          <label
            htmlFor="eventDate"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            <Calendar className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            Event Date{' '}
            <span aria-hidden="true" className="text-rose-700 dark:text-rose-400">
              *
            </span>
          </label>
          <input
            id="eventDate"
            name="date"
            type="date"
            min={minDate}
            required
            aria-required="true"
            aria-invalid={Boolean(getFieldError('date'))}
            aria-describedby={getFieldError('date') ? 'date-error' : 'date-hint'}
            value={form.date}
            onChange={(e) => {
              handleFieldChange('date', e.target.value);
            }}
            className={INPUT_CLASS}
          />
          <p id="date-hint" className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Must be today ({minDate}) or later.
          </p>
          <FieldError id="date-error" message={getFieldError('date')} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="budget"
              className="mb-1.5 flex items-center gap-1 text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              <IndianRupee
                className="h-4 w-4 text-slate-600 dark:text-slate-300"
                aria-hidden="true"
              />
              Total Budget (₹ INR){' '}
              <span aria-hidden="true" className="text-rose-700 dark:text-rose-400">
                *
              </span>
            </label>
            <input
              id="budget"
              name="budget"
              type="number"
              inputMode="numeric"
              min={1}
              step="1"
              required
              aria-required="true"
              aria-invalid={Boolean(getFieldError('budget'))}
              aria-describedby={getFieldError('budget') ? 'budget-error' : 'budget-hint'}
              value={form.budget}
              onChange={(e) => {
                handleFieldChange('budget', e.target.value);
              }}
              className={INPUT_CLASS}
            />
            <p id="budget-hint" className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {Number.isFinite(numericBudget) && numericBudget > 0
                ? `${formatINR(numericBudget)}${perGuestPreview !== null ? ` (~${formatINR(perGuestPreview)}/guest)` : ''}`
                : 'Enter amount > ₹0'}
            </p>
            <FieldError id="budget-error" message={getFieldError('budget')} />
          </div>

          <div>
            <label
              htmlFor="guests"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              <Users className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
              Guests (1–10,000){' '}
              <span aria-hidden="true" className="text-rose-700 dark:text-rose-400">
                *
              </span>
            </label>
            <input
              id="guests"
              name="guests"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              step={1}
              required
              aria-required="true"
              aria-invalid={Boolean(getFieldError('guests'))}
              aria-describedby={getFieldError('guests') ? 'guests-error' : undefined}
              value={form.guests}
              onChange={(e) => {
                handleFieldChange('guests', e.target.value);
              }}
              className={INPUT_CLASS}
            />
            <FieldError id="guests-error" message={getFieldError('guests')} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="venueType"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Venue Type (Optional)
            </label>
            <select
              id="venueType"
              name="venueType"
              aria-invalid={Boolean(getFieldError('venueType'))}
              aria-describedby={getFieldError('venueType') ? 'venueType-error' : undefined}
              value={form.venueType}
              onChange={(e) => {
                handleFieldChange('venueType', e.target.value);
              }}
              className={INPUT_CLASS}
            >
              <option value="">Any / Auto-recommend</option>
              {VENUE_TYPES.map((venue) => (
                <option key={venue} value={venue}>
                  {venue}
                </option>
              ))}
            </select>
            <FieldError id="venueType-error" message={getFieldError('venueType')} />
          </div>

          <div>
            <label
              htmlFor="startTime"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Start Time (Optional)
            </label>
            <input
              id="startTime"
              name="startTime"
              type="time"
              aria-invalid={Boolean(getFieldError('startTime'))}
              aria-describedby={getFieldError('startTime') ? 'startTime-error' : undefined}
              value={form.startTime}
              onChange={(e) => {
                handleFieldChange('startTime', e.target.value);
              }}
              className={INPUT_CLASS}
            />
            <FieldError id="startTime-error" message={getFieldError('startTime')} />
          </div>
        </div>

        <div>
          <label
            htmlFor="specialNotes"
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Special Notes (Optional)
          </label>
          <textarea
            id="specialNotes"
            name="specialNotes"
            rows={2}
            maxLength={500}
            placeholder="Dietary requirements, themes, accessibility needs, AV equipment..."
            aria-invalid={Boolean(getFieldError('specialNotes'))}
            aria-describedby={getFieldError('specialNotes') ? 'specialNotes-error' : 'notes-count'}
            value={form.specialNotes}
            onChange={(e) => {
              handleFieldChange('specialNotes', e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div
            id="notes-count"
            className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400"
          >
            {form.specialNotes.length}/500
          </div>
          <FieldError id="specialNotes-error" message={getFieldError('specialNotes')} />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Agents Collaborating...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Run Agent Trio Planner
            </>
          )}
        </button>
      </form>
    </section>
  );
}
