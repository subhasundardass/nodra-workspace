import { describe, expect, it } from "vitest";
import { DocTypeControllerRegistry } from "./controller-registry";
import { Document } from "../core/document/document";
import { User } from "../../doctypes/core/user/user";
import type { DocTypeDefinition } from "../core/doctype/schema";

const meta: DocTypeDefinition = {
  name: "Test Record",
  module: "Test",
  naming_rule: "autoincrement",
  is_submittable: false,
  is_child: false,
  is_single: false,
  is_tree: false,
  is_virtual: false,
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
  permissions: [],
};

const userMeta: DocTypeDefinition = {
  ...meta,
  name: "User",
  fields: [
    { fieldname: "email", fieldtype: "Data", label: "Email" },
    { fieldname: "password", fieldtype: "Password", label: "Password" },
  ],
};

class TestRecord extends Document {
  controllerMethod(): string {
    return "controller";
  }
}

class UnrelatedClass {
  value = true;
}

describe("DocTypeControllerRegistry", () => {
  it("registers framework controllers without application discovery", () => {
    const registry = new DocTypeControllerRegistry();
    registry.registerModules([userMeta], {});

    expect(registry.has("User")).toBe(true);
    expect(registry.create(userMeta)).toBeInstanceOf(User);
  });

  it("registers a Document subclass by its DocType class name", () => {
    const registry = new DocTypeControllerRegistry();
    registry.registerModules([meta], {
      "./test_record": { TestRecord },
    });

    expect(registry.has("Test Record")).toBe(true);
  });

  it("constructs the registered controller with metadata and data", () => {
    const registry = new DocTypeControllerRegistry();
    registry.registerModules([meta], {
      "./test_record": { TestRecord },
    });

    const doc = registry.create(meta, { name: "TEST-001", title: "Example" });

    expect(doc).toBeInstanceOf(TestRecord);
    expect(doc.get("title")).toBe("Example");
    expect((doc as TestRecord).controllerMethod()).toBe("controller");
  });

  it("falls back to the base Document when no controller is registered", () => {
    const registry = new DocTypeControllerRegistry();
    const doc = registry.create(meta, { name: "TEST-001" });

    expect(doc).toBeInstanceOf(Document);
    expect(doc).not.toBeInstanceOf(TestRecord);
    expect(registry.has("Test Record")).toBe(false);
  });

  it("ignores unrelated exported classes and non-function exports", () => {
    const registry = new DocTypeControllerRegistry();
    registry.registerModules([meta], {
      "./test_record": {
        TestRecord: UnrelatedClass,
        helper: "not a controller",
      },
    });

    expect(registry.has("Test Record")).toBe(false);
    expect(registry.create(meta)).toBeInstanceOf(Document);
  });

  it("does not register controllers for DocTypes absent from metadata", () => {
    const registry = new DocTypeControllerRegistry();
    registry.registerModules([], {
      "./test_record": { TestRecord },
    });

    expect(registry.has("Test Record")).toBe(false);
  });
});
