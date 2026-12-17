/**
 * Small five-field cron parser.
 */

import type { CronSchedule } from './types';

export class CronParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CronParseError';
  }
}

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 6 },
] as const;

type FieldRange = (typeof FIELDS)[number];

function parseField(field: string, range: FieldRange): void {
  if (!field) throw new CronParseError(`Invalid ${range.name}: empty field`);

  for (const part of field.split(',')) {
    if (!part) throw new CronParseError(`Invalid ${range.name}: ${field}`);

    const [base, stepText, ...extra] = part.split('/');
    if (extra.length > 0 || !base || (stepText !== undefined && !/^\d+$/.test(stepText))) {
      throw new CronParseError(`Invalid ${range.name} step: ${part}`);
    }

    if (stepText !== undefined) {
      const step = Number(stepText);
      if (!Number.isSafeInteger(step) || step < 1 || step > range.max - range.min + 1) {
        throw new CronParseError(`Invalid ${range.name} step: ${stepText}`);
      }
    }

    if (base === '*') continue;

    const values = base.split('-');
    if (values.length > 2 || values.some((value) => !/^\d+$/.test(value))) {
      throw new CronParseError(`Invalid ${range.name} value: ${base}`);
    }

    const start = Number(values[0]);
    const end = values.length === 2 ? Number(values[1]) : start;
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < range.min ||
      end > range.max ||
      start > end
    ) {
      throw new CronParseError(`Invalid ${range.name} range: ${base}`);
    }
  }
}

export function parseCronExpression(expression: string): CronSchedule {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5 || parts.some((part) => !part)) {
    throw new CronParseError('Invalid cron expression: expected 5 fields');
  }

  parts.forEach((part, index) => parseField(part, FIELDS[index]!));
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  return { minute: minute!, hour: hour!, dayOfMonth: dayOfMonth!, month: month!, dayOfWeek: dayOfWeek! };
}

function matchesField(field: string, value: number, min: number, max: number): boolean {
  return field.split(',').some((part) => {
    const [base, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    let start: number;
    let end: number;

    if (base === '*') {
      start = min;
      end = max;
    } else if (base!.includes('-')) {
      const values = base!.split('-').map(Number);
      start = values[0]!;
      end = values[1]!;
    } else {
      start = Number(base);
      end = stepText === undefined ? start : 59;
    }

    return value >= start && value <= end && (value - start) % step === 0;
  });
}

function dateParts(date: Date, timezone?: string): { minute: number; hour: number; day: number; month: number; weekday: number } {
  if (!timezone) {
    return {
      minute: date.getMinutes(),
      hour: date.getHours(),
      day: date.getDate(),
      month: date.getMonth() + 1,
      weekday: date.getDay(),
    };
  }

  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      minute: 'numeric',
      hour: 'numeric',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      weekday: 'short',
      hourCycle: 'h23',
    }).formatToParts(date);
  } catch {
    throw new CronParseError(`Invalid timezone: ${timezone}`);
  }
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday') || '');
  return {
    minute: Number(get('minute')),
    hour: Number(get('hour')),
    day: Number(get('day')),
    month: Number(get('month')),
    weekday,
  };
}

export function isCronTimeMatch(cron: CronSchedule, date: Date, timezone?: string): boolean {
  const values = dateParts(date, timezone);
  const dayOfMonthMatches = matchesField(cron.dayOfMonth, values.day, 1, 31);
  const dayOfWeekMatches = matchesField(cron.dayOfWeek, values.weekday, 0, 6);
  const dayMatches =
    cron.dayOfMonth === '*' ? dayOfWeekMatches :
    cron.dayOfWeek === '*' ? dayOfMonthMatches :
    dayOfMonthMatches || dayOfWeekMatches;

  return (
    matchesField(cron.minute, values.minute, 0, 59) &&
    matchesField(cron.hour, values.hour, 0, 23) &&
    dayMatches &&
    matchesField(cron.month, values.month, 1, 12)
  );
}

export class CronParser {
  private schedule: CronSchedule;

  constructor(expression: string) {
    this.schedule = parseCronExpression(expression);
  }

  matches(date: Date, timezone?: string): boolean {
    return isCronTimeMatch(this.schedule, date, timezone);
  }

  getNextExecution(after: Date = new Date(), timezone?: string): Date {
    if (Number.isNaN(after.getTime())) throw new CronParseError('Invalid starting date');
    const next = new Date(after.getTime());
    next.setSeconds(0, 0);
    next.setMinutes(next.getMinutes() + 1);

    const maxIterations = 8 * 366 * 24 * 60;
    for (let i = 0; i < maxIterations; i++) {
      if (this.matches(next, timezone)) return next;
      next.setMinutes(next.getMinutes() + 1);
    }
    throw new CronParseError('Could not find next execution time within eight years');
  }

  getSchedule(): CronSchedule {
    return { ...this.schedule };
  }
}
