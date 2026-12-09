import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import type { Severity } from '../../types/event';

interface SeverityBadgeProps {
  severity: Severity;
}

const SEVERITY_STYLES: Record<
  Severity,
  { label: string; className: string; icon: typeof AlertCircle }
> = {
  critical: {
    label: 'CRITICAL',
    icon: AlertCircle,
    className: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  },
  major: {
    label: 'MAJOR',
    icon: AlertTriangle,
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  },
  minor: {
    label: 'MINOR',
    icon: Info,
    className: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  },
};

/**
 * Renders an accessible severity pill combining color, icon, and explicit label.
 */
export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const { label, className, icon: Icon } = SEVERITY_STYLES[severity];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
