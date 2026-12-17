/**
 * Job worker with bounded concurrency and retry handling.
 */

import type { Job, JobQueue, JobHandler, WorkerConfig } from './types';

export class JobWorker {
  private queue: JobQueue;
  private handlers = new Map<string, JobHandler>();
  private running = false;
  private activeJobs = 0;
  private concurrency: number;
  private retryBackoff: 'fixed' | 'exponential';
  private retryDelay: number;
  private maxRetryDelay: number;
  private pollInterval: NodeJS.Timeout | null = null;
  private activeTasks = new Set<Promise<void>>();

  constructor(config: WorkerConfig) {
    this.queue = config.queue;
    this.concurrency = config.concurrency ?? 1;
    this.retryBackoff = config.retryBackoff ?? 'exponential';
    this.retryDelay = config.retryDelay ?? 1000;
    this.maxRetryDelay = config.maxRetryDelay ?? 60000;

    if (!Number.isSafeInteger(this.concurrency) || this.concurrency < 1) throw new Error('Worker concurrency must be a positive integer');
    if (!Number.isSafeInteger(this.retryDelay) || this.retryDelay < 0) throw new Error('Retry delay must be a non-negative integer');
    if (!Number.isSafeInteger(this.maxRetryDelay) || this.maxRetryDelay < 0) throw new Error('Maximum retry delay must be a non-negative integer');
  }

  registerHandler<T = unknown, R = unknown>(jobType: string, handler: JobHandler<T, R>): void {
    if (!jobType.trim()) throw new Error('Job type is required');
    this.handlers.set(jobType, handler as JobHandler);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.poll();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollInterval) {
      clearTimeout(this.pollInterval);
      this.pollInterval = null;
    }
    await Promise.allSettled(Array.from(this.activeTasks));
  }

  private async poll(): Promise<void> {
    if (!this.running) return;

    try {
      while (this.running && this.activeJobs < this.concurrency) {
        const job = await this.queue.dequeue();
        if (!job) break;

        this.activeJobs++;
        let task: Promise<void>;
        task = this.processJob(job)
          .catch((error) => {
            console.error('[Worker] Unhandled job processing error:', error);
          })
          .finally(() => {
            this.activeJobs--;
            this.activeTasks.delete(task);
          });
        this.activeTasks.add(task);
      }
    } catch (error) {
      console.error('[Worker] Error polling job queue:', error);
    } finally {
      if (this.running) this.pollInterval = setTimeout(() => void this.poll(), 100);
    }
  }

  private async processJob(job: Job): Promise<void> {
    const handler = this.handlers.get(job.type);
    if (!handler) {
      await this.queue.fail(job.id, `No handler registered for job type: ${job.type}`);
      return;
    }

    try {
      const result = await this.executeWithTimeout(handler, job);
      await this.queue.complete(job.id, result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (job.attempts < job.max_attempts) {
        await this.queue.fail(job.id, message);
        await this.retryWithBackoff(job);
      } else {
        await this.queue.fail(job.id, `${message} (max attempts reached)`);
      }
    }
  }

  private async executeWithTimeout(handler: JobHandler, job: Job): Promise<unknown> {
    const timeout = job.timeout ?? 300000;
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const handlerPromise = Promise.resolve().then(() => handler(job.data, job, controller.signal));

    try {
      return await Promise.race([
        handlerPromise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error('Job timeout'));
          }, timeout);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async retryWithBackoff(job: Job): Promise<void> {
    const delay = this.retryBackoff === 'exponential'
      ? Math.min(this.retryDelay * 2 ** Math.max(0, job.attempts - 1), this.maxRetryDelay)
      : this.retryDelay;
    await new Promise((resolve) => setTimeout(resolve, delay));
    await this.queue.retry(job.id);
  }

  getStats(): { running: boolean; activeJobs: number; concurrency: number } {
    return { running: this.running, activeJobs: this.activeJobs, concurrency: this.concurrency };
  }
}
