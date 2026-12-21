import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { QueryReportExecutor } from "./query-executor";
import type { QueryReportDefinition } from "./types";

function createPool(rows: Record<string, unknown>[] = []) {
  const query = vi.fn(async (sql: string) => {
    if (sql === "SELECT 1") {
      return { rows, rowCount: rows.length };
    }
    return { rows: [], rowCount: 0 };
  });
  const client = { query, release: vi.fn() };
  const pool = { connect: vi.fn(async () => client) };
  return { pool: pool as unknown as Pool, query, client };
}

const report: QueryReportDefinition = {
  name: "Example",
  type: "query",
  query: "SELECT 1",
  columns: [{ fieldname: "value", label: "Value", fieldtype: "Int" }],
  filters: [
    { fieldname: "company", label: "Company", fieldtype: "Link", reqd: true },
    { fieldname: "status", label: "Status", fieldtype: "Data", default: "Open" },
  ],
};

describe("query report filters", () => {
  it("uses configured defaults when a filter is omitted", async () => {
    const { pool, query } = createPool([{ value: 1 }]);
    const executor = new QueryReportExecutor(pool);

    await executor.execute(report, { filters: { company: "ACME" } });

    expect(query).toHaveBeenCalledWith("SELECT 1", ["ACME", "Open"]);
  });

  it("rejects a missing required filter before querying", async () => {
    const { pool, query } = createPool();
    const executor = new QueryReportExecutor(pool);

    await expect(
      executor.execute(report, { filters: {} }),
    ).rejects.toThrow('Required report filter "Company" is missing');

    expect(query).not.toHaveBeenCalled();
  });

  it("allows an explicitly supplied value to override the default", async () => {
    const { pool, query } = createPool();
    const executor = new QueryReportExecutor(pool);

    await executor.execute(report, {
      filters: { company: "ACME", status: "Closed" },
    });

    expect(query).toHaveBeenCalledWith("SELECT 1", ["ACME", "Closed"]);
  });
});
