/**
 * Background job type definitions.
 */

export type JobStatus = 'queued' | 'active' | 'completed' | 'failed' | 'cancelled';
export type JobPriority = 'low' | 'normal' | 'high' | 'critical';

export const JOB_PRIORITY_VALUES: Record<JobPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  critical: 4,
};

export interface Job<T = unknown> {
  id: string;
  type: string;
  data: T;
  status: JobStatus;
  priority: JobPriority;
  attempts: number;
  max_attempts: number;
  error?: string;
  created_at: Date;
  scheduled_at: Date;
  started_at?: Date;
  completed_at?: Date;
  timeout?: number;
  result?: unknown;
}

export type JobHandler<T = unknown, R = unknown> = (
  data: T,
  job: Job<T>,
  signal?: AbortSignal,
) => Promise<R>;

export interface JobQueueConfig {
  connectionString: string;
  tableName?: string;
  defaultTimeout?: number;
  defaultMaxAttempts?: number;
  pollInterval?: number;
  maxConcurrency?: number;
}

export interface ScheduledJob {
  name: string;
  cron: string;
  jobType: string;
  dataGenerator?: () => unknown | Promise<unknown>;
  priority?: JobPriority;
  enabled: boolean;
  timezone?: string;
}

export interface WorkerConfig {
  queue: JobQueue;
  concurrency?: number;
  retryBackoff?: 'fixed' | 'exponential';
  retryDelay?: number;
  maxRetryDelay?: number;
}

export interface CronSchedule {
  minute: string;
  hour: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
}

export interface JobQueue {
  enqueue<T = unknown>(
    type: string,
    data: T,
    options?: {
      priority?: JobPriority;
      scheduledAt?: Date;
      maxAttempts?: number;
      timeout?: number;
    },
  ): Promise<Job<T>>;
  dequeue(): Promise<Job | null>;
  complete(jobId: string, result?: unknown): Promise<void>;
  fail(jobId: string, error: string): Promise<void>;
  retry(jobId: string): Promise<void>;
  cancel(jobId: string): Promise<void>;
  getJob(jobId: string): Promise<Job | null>;
  getJobsByStatus(status: JobStatus, limit?: number): Promise<Job[]>;
  cleanup(olderThan: Date): Promise<number>;
  close(): Promise<void>;
}
