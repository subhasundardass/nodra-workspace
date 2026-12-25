import { describe, expect, it } from "vitest";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import { DocumentPermissionService } from "./document-permission-service";
import type { SessionContext } from "../session-context";

const scopedDocumentMeta = {
  name: "ScopedDocument",
  fields: [
    { fieldname: "division", fieldtype: "Link", options: "Division" },
  ],
  permissions: [
    { role: "Scoped Manager", read: true, write: true, create: true },
  ],
} as unknown as DocTypeDefinition;

function createService(session: SessionContext) {
  return new DocumentPermissionService(true, () => session);
}

describe("strict user permissions", () => {
  it("allows a document linked to the assigned division", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: ["North Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", (field) =>
        field === "division" ? "North Division" : undefined,
      ),
    ).not.toThrow();
  });

  it("rejects documents linked to another division", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager"],
      userPermissions: { Division: ["Suman Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", (field) =>
        field === "division" ? "South Division" : undefined,
      ),
    ).toThrow(/not permitted to use Division/);
  });

  it("rejects documents with no division assignment", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager"],
      userPermissions: { Division: ["Suman Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(lotsMeta, "read", () => null),
    ).toThrow(/not permitted to use Division/);
  });

  it("adds a strict SQL condition without allowing NULL division links", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager"],
      userPermissions: { Division: ["Suman Division"] },
      strictUserPermissions: ["Division"],
    });
    const params: unknown[] = [];

    const clauses = service.permClauses(scopedDocumentMeta, {
      p(value) {
        params.push(value);
        return `$${params.length}`;
      },
    });

    expect(clauses).toContain('t."division" = ANY($1)');
    expect(clauses.some((clause) => clause.includes("IS NULL"))).toBe(false);
    expect(params).toEqual([["Suman Division"]]);
  });

  it("returns no rows when the division assignment is missing", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager"],
      userPermissions: { Division: [] },
      strictUserPermissions: ["Division"],
    });
    const params: unknown[] = [];

    const clauses = service.permClauses(lotsMeta, {
      p(value) {
        params.push(value);
        return `$${params.length}`;
      },
    });

    expect(clauses).toContain('t."division" = ANY($1)');
    expect(params).toEqual([[]]);
  });
  it("does not let another role widen a scoped Division Manager's access", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager", "Operator"],
      userPermissions: { Division: ["Suman Division"] },
      strictUserPermissions: ["Division"],
    });
    const saleBookMeta = {
      name: "SalesDocument",
      fields: [{ fieldname: "lot", fieldtype: "Link", options: "ScopedDocument" }],
      permissions: [
        { role: "Operator", read: true, write: true, create: true },
      ],
    } as unknown as DocTypeDefinition;

    expect(() => service.access(saleBookMeta, "read")).toThrow(
      /has no read permission on SalesDocument/,
    );
  });

  it("keeps Division Manager's own permission when another role is also assigned", () => {
    const service = createService({
      user: "division.manager",
      roles: ["Division Manager", "Operator"],
      userPermissions: { Division: ["Suman Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() => service.access(scopedDocumentMeta, "read")).not.toThrow();
  });

});
