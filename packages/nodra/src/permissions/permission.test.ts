import { describe, expect, it } from "vitest";
import { parseDocType } from "../core/doctype/schema";
import { hasPermission } from "./permission";

describe("selected permission roles", () => {
  const doctype = parseDocType({
    name: "Role Isolation Test",
    module: "Test",
    fields: [{ fieldname: "name", fieldtype: "Data", label: "Name" }],
    permissions: [
      { role: "Factory Manager", read: true },
      { role: "Operator", read: true, write: true },
    ],
  });

  it("does not inherit permissions from unselected roles", () => {
    expect(hasPermission(doctype, "write", {
      email: "factory@example.com",
      roles: ["Factory Manager", "Operator"],
      permissionRoles: ["Factory Manager"],
    })).toBe(false);
  });

  it("preserves normal additive role permissions without a selected role set", () => {
    expect(hasPermission(doctype, "write", {
      email: "operator@example.com",
      roles: ["Factory Manager", "Operator"],
    })).toBe(true);
  });
});
