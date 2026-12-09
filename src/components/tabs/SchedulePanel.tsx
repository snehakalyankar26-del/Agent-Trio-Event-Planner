import type { ScheduleItem } from '../../types/event';

interface SchedulePanelProps {
  schedule: ScheduleItem[];
  isActive: boolean;
}

/**
 * Displays the clash-free event schedule table inside the Schedule tabpanel.
 */
export function SchedulePanel({ schedule, isActive }: SchedulePanelProps) {
  return (
    <div
      id="panel-schedule"
      role="tabpanel"
      aria-labelledby="tab-schedule"
      hidden={!isActive}
      className="print-break-inside-avoid"
    >
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
          <thead className="bg-slate-100 text-xs font-bold uppercase tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th scope="col" className="px-4 py-3">
                Time Slot
              </th>
              <th scope="col" className="px-4 py-3">
                Activity
              </th>
              <th scope="col" className="px-4 py-3">
                Owner
              </th>
              <th scope="col" className="px-4 py-3">
                Location
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
            {schedule.map((slot) => (
              <tr key={slot.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-indigo-800 dark:text-indigo-300">
                  {slot.startTime} – {slot.endTime}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                  {slot.activity}
                </td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{slot.owner}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                  {slot.location ?? 'Main Venue'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
