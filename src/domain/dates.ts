const dayMs = 86_400_000;

function calendarDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function parts(value: string): [number, number, number] {
  return [Number(value.slice(0, 4)), Number(value.slice(5, 7)), Number(value.slice(8, 10))];
}

function canonical(year: number, month: number, day: number): string {
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function toCalendarString(date: Date): string | undefined {
  const year = date.getUTCFullYear();
  if (year < 1 || year > 9999) return undefined;
  return canonical(year, date.getUTCMonth() + 1, date.getUTCDate());
}

export function isCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && toCalendarString(calendarDate(...parts(value))) === value;
}

export function localToday(now = new Date()): string {
  return canonical(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(start: string, days: number): string | undefined {
  const date = calendarDate(...parts(start));
  date.setUTCDate(date.getUTCDate() + days);
  return toCalendarString(date);
}

export function addMonths(start: string, months: number): string | undefined {
  const [year, month, day] = parts(start);
  const lastDay = calendarDate(year, month + months + 1, 0).getUTCDate();
  return toCalendarString(calendarDate(year, month + months, Math.min(day, lastDay)));
}

export function daysUntil(end: string, today: string): number {
  return (calendarDate(...parts(end)).getTime() - calendarDate(...parts(today)).getTime()) / dayMs;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function formatDate(date: string): string {
  return dateFormatter.format(calendarDate(...parts(date)));
}
