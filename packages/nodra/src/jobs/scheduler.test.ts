import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from './scheduler';
import type { JobQueue } from './types';

function makeQueue(): JobQueue {
  return {
    enqueue: vi.fn(),
    dequeue: vi.fn(),
    complete: vi.fn(),
    fail: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    getJob: vi.fn(),
    getJobsByStatus: vi.fn(),
    cleanup: vi.fn(),
    close: vi.fn(),
  } as unknown as JobQueue;
}

describe('JobScheduler', () => {
  afterEach(() => vi.useRealTimers());

  it('does not schedule disabled jobs', () => {
    vi.useFakeTimers();
    const scheduler = new JobScheduler(makeQueue());
    scheduler.registerJob({ name: 'disabled', cron: '* * * * *', jobType: 'x', enabled: false });
    scheduler.start();
    expect(vi.getTimerCount()).toBe(0);
    scheduler.stop();
  });

  it('replaces an existing timer when a job is registered again', () => {
    vi.useFakeTimers();
    const scheduler = new JobScheduler(makeQueue());
    scheduler.registerJob({ name: 'daily', cron: '* * * * *', jobType: 'first', enabled: true });
    scheduler.start();
    expect(vi.getTimerCount()).toBe(1);
    scheduler.registerJob({ name: 'daily', cron: '*/2 * * * *', jobType: 'second', enabled: true });
    expect(vi.getTimerCount()).toBe(1);
    expect(scheduler.getJobs()[0]?.jobType).toBe('second');
    scheduler.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('validates the configured timezone during registration', () => {
    const scheduler = new JobScheduler(makeQueue());
    expect(() => scheduler.registerJob({
      name: 'bad-zone', cron: '* * * * *', jobType: 'x', enabled: false, timezone: 'Not/AZone',
    })).toThrow();
  });
});
