/**
 * Job scheduler for recurring background jobs.
 */

import type { JobQueue, ScheduledJob } from './types';
import { CronParser } from './cron';

export class JobScheduler {
  private scheduledJobs = new Map<string, ScheduledJob>();
  private timers = new Map<string, NodeJS.Timeout>();
  private running = false;

  constructor(private queue: JobQueue) {}

  registerJob(job: ScheduledJob): void {
    if (!job.name.trim()) throw new Error('Scheduled job name is required');
    if (!job.jobType.trim()) throw new Error('Scheduled job type is required');
    new CronParser(job.cron).getNextExecution(new Date(), job.timezone);

    this.clearTimer(job.name);
    this.scheduledJobs.set(job.name, job);
    if (this.running && job.enabled) this.scheduleJob(job);
  }

  unregisterJob(name: string): void {
    this.scheduledJobs.delete(name);
    this.clearTimer(name);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    for (const job of this.scheduledJobs.values()) {
      if (job.enabled) this.scheduleJob(job);
    }
  }

  stop(): void {
    this.running = false;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private clearTimer(name: string): void {
    const timer = this.timers.get(name);
    if (timer) clearTimeout(timer);
    this.timers.delete(name);
  }

  private scheduleJob(job: ScheduledJob): void {
    if (!this.running || !job.enabled || this.scheduledJobs.get(job.name) !== job) return;
    this.clearTimer(job.name);

    const parser = new CronParser(job.cron);
    const nextRun = parser.getNextExecution(new Date(), job.timezone);
    const delay = Math.max(0, nextRun.getTime() - Date.now());

    const timer = setTimeout(() => {
      this.timers.delete(job.name);
      void this.executeJob(job).finally(() => {
        if (this.running && job.enabled && this.scheduledJobs.get(job.name) === job) {
          this.scheduleJob(job);
        }
      });
    }, delay);
    this.timers.set(job.name, timer);
  }

  private async executeJob(job: ScheduledJob): Promise<void> {
    try {
      const data = job.dataGenerator ? await job.dataGenerator() : {};
      await this.queue.enqueue(job.jobType, data, { priority: job.priority ?? 'normal' });
    } catch (error) {
      console.error(`[Scheduler] Error executing job ${job.name}:`, error);
    }
  }

  getJobs(): ScheduledJob[] {
    return Array.from(this.scheduledJobs.values());
  }
}
