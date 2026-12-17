/**
 * Dispatches controller lifecycle methods and configured DocType event hooks.
 *
 * Keeping hook execution separate from persistence makes the ORM lifecycle
 * easier to follow while preserving the caller's transaction boundary.
 */

import type { DocTypeRegistry } from "../../core/doctype/registry";
import type { Document } from "../../core/document/document";
import type { ORMOptions } from "../types";

export class DocumentLifecycleHooks {
  constructor(
    private readonly registry: DocTypeRegistry,
    private readonly eventHandler: ORMOptions["documentEventHooks"],
  ) {}

  async callController(doc: Document, name: string): Promise<void> {
    const fn = (doc as unknown as Record<string, unknown>)[name];
    if (typeof fn === "function") {
      await (fn as () => Promise<void>).call(doc);
    }
  }

  async beforeInsert(doc: Document): Promise<void> {
    await this.callController(doc, "beforeInsert");
    await this.runEvent(doc, "before_insert");
    await this.callController(doc, "beforeSave");
    await this.runEvent(doc, "before_save");
  }

  async afterInsert(doc: Document): Promise<void> {
    await this.callController(doc, "afterSave");
    await this.runEvent(doc, "after_save");
    await this.callController(doc, "afterInsert");
    await this.runEvent(doc, "after_insert");
    await this.runEvent(doc, "on_update");
  }

  async beforeUpdate(doc: Document): Promise<void> {
    await this.callController(doc, "beforeSave");
    await this.runEvent(doc, "before_save");
  }

  async afterUpdate(doc: Document): Promise<void> {
    await this.callController(doc, "afterSave");
    await this.runEvent(doc, "after_save");
    await this.runEvent(doc, "on_update");
  }

  async beforeSubmit(doc: Document): Promise<void> {
    await this.callController(doc, "beforeSubmit");
    await this.runEvent(doc, "before_submit");
  }

  async afterSubmit(doc: Document): Promise<void> {
    await this.callController(doc, "afterSave");
    await this.runEvent(doc, "after_save");
    await this.callController(doc, "onSubmit");
    await this.runEvent(doc, "on_submit");
  }

  async beforeCancel(doc: Document): Promise<void> {
    await this.callController(doc, "beforeCancel");
    await this.runEvent(doc, "before_cancel");
  }

  async afterCancel(doc: Document): Promise<void> {
    await this.callController(doc, "onCancel");
    await this.runEvent(doc, "on_cancel");
  }

  async beforeDelete(doc: Document): Promise<void> {
    await this.callController(doc, "beforeDelete");
    await this.runEvent(doc, "before_delete");
  }

  async afterDelete(doc: Document): Promise<void> {
    await this.callController(doc, "afterDelete");
    await this.runEvent(doc, "after_delete");
  }

  async onChange(doc: Document): Promise<void> {
    await this.callController(doc, "onChange");
  }

  /**
   * Execute the configured application hook and apply supported mutations
   * back to the live Document instance.
   */
  async runEvent(doc: Document, event: string): Promise<void> {
    if (!this.eventHandler) return;

    const data = doc.getData();
    await this.eventHandler(doc.doctype, event, data);

    const meta = this.registry.get(doc.doctype);
    const allowed = new Set([
      "owner",
      "creation",
      "modified",
      "modified_by",
      "docstatus",
      "idx",
      ...meta.fields.map((field) => field.fieldname),
    ]);

    for (const [fieldname, value] of Object.entries(data)) {
      if (allowed.has(fieldname)) {
        doc.set(fieldname, value);
      }
    }
  }
}
