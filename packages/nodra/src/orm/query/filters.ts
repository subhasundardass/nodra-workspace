/**
 * Filter normalization and query-shape detection shared by ORM list paths.
 * This module is intentionally pure: it does not build or execute SQL.
 */

import type { Operator, Filters, ListOptions } from "../types";

const OPS = new Set<string>([
  "=",
  "!=",
  ">",
  ">=",
  "<",
  "<=",
  "like",
  "not like",
  "in",
  "not in",
  "between",
  "is",
]);

export interface Cond {
  doctype?: string;
  field: string;
  op: Operator;
  value: unknown;
}

function isOpValue(v: unknown): v is [string, unknown] {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    typeof v[0] === "string" &&
    OPS.has(v[0].toLowerCase())
  );
}

/** True when the call uses anything the original ORM could not do. */
export function isAdvanced(o?: Partial<ListOptions>): boolean {
  if (!o) return false;
  if (o.orFilters || o.groupBy || o.distinct) return true;
  if (Array.isArray(o.filters)) return true;
  if (o.filters) {
    for (const [k, v] of Object.entries(o.filters)) {
      if (k.includes(".") || isOpValue(v)) return true;
    }
  }
  if (o.fields?.some((f) => f.includes(".") || f.includes("("))) return true;
  // Use the validated query compiler for every sorted or paginated list.
  // This ensures deterministic tie-breaking and consistent sort validation
  // instead of falling back to the legacy single-column query path.
  if (o.orderBy || o.limit !== undefined || o.offset !== undefined) return true;
  return false;
}

export function normalize(filters?: Filters): Cond[] {
  if (!filters) return [];
  if (Array.isArray(filters)) {
    return filters.map((f) =>
      f.length === 4
        ? { doctype: f[0], field: f[1], op: f[2], value: f[3] }
        : { field: f[0], op: f[1] as Operator, value: f[2] },
    );
  }
  return Object.entries(filters).map(([field, v]) =>
    isOpValue(v)
      ? { field, op: v[0].toLowerCase() as Operator, value: v[1] }
      : { field, op: "=" as Operator, value: v },
  );
}
