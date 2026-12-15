import { describe, expect, it, vi } from "vitest";
import type { Pool, PoolClient } from "pg";
import type { Database } from "./connection";
import { withTransaction } from "./transaction";

function createDatabase(options?: {
  failOn?: "COMMIT" | "ROLLBACK";
  failure?: Error;
}) {
  const client = {
    query: vi.fn(async (sql: string) => {
      if (sql === options?.failOn) {
        throw options.failure ?? new Error(`${sql} failed`);
      }
      return { rows: [], rowCount: 0 };
    }),
    release: vi.fn(),
  };

  const pool = {
    connect: vi.fn().mockResolvedValue(client),
  };

  const db = {
    getPool: () => pool,
  } as unknown as Database;

  return {
    db,
    client: client as unknown as PoolClient,
    pool: pool as unknown as Pool,
  };
}

describe("withTransaction", () => {
  it("commits successful work and releases the client", async () => {
    const { db, client } = createDatabase();

    await expect(withTransaction(db, async () => "saved")).resolves.toBe(
      "saved",
    );

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "COMMIT",
    ]);
    expect(client.release).toHaveBeenCalledOnce();
    expect(client.release).toHaveBeenCalledWith(undefined);
  });

  it("rolls back failed work and preserves the original error", async () => {
    const { db, client } = createDatabase();
    const failure = new Error("operation failed");

    await expect(
      withTransaction(db, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "ROLLBACK",
    ]);
    expect(client.release).toHaveBeenCalledWith(undefined);
  });

  it("discards the connection when rollback itself fails", async () => {
    const rollbackFailure = new Error("rollback failed");
    const { db, client } = createDatabase({
      failOn: "ROLLBACK",
      failure: rollbackFailure,
    });
    const operationFailure = new Error("operation failed");

    await expect(
      withTransaction(db, async () => {
        throw operationFailure;
      }),
    ).rejects.toBe(operationFailure);

    expect(client.release).toHaveBeenCalledWith(rollbackFailure);
  });

  it("rolls back after a failed commit and preserves the commit error", async () => {
    const commitFailure = new Error("commit failed");
    const { db, client } = createDatabase({
      failOn: "COMMIT",
      failure: commitFailure,
    });

    await expect(
      withTransaction(db, async () => "saved"),
    ).rejects.toBe(commitFailure);

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "COMMIT",
      "ROLLBACK",
    ]);
    expect(client.release).toHaveBeenCalledWith(undefined);
  });
});
