/**
 * Runs the validation phase of a document lifecycle.
 *
 * Controller hooks, configured DocType events, and framework metadata
 * validation execute in a single, explicit order. Persistence and transaction
 * ownership remain with the ORM.
 */

import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { validateDocument } from "../../core/validation/validator";
import type { DocumentLifecycleHooks } from "./document-hooks";

export class DocumentValidationLifecycle {
  constructor(private readonly hooks: DocumentLifecycleHooks) {}

  async validate(doc: Document, meta: DocTypeDefinition): Promise<void> {
    await this.hooks.runEvent(doc, "before_validate");
    await this.hooks.callController(doc, "beforeValidate");
    await this.hooks.callController(doc, "validate");
    await this.hooks.runEvent(doc, "validate");
    validateDocument(doc, meta);
  }
}
