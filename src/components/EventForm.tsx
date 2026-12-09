import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, IndianRupee, Loader2, Play, Sparkles, Users } from 'lucide-react';
import { EXAMPLE_SCENARIOS, type ExampleScenario } from '../lib/examples';
import { formatINR } from '../lib/format';
import { createEventInputSchema, extractZodFieldErrors, getTodayIsoDate } from '../lib/schemas';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { EVENT_TYPES, VENUE_TYPES, type EventInput, type EventType } from '../types/event';

interface EventFormProps {
  onSubmit: (input: EventInput) => void;
  isLoading: boolean;
  referenceDate?: string;
}

interface FormState {
  eventType: EventType;
  date: string;
  budget: string;
  guests: string;
  venueType: string;
  startTime: string;
  specialNotes: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

function validateFormState(
  state: FormState,
  referenceDate?: string,
): {
  valid: boolean;
  data?: EventInput;
  errors: FieldErrors;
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
  const errors: FieldErrors = {};
  for (const key of Object.keys(flattened) as Array<keyof FormState>) {
    const firstMsg = flattened[key]?.[0];
    if (firstMsg) errors[key] = firstMsg;
  }
  return { valid: false, errors };
}

export function EventForm({ onSubmit, isLoading, referenceDate }: EventFormProps) {
  const minDate = referenceDate ?? getTodayIsoDate();

  const [form, setForm] = useState<FormState>({
    eventType: 'College Fest',
    date: minDate,
    budget: '50000',
    guests: '100',
    venueType: '',
    startTime: '09:00',
    specialNotes: '',
  });
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const debouncedForm = useDebouncedValue(form, 200);

  useEffect(() => {
    if (!submittedOnce && Object.keys(touched).length === 0) return;
    const result = validateFormState(debouncedForm, referenceDate);
    setErrors(result.errors);
  }, [debouncedForm, referenceDate, submittedOnce, touched]);

  const handleFieldChange = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedOnce(true);
    const result = validateFormState(form, referenceDate);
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

  const showError = (field: keyof FormState) =>
    Boolean((submittedOnce || touched[field]) && errors[field]);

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

      {/* 3 One-Click Example Scenarios */}
      <div className="mb-6" role="group" aria-label="Quick example scenarios">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Sparkles
            className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400"
            aria-hidden="true"
          />
          One-Click Demo Scenarios
        </p>
        <div className="grid grid-cols-1 gap-2">
          {EXAMPLE_SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              disabled={isLoading}
              onClick={() => {
                handleExampleClick(scenario);
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-100/80 disabled:cursor-not-allowed disabled:opacity-60 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/80"
            >
              <div>
                <div className="text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                  {scenario.label}
                </div>
                <div className="text-xs text-indigo-800 dark:text-indigo-300">{scenario.badge}</div>
              </div>
              <Play
                className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-300"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Event Type */}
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
            aria-invalid={showError('eventType')}
            aria-describedby={showError('eventType') ? 'eventType-error' : undefined}
            value={form.eventType}
            onChange={(e) => {
              handleFieldChange('eventType', e.target.value as EventType);
            }}
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          {showError('eventType') && (
            <p
              id="eventType-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errors.eventType}
            </p>
          )}
        </div>

        {/* Date */}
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
            aria-invalid={showError('date')}
            aria-describedby={showError('date') ? 'date-error' : 'date-hint'}
            value={form.date}
            onChange={(e) => {
              handleFieldChange('date', e.target.value);
            }}
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <p id="date-hint" className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Must be today ({minDate}) or later.
          </p>
          {showError('date') && (
            <p
              id="date-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errors.date}
            </p>
          )}
        </div>

        {/* Budget & Guests */}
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
              aria-invalid={showError('budget')}
              aria-describedby={showError('budget') ? 'budget-error' : 'budget-hint'}
              value={form.budget}
              onChange={(e) => {
                handleFieldChange('budget', e.target.value);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <p id="budget-hint" className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {Number.isFinite(numericBudget) && numericBudget > 0
                ? `${formatINR(numericBudget)}${perGuestPreview !== null ? ` (~${formatINR(perGuestPreview)}/guest)` : ''}`
                : 'Enter amount > ₹0'}
            </p>
            {showError('budget') && (
              <p
                id="budget-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errors.budget}
              </p>
            )}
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
              aria-invalid={showError('guests')}
              aria-describedby={showError('guests') ? 'guests-error' : undefined}
              value={form.guests}
              onChange={(e) => {
                handleFieldChange('guests', e.target.value);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {showError('guests') && (
              <p
                id="guests-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errors.guests}
              </p>
            )}
          </div>
        </div>

        {/* Optional Fields */}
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
              aria-invalid={showError('venueType')}
              aria-describedby={showError('venueType') ? 'venueType-error' : undefined}
              value={form.venueType}
              onChange={(e) => {
                handleFieldChange('venueType', e.target.value);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Any / Auto-recommend</option>
              {VENUE_TYPES.map((venue) => (
                <option key={venue} value={venue}>
                  {venue}
                </option>
              ))}
            </select>
            {showError('venueType') && (
              <p
                id="venueType-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errors.venueType}
              </p>
            )}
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
              aria-invalid={showError('startTime')}
              aria-describedby={showError('startTime') ? 'startTime-error' : undefined}
              value={form.startTime}
              onChange={(e) => {
                handleFieldChange('startTime', e.target.value);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {showError('startTime') && (
              <p
                id="startTime-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errors.startTime}
              </p>
            )}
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
            aria-invalid={showError('specialNotes')}
            aria-describedby={showError('specialNotes') ? 'specialNotes-error' : 'notes-count'}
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
          {showError('specialNotes') && (
            <p
              id="specialNotes-error"
              role="alert"
              className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errors.specialNotes}
            </p>
          )}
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
