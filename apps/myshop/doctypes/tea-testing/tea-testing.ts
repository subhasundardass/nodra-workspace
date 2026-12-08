/**
 * TeaTesting DocType Controller
 *
 * Override the lifecycle hooks below for custom validation/behavior.
 * ORM operations (app.orm.insert/update/deleteDoc) call these automatically
 * — see the ORM's insert()/update() for the exact order they run in.
 */
import { Document } from "nodra/core/document/document";
import { getSession } from "nodra/orm/crud";

export class TeaTesting extends Document {
  title!: string;

  // async beforeValidate(): Promise<void> {
  //   // throw a ValidationError here to reject bad input before it's saved
  // }

  async beforeSave(): Promise<void> {
    const session = getSession();

    if (
      session?.roles?.includes("System Manager") ||
      session?.roles?.includes("Administrator")
    ) {
      this.set("docstatus", 51);
      this.set("workflow_state", "Confirmed");
    }
  }
  async afterSave(): Promise<void> {
    const session = getSession();

    if (
      session?.roles?.includes("System Manager") ||
      session?.roles?.includes("Administrator")
    ) {
      this.set("docstatus", 51);
      this.set("workflow_state", "Confirmed");
    }
  }

  async beforeInsert(): Promise<void> {
    const session = getSession();

    if (
      session?.roles?.includes("System Manager") ||
      session?.roles?.includes("Administrator")
    ) {
      this.set("docstatus", 51);
      this.set("workflow_state", "Confirmed");
    }
  }
  /**
   * Validate TeaTesting data before insert or update.
   */
  async beforeValidate(): Promise<void> {
    const lot = this.get("lot");
    const sampleDate = this.get("sample_date");
    const qualityScore = this.get("quality_score");

    if (typeof lot !== "string" || !lot.trim()) {
      throw new Error("Lot is required.");
    }

    if (!sampleDate) {
      throw new Error("Testing Date is required.");
    }

    if (
      qualityScore !== undefined &&
      qualityScore !== null &&
      qualityScore !== ""
    ) {
      const score = Number(qualityScore);

      if (!Number.isFinite(score) || score < 0 || score > 10) {
        throw new Error("Quality Score must be between 0 and 10.");
      }
    }
  }
}
