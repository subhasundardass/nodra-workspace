import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobWorker } from './worker';
import type { Job, JobQueue } from './types';

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 'job-1', type: 'work', data: {}, status: 'active', priority: 'normal',
    attempts: 1, max_attempts: 2, created_at: new Date(), scheduled_at: new Date(), timeout: 10,
    ...overrides,
  };
}

function makeQueue(job: Job): JobQueue {
  return {
    enqueue: vi.fn(),
    dequeue: vi.fn().mockResolvedValueOnce(job).mockResolvedValue(null),
    complete: vi.fn().mockResolvedValue(undefined),
    fail: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn(),
    getJob: vi.fn(),
    getJobsByStatus: vi.fn(),
    cleanup: vi.fn(),
    close: vi.fn(),
  } as unknown as JobQueue;
}

describe('JobWorker', () => {
  afterEach(() => vi.useRealTimers());

  it('rejects invalid concurrency', () => {
    expect(() => new JobWorker({ queue: makeQueue(makeJob()), concurrency: 0 })).toThrow();
  });

  it('aborts the handler signal on timeout and records a failed attempt', async () => {
    vi.useFakeTimers();
    const queue = makeQueue(makeJob());
    const worker = new JobWorker({ queue, retryDelay: 0 });
    let signal: AbortSignal | undefined;
    worker.registerHandler('work', async (_data, _job, jobSignal) => {
      signal = jobSignal;
      return new Promise(() => {});
    });

    worker.start();
    await vi.advanceTimersByTimeAsync(15);
    await vi.advanceTimersByTimeAsync(1);
    await worker.stop();

    expect(signal?.aborted).toBe(true);
    expect(queue.fail).toHaveBeenCalledWith('job-1', 'Job timeout');
    expect(queue.retry).toHaveBeenCalledWith('job-1');
  });

  it('marks jobs without handlers as failed', async () => {
    const queue = makeQueue(makeJob());
    const worker = new JobWorker({ queue });
    worker.start();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await worker.stop();
    expect(queue.fail).toHaveBeenCalledWith('job-1', 'No handler registered for job type: work');
  });
});
