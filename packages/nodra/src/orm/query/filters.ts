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

function invalidFilter(message: string): never {
  throw new TypeError(`Invalid filter: ${message}`);
}

function normalizeOperator(value: unknown): Operator {
  if (typeof value !== "string" || !OPS.has(value.toLowerCase())) {
    return invalidFilter(`unsupported operator "${String(value)}"`);
  }
  return value.toLowerCase() as Operator;
}

function isOpValue(v: unknown): v is [string, unknown] {
  if (!Array.isArray(v) || typeof v[0] !== "string") return false;
  const operatorLike = OPS.has(v[0].toLowerCase());
  if (operatorLike && v.length !== 2) {
    invalidFilter(`operator value for "${v[0]}" must contain exactly two items`);
  }
  return operatorLike;
}

function validateCondition(
  doctype: unknown,
  field: unknown,
  operator: unknown,
  value: unknown,
): Cond {
  if (doctype !== undefined && (typeof doctype !== "string" || !doctype.trim())) {
    invalidFilter("DocType must be a non-empty string");
  }
  if (typeof field !== "string" || !field.trim()) {
    invalidFilter("field must be a non-empty string");
  }

  const op = normalizeOperator(operator);

  if ((op === "in" || op === "not in") && !Array.isArray(value) && typeof value !== "string") {
    invalidFilter(`operator "${op}" expects an array or comma-separated string`);
  }

  if (op === "between" && (!Array.isArray(value) || value.length !== 2)) {
    invalidFilter('operator "between" expects exactly two values');
  }

  if (
    op === "is" &&
    (typeof value !== "string" || !["set", "not set"].includes(value.toLowerCase()))
  ) {
    invalidFilter('operator "is" expects "set" or "not set"');
  }

  if ((op === "like" || op === "not like") && typeof value !== "string") {
    invalidFilter(`operator "${op}" expects a string value`);
  }

  return {
    ...(doctype === undefined ? {} : { doctype }),
    field,
    op,
    value,
  };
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
    return filters.map((tuple) => {
      if (!Array.isArray(tuple)) {
        return invalidFilter("tuple entries must be arrays");
      }

      if (tuple.length === 3) {
        return validateCondition(undefined, tuple[0], tuple[1], tuple[2]);
      }

      if (tuple.length === 4) {
        return validateCondition(tuple[0], tuple[1], tuple[2], tuple[3]);
      }

      return invalidFilter("tuples must contain three or four items");
    });
  }

  return Object.entries(filters).map(([field, value]) => {
    if (isOpValue(value)) {
      return validateCondition(undefined, field, value[0], value[1]);
    }
    return validateCondition(undefined, field, "=", value);
  });
}
