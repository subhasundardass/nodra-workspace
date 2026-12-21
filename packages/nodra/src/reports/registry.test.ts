import { describe, expect, it } from "vitest";
import { DefaultReportRegistry } from "./registry";
import type { QueryReportDefinition } from "./types";

const report: QueryReportDefinition = {
  name: "Daily Sales",
  type: "query",
  query: "SELECT 1",
  columns: [{ fieldname: "total", label: "Total", fieldtype: "Currency" }],
};

describe("report registry", () => {
  it("registers and retrieves a report", () => {
    const registry = new DefaultReportRegistry();
    registry.register(report);
    expect(registry.get(report.name)).toBe(report);
  });

  it("rejects duplicate report names instead of silently replacing", () => {
    const registry = new DefaultReportRegistry();
    registry.register(report);
    expect(() => registry.register({ ...report, query: "SELECT 2" })).toThrow(
      'Report "Daily Sales" is already registered',
    );
    expect(registry.get(report.name)?.query).toBe("SELECT 1");
  });

  it("rejects blank report names", () => {
    const registry = new DefaultReportRegistry();
    expect(() => registry.register({ ...report, name: " " })).toThrow(
      "Report name is required",
    );
  });
});
