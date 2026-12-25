import { describe, expect, it } from "vitest";
import { parseDocType } from "../core/doctype/schema";
import {
  filterDocumentByFieldPermissions,
  getEditableFields,
  getVisibleFields,
  hasFieldPermission,
} from "./field-permission";

const doctype = parseDocType({
  name: "Permission Test",
  module: "Test",
  fields: [
    { fieldname: "name", fieldtype: "Data", label: "Name" },
    { fieldname: "public_note", fieldtype: "Data", label: "Public Note" },
    { fieldname: "internal_note", fieldtype: "Data", label: "Internal Note" },
    { fieldname: "readonly_note", fieldtype: "Data", label: "Read Only", read_only: true },
    { fieldname: "owner", fieldtype: "Data", label: "Owner" },
  ],
  field_permissions: [
    { role: "Sales", read: ["public_note"], write: ["public_note"] },
    { role: "Manager", read: ["internal_note"], write: ["internal_note", "readonly_note"] },
  ],
});

describe("field permissions across multiple roles", () => {
  const user = { email: "user@example.com", roles: ["Sales", "Manager"] };

  it("combines grants from every matching role", () => {
    expect(hasFieldPermission(doctype, "public_note", "read", user)).toBe(true);
    expect(hasFieldPermission(doctype, "internal_note", "read", user)).toBe(true);
    expect(getVisibleFields(doctype, user)).toEqual(["public_note", "internal_note"]);
  });

  it("does not allow writes to read-only fields", () => {
    expect(hasFieldPermission(doctype, "readonly_note", "write", user)).toBe(false);
    expect(getEditableFields(doctype, user)).toEqual(["public_note", "internal_note"]);
  });

  it("does not inherit field grants from roles outside the selected role set", () => {
    const scopedUser = {
      email: "factory@example.com",
      roles: ["Factory Manager", "Manager"],
      permissionRoles: ["Factory Manager"],
    };
    expect(hasFieldPermission(doctype, "internal_note", "read", scopedUser)).toBe(false);
    expect(getVisibleFields(doctype, scopedUser)).toEqual([]);
  });

  it("evaluates conditional grants against the document", () => {
    const conditional = parseDocType({
      name: "Conditional Permission Test",
      module: "Test",
      fields: [
        { fieldname: "amount", fieldtype: "Float", label: "Amount" },
      ],
      field_permissions: [
        { role: "Reviewer", read: ["amount"], write: [], condition: "doc.amount < 100" },
      ],
    });
    const reviewer = { email: "reviewer@example.com", roles: ["Reviewer"] };

    expect(hasFieldPermission(conditional, "amount", "read", reviewer, { amount: 50 })).toBe(true);
    expect(hasFieldPermission(conditional, "amount", "read", reviewer, { amount: 150 })).toBe(false);
    expect(getVisibleFields(conditional, reviewer)).toEqual([]);
    expect(filterDocumentByFieldPermissions(conditional, { amount: 150 }, reviewer)).toEqual({});
  });
});
