import { beforeEach, describe, expect, it, vi } from "vitest";
import pg from "pg";
import type { DatabaseConfig } from "../core/config";
import { Database } from "./connection";

vi.mock("pg", () => ({
  default: {
    Pool: vi.fn(),
  },
}));

const poolFactory = vi.mocked(pg.Pool);

const config: DatabaseConfig = {
  host: "localhost",
  port: 5432,
  database: "nodra_test",
  user: "postgres",
  password: "",
  pool: {
    min: 1,
    max: 5,
    idleTimeoutMillis: 30_000,
  },
};

function createPool(
  query: () => Promise<unknown> = async () => ({ rows: [{ "?column?": 1 }] }),
) {
  return {
    query: vi.fn(query),
    end: vi.fn().mockResolvedValue(undefined),
  };
}

describe("Database connection lifecycle", () => {
  beforeEach(() => {
    poolFactory.mockReset();
  });

  it("shares one pool startup across concurrent connect calls", async () => {
    let finishStartup!: (value: unknown) => void;
    const startup = new Promise((resolve) => {
      finishStartup = resolve;
    });
    const pool = createPool(() => startup);
    poolFactory.mockImplementation(function () { return pool as never; } as never);

    const db = new Database(config);
    const first = db.connect();
    const second = db.connect();

    expect(poolFactory).toHaveBeenCalledOnce();

    finishStartup({ rows: [{ "?column?": 1 }] });
    await Promise.all([first, second]);

    expect(db.isConnected()).toBe(true);
    expect(db.getPool()).toBe(pool);
  });

  it("closes a pool when its initial health query fails", async () => {
    const failure = new Error("database unavailable");
    const pool = createPool(async () => {
      throw failure;
    });
    poolFactory.mockImplementation(function () { return pool as never; } as never);

    const db = new Database(config);

    await expect(db.connect()).rejects.toThrow("Failed to connect to database");

    expect(pool.end).toHaveBeenCalledOnce();
    expect(db.isConnected()).toBe(false);
    expect(db.getPool()).toBeNull();
  });

  it("waits for startup before disconnecting", async () => {
    let finishStartup!: (value: unknown) => void;
    const startup = new Promise((resolve) => {
      finishStartup = resolve;
    });
    const pool = createPool(() => startup);
    poolFactory.mockImplementation(function () { return pool as never; } as never);

    const db = new Database(config);
    const connecting = db.connect();
    const disconnecting = db.disconnect();

    finishStartup({ rows: [{ "?column?": 1 }] });
    await Promise.all([connecting, disconnecting]);

    expect(pool.end).toHaveBeenCalledOnce();
    expect(db.isConnected()).toBe(false);
    expect(db.getPool()).toBeNull();
  });
});
