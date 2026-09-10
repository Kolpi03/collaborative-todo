import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, isPast, isToday, isTomorrow } from 'date-fns';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Turns an enum like IN_PROGRESS into "In progress". */
export function humanize(value: string): string {
  const spaced = value.replace(/_/g, ' ').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return format(new Date(value), 'd MMM yyyy');
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return format(new Date(value), "d MMM yyyy 'at' HH:mm");
}

export function relativeTime(value: string | Date): string {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

/** Human phrasing for due dates, with the overdue flag the UI colours on. */
export function describeDueDate(value: string | null | undefined): {
  label: string;
  overdue: boolean;
  soon: boolean;
} {
  if (!value) return { label: 'No due date', overdue: false, soon: false };

  const date = new Date(value);
  if (isToday(date)) return { label: 'Due today', overdue: false, soon: true };
  if (isTomorrow(date)) return { label: 'Due tomorrow', overdue: false, soon: true };
  if (isPast(date)) return { label: `Overdue — ${formatDate(date)}`, overdue: true, soon: false };

  return { label: `Due ${formatDate(date)}`, overdue: false, soon: false };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Debounces a value so the search box does not fire a request per keystroke. */
export function toQueryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    if (Array.isArray(value)) {
      if (value.length > 0) search.set(key, value.join(','));
      return;
    }
    search.set(key, String(value));
  });
  return search.toString();
}
