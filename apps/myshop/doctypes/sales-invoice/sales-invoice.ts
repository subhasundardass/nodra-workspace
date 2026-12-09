/**
 * SalesInvoice DocType Controller
 *
 * Override the lifecycle hooks below for custom validation/behavior.
 * ORM operations (app.orm.insert/update/deleteDoc) call these automatically
 * — see the ORM's insert()/update() for the exact order they run in.
 */
import { Document } from "nodra/core/document/document";
import { getSession } from "nodra/orm/crud";

export class SalesInvoice extends Document {
  title!: string;

  // async beforeValidate(): Promise<void> {
  //   // throw a ValidationError here to reject bad input before it's saved
  // }

  // async beforeInsert(): Promise<void> {}

  async beforeInsert(): Promise<void> {
    const session = getSession();

    if (session?.roles?.includes("System Manager")) {
      this.set("docstatus", 51);
      this.set("workflow_state", "Confirmed");
    }

    // Add Transaction here
  }

  async beforeSave(): Promise<void> {}
  async afterSave(): Promise<void> {}
}
