interface FieldErrorProps {
  id: string;
  message?: string;
}

/**
 * Accessible inline form validation alert message linked via aria-describedby.
 */
export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
      {message}
    </p>
  );
}
