import { describe, expect, it } from "vitest";
import { User } from "./user";
import type { DocTypeDefinition } from "../../../src/core/doctype/schema";
import { verifyPassword } from "../../../src/auth/password";

const meta: DocTypeDefinition = {
  name: "User",
  module: "Core",
  naming_rule: "field",
  naming_field: "email",
  is_submittable: false,
  is_child: false,
  is_single: false,
  is_tree: false,
  is_virtual: false,
  fields: [
    { fieldname: "email", fieldtype: "Data", label: "Email" },
    { fieldname: "password", fieldtype: "Password", label: "Password" },
  ],
  permissions: [],
};

describe("User password lifecycle", () => {
  it("hashes a new password as Argon2id", async () => {
    const doc = new User(meta, { email: "test@example.com", password: "test-password-123" });

    await doc.beforeSave();

    const hash = String(doc.get("password"));
    expect(hash).toMatch(/^\$argon2id\$v=19\$/);
    await expect(verifyPassword(hash, "test-password-123")).resolves.toBe(true);
  });

  it("does not double-hash an existing Argon2id value", async () => {
    const doc = new User(meta, { email: "test@example.com", password: "test-password-123" });

    await doc.beforeSave();
    const firstHash = doc.get("password");
    await doc.beforeSave();

    expect(doc.get("password")).toBe(firstHash);
    await expect(verifyPassword(String(firstHash), "test-password-123")).resolves.toBe(true);
  });
});
