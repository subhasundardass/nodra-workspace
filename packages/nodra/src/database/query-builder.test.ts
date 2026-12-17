import { describe, expect, it } from "vitest";
import { QueryBuilder } from "./query-builder";

describe("QueryBuilder mutation safety", () => {
  it("preserves empty NOT IN semantics for SELECT", () => {
    const result = new QueryBuilder("users")
      .select("name")
      .whereNotIn("status", [])
      .build();

    expect(result.sql).toBe("SELECT name FROM users WHERE TRUE");
    expect(result.params).toEqual([]);
  });

  it("rejects UPDATE with an empty NOT IN condition", () => {
    expect(() =>
      new QueryBuilder("users")
        .update({ status: "Archived" })
        .whereNotIn("status", [])
        .build(),
    ).toThrow("UPDATE and DELETE do not allow an empty NOT IN condition");
  });

  it("rejects DELETE with an empty NOT IN condition", () => {
    expect(() =>
      new QueryBuilder("users")
        .delete()
        .whereNotIn("status", [])
        .build(),
    ).toThrow("UPDATE and DELETE do not allow an empty NOT IN condition");
  });

  it("rejects empty NOT IN in mutations even when other filters are present", () => {
    expect(() =>
      new QueryBuilder("users")
        .update({ status: "Archived" })
        .where("enabled", "=", false)
        .whereNotIn("status", [])
        .build(),
    ).toThrow("UPDATE and DELETE do not allow an empty NOT IN condition");
  });
});


describe("QueryBuilder boolean condition grouping", () => {
  it("groups mixed OR and AND conditions in fluent order", () => {
    const result = new QueryBuilder("users")
      .select("name")
      .where("status", "=", "Active")
      .orWhere("role", "=", "Admin")
      .where("enabled", "=", true)
      .build();

    expect(result.sql).toBe(
      "SELECT name FROM users WHERE ((status = $1 OR role = $2) AND enabled = $3)",
    );
    expect(result.params).toEqual(["Active", "Admin", true]);
  });

  it("keeps all-AND conditions without extra grouping", () => {
    const result = new QueryBuilder("users")
      .select("name")
      .where("status", "=", "Active")
      .where("enabled", "=", true)
      .build();

    expect(result.sql).toBe(
      "SELECT name FROM users WHERE status = $1 AND enabled = $2",
    );
    expect(result.params).toEqual(["Active", true]);
  });
});
