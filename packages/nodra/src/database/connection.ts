/**
 * Nodra Framework - Database Connection Manager
 *
 * Wraps pg.Pool to provide a managed connection pool, health checks,
 * parameterized queries, query-performance monitoring, and error handling.
 */

import pg from "pg";
import { performance } from "node:perf_hooks";

import type { Pool, PoolConfig } from "pg";
import type { DatabaseConfig } from "../core/config";

import { DatabaseError } from "../core/errors";

/**
 * Database query performance statistics.
 */
export interface QueryStats {
  queryCount: number;
  totalDurationMs: number;
  averageDurationMs: number;
  maxDurationMs: number;
  slowQueryCount: number;
  recentSlowQueries: Array<{
    sql: string;
    durationMs: number;
  }>;
}

/**
 * Database connection manager.
 *
 * Manages a pg.Pool connection pool and provides convenience methods
 * for parameterized queries, single-row lookups, and DML execution.
 *
 * Also tracks query execution time to help identify database bottlenecks.
 */
export class Database {
  private readonly config: DatabaseConfig;

  private pool: Pool | null = null;
  private connected = false;
  private connectPromise: Promise<void> | null = null;

  /**
   * Query monitoring configuration.
   */
  private readonly slowQueryThresholdMs = 500;
  private readonly maxRecentSlowQueries = 20;

  /**
   * Query performance statistics.
   */
  private queryStats = {
    queryCount: 0,
    totalDurationMs: 0,
    maxDurationMs: 0,
    slowQueryCount: 0,
    recentSlowQueries: [] as Array<{
      sql: string;
      durationMs: number;
    }>,
  };

  constructor(config: DatabaseConfig) {
    this.config = config;
  }

  // ---------------------------------------------------------------------------
  // Connection management
  // ---------------------------------------------------------------------------

  /**
   * Create the connection pool and verify database connectivity.
   */
  async connect(): Promise<void> {
    if (this.pool && this.connected) {
      return;
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    const connectPromise = this.createPool();
    this.connectPromise = connectPromise;

    try {
      await connectPromise;
    } finally {
      if (this.connectPromise === connectPromise) {
        this.connectPromise = null;
      }
    }
  }

  /**
   * Create and verify a pool before making it available to callers.
   */
  private async createPool(): Promise<void> {
    const poolConfig: PoolConfig = {
      host: this.config.host,
      port: this.config.port,
      database: this.config.database,
      user: this.config.user,
      password: this.config.password,
      min: this.config.pool.min,
      max: this.config.pool.max,
      idleTimeoutMillis: this.config.pool.idleTimeoutMillis,
    };

    const pool = new pg.Pool(poolConfig);

    try {
      await pool.query("SELECT 1");
      this.pool = pool;
      this.connected = true;
    } catch (error) {
      await pool.end().catch(() => {});

      throw new DatabaseError("Failed to connect to database", {
        cause: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  /**
   * Drain and close the connection pool.
   */
  async disconnect(): Promise<void> {
    // Wait for startup to establish or clean up its pool before closing it.
    if (this.connectPromise) {
      await this.connectPromise.catch(() => {});
    }

    if (!this.pool) {
      return;
    }

    const pool = this.pool;

    this.pool = null;
    this.connected = false;

    await pool.end();
  }

  /**
   * Check whether the database is reachable.
   */
  async healthCheck(): Promise<boolean> {
    if (!this.pool || !this.connected) {
      return false;
    }

    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Returns whether the database is currently connected.
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Returns the underlying pg.Pool instance.
   */
  getPool(): Pool | null {
    return this.pool;
  }

  // ---------------------------------------------------------------------------
  // Query execution
  // ---------------------------------------------------------------------------

  /**
   * Execute a parameterized query and return all rows.
   */
  async query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]> {
    const pool = this.ensureConnected();
    const startedAt = performance.now();

    try {
      const result = await pool.query(sql, params);
      return result.rows as T[];
    } catch (error) {
      throw this.wrapQueryError(error);
    } finally {
      this.recordQuery(sql, performance.now() - startedAt);
    }
  }

  /**
   * Execute a parameterized query and return the first row.
   *
   * Returns null when no rows are found.
   */
  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  /**
   * Execute a parameterized DML statement.
   *
   * Returns the number of affected rows.
   */
  async execute(sql: string, params?: unknown[]): Promise<number> {
    const pool = this.ensureConnected();
    const startedAt = performance.now();

    try {
      const result = await pool.query(sql, params);
      return result.rowCount ?? 0;
    } catch (error) {
      throw this.wrapQueryError(error);
    } finally {
      this.recordQuery(sql, performance.now() - startedAt);
    }
  }

  // ---------------------------------------------------------------------------
  // Query performance monitoring
  // ---------------------------------------------------------------------------

  /**
   * Record query execution statistics.
   */
  private recordQuery(sql: string, durationMs: number): void {
    this.queryStats.queryCount++;
    this.queryStats.totalDurationMs += durationMs;

    this.queryStats.maxDurationMs = Math.max(
      this.queryStats.maxDurationMs,
      durationMs,
    );

    if (durationMs < this.slowQueryThresholdMs) {
      return;
    }

    this.queryStats.slowQueryCount++;

    this.queryStats.recentSlowQueries.push({
      sql: sql.slice(0, 500),
      durationMs,
    });

    if (this.queryStats.recentSlowQueries.length > this.maxRecentSlowQueries) {
      this.queryStats.recentSlowQueries.shift();
    }

    console.warn(`[Nodra Slow Query] ${durationMs.toFixed(2)}ms\n${sql}`);
  }

  /**
   * Get current query performance statistics.
   */
  getQueryStats(): QueryStats {
    const stats = this.queryStats;

    return {
      queryCount: stats.queryCount,
      totalDurationMs: stats.totalDurationMs,
      averageDurationMs:
        stats.queryCount > 0 ? stats.totalDurationMs / stats.queryCount : 0,
      maxDurationMs: stats.maxDurationMs,
      slowQueryCount: stats.slowQueryCount,
      recentSlowQueries: [...stats.recentSlowQueries],
    };
  }

  /**
   * Reset query performance statistics.
   */
  resetQueryStats(): void {
    this.queryStats = {
      queryCount: 0,
      totalDurationMs: 0,
      maxDurationMs: 0,
      slowQueryCount: 0,
      recentSlowQueries: [],
    };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Ensure the database is connected before executing a query.
   */
  private ensureConnected(): Pool {
    if (!this.pool || !this.connected) {
      throw new DatabaseError("Database is not connected");
    }

    return this.pool;
  }

  /**
   * Wrap database errors consistently.
   */
  private wrapQueryError(error: unknown): DatabaseError {
    return new DatabaseError(
      error instanceof Error ? error.message : String(error),
      {
        cause: error instanceof Error ? error : undefined,
      },
    );
  }
}
