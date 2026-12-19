import { beforeEach, describe, expect, it, vi } from 'vitest';

const poolMock = vi.hoisted(() => ({ query: vi.fn(), end: vi.fn() }));
vi.mock('pg', () => ({ Pool: vi.fn(function PoolMock() { return poolMock; }) }));

import { JobQueueError, PostgresJobQueue } from './queue';

describe('PostgresJobQueue', () => {
  let queue: PostgresJobQueue;

  beforeEach(() => {
    vi.clearAllMocks();
    poolMock.query.mockResolvedValue({ rows: [], rowCount: 1 });
    queue = new PostgresJobQueue({ connectionString: 'postgres://test' });
  });

  it('rejects unsafe table identifiers', () => {
    expect(() => new PostgresJobQueue({ connectionString: 'postgres://test', tableName: 'jobs; DROP TABLE users' })).toThrow(JobQueueError);
    expect(() => new PostgresJobQueue({ connectionString: 'postgres://test', tableName: 'public.jobs' })).toThrow(JobQueueError);
  });

  it('creates the queue table and indexes with a quoted identifier', async () => {
    await queue.initialize();
    const sql = poolMock.query.mock.calls[0]?.[0] as string;
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "nodra_jobs"');
    expect(sql).toContain('CHECK (status IN');
  });

  it('uses parameterized values when enqueuing', async () => {
    poolMock.query.mockResolvedValueOnce({
      rows: [{
        id: 'job-1', type: 'send', data: { to: 'x' }, status: 'queued', priority: 2,
        attempts: 0, max_attempts: 3, created_at: new Date(), scheduled_at: new Date(), timeout: 1000,
      }],
      rowCount: 1,
    });
    await queue.enqueue('send', { to: 'x' });
    const [sql, values] = poolMock.query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('VALUES ($1, $2, $3');
    expect(values[1]).toBe('send');
    expect(values[2]).toBe(JSON.stringify({ to: 'x' }));
  });

  it('recovers expired active jobs before claiming queued work', async () => {
    await queue.dequeue();
    const sql = poolMock.query.mock.calls[0]?.[0] as string;
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain("INTERVAL '1 millisecond'");
    expect(sql).toContain('attempts = attempts + 1');
    expect(sql).toContain('FOR UPDATE SKIP LOCKED');
  });

  it('does not allow completing a job that is not active', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(queue.complete('job-1')).rejects.toThrow(JobQueueError);
  });

  it('does not allow retrying a job that is not eligible', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(queue.retry('job-1')).rejects.toThrow(JobQueueError);
  });

  it('cleans up failed and cancelled jobs using a completion fallback', async () => {
    await queue.cleanup(new Date());
    const sql = poolMock.query.mock.calls[0]?.[0] as string;
    expect(sql).toContain("'cancelled'");
    expect(sql).toContain('COALESCE(completed_at, started_at, created_at)');
  });
});
