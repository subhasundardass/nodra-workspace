import { describe, expect, it } from "vitest";
import { isAdvanced, normalize } from "./filters";
import type { Filters, ListOptions } from "../types";

describe("ORM filter normalization", () => {
  it("normalizes plain object filters", () => {
    expect(normalize({ status: "Open", amount: 10 })).toEqual([
      { field: "status", op: "=", value: "Open" },
      { field: "amount", op: "=", value: 10 },
    ]);
  });

  it("normalizes operator filters case-insensitively", () => {
    expect(normalize({ amount: [">=", 100] })).toEqual([
      { field: "amount", op: ">=", value: 100 },
    ]);
  });

  it("normalizes two-part and DocType-qualified tuple filters", () => {
    const filters: Filters = [
      ["status", "=", "Open"],
      ["Sales Invoice", "customer", "in", ["C-001", "C-002"]],
    ];
    expect(normalize(filters)).toEqual([
      { field: "status", op: "=", value: "Open" },
      {
        doctype: "Sales Invoice",
        field: "customer",
        op: "in",
        value: ["C-001", "C-002"],
      },
    ]);
  });

  it("returns an empty list when filters are omitted", () => {
    expect(normalize()).toEqual([]);
  });
  it("rejects malformed tuple lengths and unsupported operators", () => {
    expect(() => normalize([["status", "Open"] as never])).toThrow(
      "tuples must contain three or four items",
    );
    expect(() => normalize([["status", "contains", "Open"] as never])).toThrow(
      'unsupported operator "contains"',
    );
    expect(() => normalize([["", "=", "Open"] as never])).toThrow(
      "field must be a non-empty string",
    );
  });

  it("rejects malformed operator-shaped object values instead of treating them as equality", () => {
    expect(() => normalize({ status: [">", "Open", "extra"] })).toThrow(
      'operator value for ">" must contain exactly two items',
    );
  });

  it("preserves ordinary array-valued equality filters", () => {
    expect(normalize({ tags: ["green", "black"] })).toEqual([
      { field: "tags", op: "=", value: ["green", "black"] },
    ]);
  });

  it("normalizes operator names to lowercase in tuple filters", () => {
    expect(normalize([["amount", "BETWEEN", [10, 20]] as never])).toEqual([
      { field: "amount", op: "between", value: [10, 20] },
    ]);
  });
  it("validates the value shape required by membership and range operators", () => {
    expect(() => normalize([["status", "in", 10] as never])).toThrow(
      'operator "in" expects an array or comma-separated string',
    );
    expect(() => normalize([["amount", "between", [10]] as never])).toThrow(
      'operator "between" expects exactly two values',
    );
    expect(normalize([["status", "not in", "Open,Closed"] as never])).toEqual([
      { field: "status", op: "not in", value: "Open,Closed" },
    ]);
  });

  it("accepts only explicit set states and string patterns", () => {
    expect(() => normalize([["status", "is", "empty"] as never])).toThrow(
      'operator "is" expects "set" or "not set"',
    );
    expect(() => normalize([["status", "like", 123] as never])).toThrow(
      'operator "like" expects a string value',
    );
    expect(normalize([["status", "is", "NOT SET"] as never])).toEqual([
      { field: "status", op: "is", value: "NOT SET" },
    ]);
  });


});

describe("ORM advanced list detection", () => {
  it("keeps simple unfiltered list options on the basic path", () => {
    expect(isAdvanced({ fields: ["name", "status"] })).toBe(false);
  });

  const advancedOptions: Partial<ListOptions>[] = [
    { orFilters: { status: "Open" } },
    { groupBy: "status" },
    { distinct: true },
    { filters: [["status", "=", "Open"]] },
    { filters: { "customer.name": "Acme" } },
    { filters: { amount: [">", 100] } },
    { fields: ["count(*)"] },
    { orderBy: "modified desc" },
    { limit: 20 },
    { offset: 20 },
  ];

  it.each(advancedOptions)("selects the advanced path for %o", (options) => {
    expect(isAdvanced(options)).toBe(true);
  });

  it("returns false when options are omitted", () => {
    expect(isAdvanced()).toBe(false);
  });
});
