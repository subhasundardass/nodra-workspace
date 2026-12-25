import { describe, expect, it } from "vitest";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import { DocumentPermissionService } from "./document-permission-service";
import type { SessionContext } from "../session-context";

const lotsMeta = {
  name: "Lots",
  fields: [
    { fieldname: "factory", fieldtype: "Link", options: "Factory" },
  ],
  permissions: [
    { role: "Factory Manager", read: true, write: true, create: true },
  ],
} as unknown as DocTypeDefinition;

function createService(session: SessionContext) {
  return new DocumentPermissionService(true, () => session);
}

describe("strict factory user permissions", () => {
  it("allows a document linked to the assigned factory", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", (field) =>
        field === "factory" ? "Suman Factory" : undefined,
      ),
    ).not.toThrow();
  });

  it("rejects documents linked to another factory", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", (field) =>
        field === "factory" ? "Another Factory" : undefined,
      ),
    ).toThrow(/not permitted to use Factory/);
  });

  it("rejects documents with no factory assignment", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", () => null),
    ).toThrow(/not permitted to use Factory/);
  });

  it("adds a strict SQL condition without allowing NULL factory links", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });
    const params: unknown[] = [];

    const clauses = service.permClauses(lotsMeta, {
      p(value) {
        params.push(value);
        return `$${params.length}`;
      },
    });

    expect(clauses).toContain('t."factory" = ANY($1)');
    expect(clauses.some((clause) => clause.includes("IS NULL"))).toBe(false);
    expect(params).toEqual([["Suman Factory"]]);
  });

  it("returns no rows when the factory assignment is missing", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager"],
      userPermissions: { Factory: [] },
      strictUserPermissions: ["Factory"],
    });
    const params: unknown[] = [];

    const clauses = service.permClauses(lotsMeta, {
      p(value) {
        params.push(value);
        return `$${params.length}`;
      },
    });

    expect(clauses).toContain('t."factory" = ANY($1)');
    expect(params).toEqual([[]]);
  });
  it("does not let another role widen a scoped Factory Manager's access", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager", "Operator"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });
    const saleBookMeta = {
      name: "SaleBook",
      fields: [{ fieldname: "lot", fieldtype: "Link", options: "Lots" }],
      permissions: [
        { role: "Operator", read: true, write: true, create: true },
      ],
    } as unknown as DocTypeDefinition;

    expect(() => service.access(saleBookMeta, "read")).toThrow(
      /has no read permission on SaleBook/,
    );
  });

  it("keeps Factory Manager's own permission when another role is also assigned", () => {
    const service = createService({
      user: "factory.manager",
      roles: ["Factory Manager", "Operator"],
      userPermissions: { Factory: ["Suman Factory"] },
      strictUserPermissions: ["Factory"],
    });

    expect(() => service.access(lotsMeta, "read")).not.toThrow();
  });

});
