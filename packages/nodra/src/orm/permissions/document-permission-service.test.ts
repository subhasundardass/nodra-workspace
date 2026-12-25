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
  it("allows a document linked to an assigned value", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: ["North Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(scopedDocumentMeta, "read", (field) =>
        field === "division" ? "North Division" : undefined,
      ),
    ).not.toThrow();
  });

  it("rejects documents linked to a value outside the assignment", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: ["North Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(scopedDocumentMeta, "read", (field) =>
        field === "division" ? "South Division" : undefined,
      ),
    ).toThrow(/not permitted to use Division/);
  });

  it("rejects documents with no scoped link value", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: ["North Division"] },
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(scopedDocumentMeta, "read", () => null),
    ).toThrow(/not permitted to use Division/);
  });

  it("rejects a strict link when its allowed assignment is missing", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      strictUserPermissions: ["Division"],
    });

    expect(() =>
      service.checkDocAccess(scopedDocumentMeta, "read", (field) =>
        field === "division" ? "North Division" : undefined,
      ),
    ).toThrow(/not permitted to use Division/);
  });

  it("adds a strict SQL condition without allowing NULL links", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: ["North Division"] },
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
    expect(params).toEqual([["North Division"]]);
  });

  it("returns no rows when the scoped assignment is empty", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager"],
      userPermissions: { Division: [] },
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
    expect(params).toEqual([[]]);
  });

  it("uses only the server-selected permission roles when supplied", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager", "Operator"],
      permissionRoles: ["Scoped Manager"],
    });
    const salesDocumentMeta = {
      name: "SalesDocument",
      fields: [],
      permissions: [
        { role: "Operator", read: true, write: true, create: true },
      ],
    } as unknown as DocTypeDefinition;

    expect(() => service.access(salesDocumentMeta, "read")).toThrow(
      /has no read permission on SalesDocument/,
    );
  });

  it("retains the selected role's permissions alongside other assigned roles", () => {
    const service = createService({
      user: "scoped.manager",
      roles: ["Scoped Manager", "Operator"],
      permissionRoles: ["Scoped Manager"],
    });

    expect(() => service.access(scopedDocumentMeta, "read")).not.toThrow();
  });

  it("preserves role-union behaviour when no selection is supplied", () => {
    const service = createService({
      user: "operator",
      roles: ["Scoped Manager", "Operator"],
    });
    const salesDocumentMeta = {
      name: "SalesDocument",
      fields: [],
      permissions: [
        { role: "Operator", read: true },
      ],
    } as unknown as DocTypeDefinition;

    expect(() => service.access(salesDocumentMeta, "read")).not.toThrow();
  });
});
