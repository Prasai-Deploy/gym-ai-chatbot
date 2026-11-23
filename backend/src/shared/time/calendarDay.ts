import { ValidationError } from '../../errors/AppError';

export function calendarDayWindow(date: string, timezone = 'UTC') {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    throw new ValidationError('Use a valid date in YYYY-MM-DD format');
  }
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    throw new ValidationError('Use a valid IANA timezone');
  }
  const dayAt = (time: number) => {
    const parts = formatter.formatToParts(time);
    return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-');
  };
  const boundary = (target: string) => {
    const nominal = Date.parse(target);
    let low = nominal - 48 * 3_600_000,
      high = nominal + 48 * 3_600_000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (dayAt(middle) < target) low = middle;
      else high = middle;
    }
    return high;
  };
  const start = boundary(date);
  if (dayAt(start) !== date)
    throw new ValidationError('This calendar date does not exist in the selected timezone');
  const next = new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
  return { start: new Date(start).toISOString(), end: new Date(boundary(next)).toISOString() };
}

export function calendarDate(timezone = 'UTC', now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-');
  } catch {
    throw new ValidationError('Use a valid IANA timezone');
  }
}
