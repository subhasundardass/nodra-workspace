import { describe, expect, it } from "vitest";
import { Document } from "./document";
import type { DocTypeDefinition } from "../doctype/schema";

const meta: DocTypeDefinition = {
  name: "Document Test",
  module: "Test",
  naming_rule: "field",
  naming_field: "name",
  is_submittable: false,
  is_child: false,
  is_single: false,
  is_tree: false,
  is_virtual: false,
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "posting_date", fieldtype: "Date", label: "Posting Date" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Document Test Item" },
  ],
  permissions: [],
};

describe("Document state and change tracking", () => {
  it("treats a new, unsaved document as dirty", () => {
    const doc = new Document(meta);

    expect(doc.isNew()).toBe(true);
    expect(doc.isDirty()).toBe(true);
  });

  it("starts clean and reports scalar changes", () => {
    const doc = new Document(meta, { name: "DOC-001", title: "Draft", _isNew: false });

    expect(doc.isDirty()).toBe(false);
    doc.set("title", "Updated");

    expect(doc.isDirty()).toBe(true);
    expect(doc.hasChanged("title")).toBe(true);
    expect(doc.getChanges()).toEqual({ title: "Updated" });
    expect(doc.getPrevious("title")).toBe("Draft");
  });

  it("detects in-place changes to nested child rows", () => {
    const doc = new Document(meta, {
      name: "DOC-002",
      items: [{ item_code: "TEA-001", quantity: 10 }],
      _isNew: false,
    });

    (doc.get("items") as Array<{ quantity: number }>)[0]!.quantity = 12;

    expect(doc.isDirty()).toBe(true);
    expect(doc.getChangedFields()).toContain("items");
    expect(doc.getChanges()).toEqual({
      items: [{ item_code: "TEA-001", quantity: 12 }],
    });
  });

  it("normalizes Date fields consistently when values are set", () => {
    const doc = new Document(meta, { name: "DOC-003", _isNew: false });

    doc.set("posting_date", new Date("2026-12-15T12:00:00.000Z"));

    expect(doc.get("posting_date")).toBe("2026-12-15");
    expect(doc.isDirty()).toBe(true);
  });

  it("returns to a clean state after markAsClean", () => {
    const doc = new Document(meta, { name: "DOC-004", title: "Before", _isNew: false });
    doc.set("title", "After");
    doc.markAsClean();

    expect(doc.isDirty()).toBe(false);
    expect(doc.getChanges()).toEqual({});
  });

  it("returns detached snapshots from getChanges", () => {
    const doc = new Document(meta, {
      name: "DOC-005",
      items: [{ item_code: "TEA-001" }],
      _isNew: false,
    });
    doc.set("title", "Changed");

    const changes = doc.getChanges();
    const changedItems = changes.items as Array<{ item_code: string }> | undefined;
    if (changedItems) changedItems[0]!.item_code = "MUTATED";

    expect((doc.get("items") as Array<{ item_code: string }>)[0]!.item_code).toBe("TEA-001");
  });
});

describe("Document submit and cancel lifecycle hooks", () => {
  it("exposes overridable hooks for submit and cancel operations", async () => {
    const calls: string[] = [];

    class TestDocument extends Document {
      override async beforeSubmit(): Promise<void> {
        calls.push("beforeSubmit");
      }

      override async onSubmit(): Promise<void> {
        calls.push("onSubmit");
      }

      override async beforeCancel(): Promise<void> {
        calls.push("beforeCancel");
      }

      override async onCancel(): Promise<void> {
        calls.push("onCancel");
      }
    }

    const doc = new TestDocument(meta);

    await doc.beforeSubmit();
    await doc.onSubmit();
    await doc.beforeCancel();
    await doc.onCancel();

    expect(calls).toEqual([
      "beforeSubmit",
      "onSubmit",
      "beforeCancel",
      "onCancel",
    ]);
  });
});
