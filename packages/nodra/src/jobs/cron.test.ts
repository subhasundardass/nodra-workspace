import { describe, expect, it } from 'vitest';
import { CronParseError, CronParser, isCronTimeMatch, parseCronExpression } from './cron';

describe('cron parser', () => {
  it('accepts wildcards, lists, ranges and steps', () => {
    expect(() => parseCronExpression('*/5 8-17 1,15 * 1-5')).not.toThrow();
  });

  it('rejects malformed numeric values and malformed lists', () => {
    for (const expression of ['1x * * * *', '1,,2 * * * *', '*/0 * * * *', '60 * * * *', '1-99 * * * *', '1/2/3 * * * *']) {
      expect(() => parseCronExpression(expression)).toThrow(CronParseError);
    }
  });

  it('uses cron OR semantics when both day fields are restricted', () => {
    const cron = new CronParser('0 0 1 * 1');
    // 2026-06-08 is Monday, but not the first day of the month.
    expect(cron.matches(new Date(2026, 5, 8, 0, 0))).toBe(true);
    expect(cron.matches(new Date(2026, 5, 2, 0, 0))).toBe(false);
  });

  it('uses the first valid day when stepping through day-of-month', () => {
    const cron = new CronParser('0 0 */2 * *');
    expect(cron.matches(new Date(2026, 5, 1, 0, 0))).toBe(true);
    expect(cron.matches(new Date(2026, 5, 2, 0, 0))).toBe(false);
  });

  it('supports timezone matching and rejects invalid timezones', () => {
    const schedule = parseCronExpression('30 9 * * *');
    expect(isCronTimeMatch(schedule, new Date('2026-06-01T04:00:00.000Z'), 'Asia/Kolkata')).toBe(true);
    expect(() => new CronParser('* * * * *').getNextExecution(new Date(), 'Not/AZone')).toThrow(CronParseError);
  });

  it('returns the next matching minute', () => {
    const next = new CronParser('*/15 * * * *').getNextExecution(new Date(2026, 0, 1, 10, 1, 30));
    expect(next.getMinutes()).toBe(15);
    expect(next.getSeconds()).toBe(0);
  });
});
