/**
 * PostgreSQL-backed job queue.
 */

import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import type { Job, JobQueue, JobQueueConfig, JobPriority, JobStatus } from './types';

export class JobQueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JobQueueError';
  }
}

export class PostgresJobQueue implements JobQueue {
  private pool: Pool;
  private tableName: string;
  private quotedTableName: string;
  private defaultTimeout: number;
  private defaultMaxAttempts: number;

  constructor(config: JobQueueConfig) {
    if (!config.connectionString) throw new JobQueueError('A database connection string is required');
    this.tableName = config.tableName ?? 'nodra_jobs';
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/.test(this.tableName)) {
      throw new JobQueueError('Job table name must be a simple PostgreSQL identifier of at most 40 characters');
    }
    this.quotedTableName = '"' + this.tableName + '"';
    this.defaultTimeout = config.defaultTimeout ?? 300000;
    this.defaultMaxAttempts = config.defaultMaxAttempts ?? 3;
    if (!Number.isSafeInteger(this.defaultTimeout) || this.defaultTimeout < 1) {
      throw new JobQueueError('Default job timeout must be a positive integer');
    }
    if (!Number.isSafeInteger(this.defaultMaxAttempts) || this.defaultMaxAttempts < 1) {
      throw new JobQueueError('Default max attempts must be a positive integer');
    }
    this.pool = new Pool({ connectionString: config.connectionString });
  }

  async initialize(): Promise<void> {
    const table = this.quotedTableName;
    const indexPrefix = this.tableName;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ${table} (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        data JSONB NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('queued', 'active', 'completed', 'failed', 'cancelled')),
        priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 4),
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        timeout INTEGER,
        result JSONB
      );
      CREATE INDEX IF NOT EXISTS "idx_${indexPrefix}_status" ON ${table}(status);
      CREATE INDEX IF NOT EXISTS "idx_${indexPrefix}_scheduled" ON ${table}(scheduled_at) WHERE status = 'queued';
      CREATE INDEX IF NOT EXISTS "idx_${indexPrefix}_priority" ON ${table}(priority DESC, created_at ASC) WHERE status = 'queued';
    `);
  }

  async enqueue<T = unknown>(
    type: string,
    data: T,
    options: { priority?: JobPriority; scheduledAt?: Date; maxAttempts?: number; timeout?: number } = {},
  ): Promise<Job<T>> {
    if (!type.trim()) throw new JobQueueError('Job type is required');
    const priority = options.priority ?? 'normal';
    const priorityValue = this.getPriorityValue(priority);
    const scheduledAt = options.scheduledAt ?? new Date();
    const maxAttempts = options.maxAttempts ?? this.defaultMaxAttempts;
    const timeout = options.timeout ?? this.defaultTimeout;
    if (Number.isNaN(scheduledAt.getTime())) throw new JobQueueError('Invalid scheduled date');
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) throw new JobQueueError('Max attempts must be a positive integer');
    if (!Number.isSafeInteger(timeout) || timeout < 1) throw new JobQueueError('Timeout must be a positive integer');

    const result = await this.pool.query(
      `INSERT INTO ${this.quotedTableName} (id, type, data, status, priority, max_attempts, scheduled_at, timeout)
       VALUES ($1, $2, $3, 'queued', $4, $5, $6, $7) RETURNING *`,
      [randomUUID(), type, JSON.stringify(data), priorityValue, maxAttempts, scheduledAt, timeout],
    );
    return this.rowToJob<T>(result.rows[0]);
  }

  async dequeue(): Promise<Job | null> {
    const result = await this.pool.query(`
      WITH recovered AS (
        UPDATE ${this.quotedTableName}
        SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
            error = CASE WHEN attempts >= max_attempts THEN COALESCE(error, 'Worker lease expired; maximum attempts reached') ELSE error END,
            completed_at = CASE WHEN attempts >= max_attempts THEN NOW() ELSE NULL END,
            started_at = NULL
        WHERE status = 'active'
          AND started_at IS NOT NULL
          AND started_at < NOW() - (COALESCE(timeout, ${this.defaultTimeout}) * INTERVAL '1 millisecond')
        RETURNING id
      ),
      next_job AS (
        SELECT id FROM ${this.quotedTableName}
        WHERE status = 'queued' AND scheduled_at <= NOW()
        ORDER BY priority DESC, scheduled_at ASC, created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE ${this.quotedTableName} AS jobs
      SET status = 'active', started_at = NOW(), completed_at = NULL, attempts = attempts + 1
      FROM next_job
      WHERE jobs.id = next_job.id
      RETURNING jobs.*
    `);
    return result.rows.length ? this.rowToJob(result.rows[0]) : null;
  }

  async complete(jobId: string, result?: unknown): Promise<void> {
    const updated = await this.pool.query(
      `UPDATE ${this.quotedTableName}
       SET status = 'completed', completed_at = NOW(), result = $2, error = NULL
       WHERE id = $1 AND status = 'active'`,
      [jobId, result === undefined ? null : JSON.stringify(result)],
    );
    if (updated.rowCount === 0) throw new JobQueueError(`Job ${jobId} is not active`);
  }

  async fail(jobId: string, error: string): Promise<void> {
    const updated = await this.pool.query(
      `UPDATE ${this.quotedTableName}
       SET status = 'failed', error = $2, completed_at = NOW()
       WHERE id = $1 AND status = 'active'`,
      [jobId, error],
    );
    if (updated.rowCount === 0) throw new JobQueueError(`Job ${jobId} is not active`);
  }

  async retry(jobId: string): Promise<void> {
    const updated = await this.pool.query(
      `UPDATE ${this.quotedTableName}
       SET status = 'queued', error = NULL, started_at = NULL, completed_at = NULL, scheduled_at = NOW()
       WHERE id = $1 AND status = 'failed' AND attempts < max_attempts`,
      [jobId],
    );
    if (updated.rowCount === 0) throw new JobQueueError(`Job ${jobId} cannot be retried`);
  }

  async cancel(jobId: string): Promise<void> {
    const updated = await this.pool.query(
      `UPDATE ${this.quotedTableName}
       SET status = 'cancelled', completed_at = NOW()
       WHERE id = $1 AND status = 'queued'`,
      [jobId],
    );
    if (updated.rowCount === 0) throw new JobQueueError(`Job ${jobId} is not queued or does not exist`);
  }

  async getJob(jobId: string): Promise<Job | null> {
    const result = await this.pool.query(`SELECT * FROM ${this.quotedTableName} WHERE id = $1`, [jobId]);
    return result.rows.length ? this.rowToJob(result.rows[0]) : null;
  }

  async getJobsByStatus(status: JobStatus, limit = 100): Promise<Job[]> {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new JobQueueError('Limit must be a positive integer');
    const result = await this.pool.query(
      `SELECT * FROM ${this.quotedTableName} WHERE status = $1 ORDER BY created_at DESC LIMIT $2`,
      [status, limit],
    );
    return result.rows.map((row) => this.rowToJob(row));
  }

  async cleanup(olderThan: Date): Promise<number> {
    if (Number.isNaN(olderThan.getTime())) throw new JobQueueError('Invalid cleanup date');
    const result = await this.pool.query(
      `DELETE FROM ${this.quotedTableName}
       WHERE status IN ('completed', 'failed', 'cancelled')
         AND COALESCE(completed_at, started_at, created_at) < $1`,
      [olderThan],
    );
    return result.rowCount ?? 0;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private getPriorityValue(priority: JobPriority): number {
    const values: Record<JobPriority, number> = { low: 1, normal: 2, high: 3, critical: 4 };
    return values[priority];
  }

  private getPriorityName(value: number): JobPriority {
    const values: Record<number, JobPriority> = { 1: 'low', 2: 'normal', 3: 'high', 4: 'critical' };
    return values[value] ?? 'normal';
  }

  private rowToJob<T = unknown>(row: Record<string, unknown>): Job<T> {
    const toDate = (value: unknown): Date => value instanceof Date ? value : new Date(value as string | number);
    return {
      id: row['id'] as string,
      type: row['type'] as string,
      data: typeof row['data'] === 'string' ? JSON.parse(row['data']) : row['data'] as T,
      status: row['status'] as JobStatus,
      priority: this.getPriorityName(Number(row['priority'])),
      attempts: Number(row['attempts']),
      max_attempts: Number(row['max_attempts']),
      error: row['error'] as string | undefined,
      created_at: toDate(row['created_at']),
      scheduled_at: toDate(row['scheduled_at']),
      started_at: row['started_at'] ? toDate(row['started_at']) : undefined,
      completed_at: row['completed_at'] ? toDate(row['completed_at']) : undefined,
      timeout: row['timeout'] as number | undefined,
      result: row['result'] === null || row['result'] === undefined
        ? undefined
        : typeof row['result'] === 'string' ? JSON.parse(row['result']) : row['result'],
    };
  }
}
