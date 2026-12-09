import type { EventInput } from '../types/event';
import { getTodayIsoDate } from './schemas';

export interface ExampleScenario {
  id: string;
  label: string;
  badge: string;
  summary: string;
  buildInput: (referenceDate?: string) => EventInput;
}

function addDaysToIsoDate(days: number, referenceDate?: string): string {
  const baseStr = referenceDate ?? getTodayIsoDate();
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

export const EXAMPLE_SCENARIOS: ExampleScenario[] = [
  {
    id: 'college-fest',
    label: 'College Tech Fest',
    badge: '500 guests · ₹2,00,000',
    summary: 'Full-day campus tech & cultural fest with stage AV, meals, and crowd safety.',
    buildInput: (referenceDate?: string) => ({
      eventType: 'College Fest',
      date: addDaysToIsoDate(21, referenceDate),
      budget: 200000,
      guests: 500,
      venueType: 'Campus Ground / Open Air',
      startTime: '09:00',
      specialNotes: 'Keynote session, coding sprint, food court, and evening cultural showcase.',
    }),
  },
  {
    id: 'birthday-party',
    label: 'Birthday Party',
    badge: '25 guests · ₹15,000',
    summary: 'Intimate evening celebration with custom cake, games, and themed decor.',
    buildInput: (referenceDate?: string) => ({
      eventType: 'Birthday Party',
      date: addDaysToIsoDate(10, referenceDate),
      budget: 15000,
      guests: 25,
      venueType: 'Backyard / Private Terrace',
      startTime: '18:00',
      specialNotes: 'Vegetarian dinner menu, nut-free birthday cake, and Polaroid photo corner.',
    }),
  },
  {
    id: 'ai-workshop',
    label: 'AI Hands-On Workshop',
    badge: '60 guests · ₹30,000',
    summary: 'Interactive technical workshop with Wi-Fi checks, kits, and working lunch.',
    buildInput: (referenceDate?: string) => ({
      eventType: 'Workshop',
      date: addDaysToIsoDate(14, referenceDate),
      budget: 30000,
      guests: 60,
      venueType: 'Indoor Auditorium',
      startTime: '10:00',
      specialNotes:
        'Bring-your-own-laptop lab requiring power strips, high-speed Wi-Fi, and lunch boxes.',
    }),
  },
];
