import { formatDistanceToNow, format, isPast, isToday, isTomorrow } from 'date-fns';

export function timeAgo(dateInput) {
  if (!dateInput) return '';
  try {
    return formatDistanceToNow(new Date(dateInput), { addSuffix: true });
  } catch {
    return '';
  }
}

export function formatDate(dateInput, pattern = 'MMM d, yyyy') {
  if (!dateInput) return 'No deadline';
  try {
    return format(new Date(dateInput), pattern);
  } catch {
    return '';
  }
}

export function formatDeadlineLabel(dateInput) {
  if (!dateInput) return 'No deadline';
  const d = new Date(dateInput);
  if (isToday(d)) return 'Due today';
  if (isTomorrow(d)) return 'Due tomorrow';
  if (isPast(d)) return `Overdue · ${format(d, 'MMM d')}`;
  return format(d, 'MMM d, yyyy');
}

export function formatFileSize(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val < 10 && idx > 0 ? 1 : 0)} ${units[idx]}`;
}

export function getInitials(name = '?') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';
}

const AVATAR_PALETTE = [
  '#0f766e',
  '#0369a1',
  '#b45309',
  '#475569',
  '#be123c',
  '#15803d',
  '#0e7490',
  '#9a3412',
];

export function colorFromString(value = '') {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

export const STATUS_META = {
  planning: { label: 'Planning', className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  active: { label: 'Active', className: 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300' },
  on_hold: { label: 'On Hold', className: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  archived: { label: 'Archived', className: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400' },
};

export const PRIORITY_META = {
  low: { label: 'Low', className: 'text-slate-500 dark:text-slate-400' },
  medium: { label: 'Medium', className: 'text-sky-700 dark:text-sky-400' },
  high: { label: 'High', className: 'text-amber-700 dark:text-amber-400' },
  critical: { label: 'Critical', className: 'text-rose-700 dark:text-rose-400' },
};

export const ROLE_META = {
  owner: { label: 'Owner', className: 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300' },
  admin: { label: 'Admin', className: 'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300' },
  member: { label: 'Member', className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  viewer: { label: 'Viewer', className: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400' },
};
