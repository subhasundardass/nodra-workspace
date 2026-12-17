import { Document } from "../core/document/document";
import type { DocTypeDefinition } from "../core/doctype/schema";

type ControllerModules = Record<string, Record<string, unknown>>;

type DocumentController = new (
  meta: DocTypeDefinition,
  data?: Record<string, unknown>,
) => Document;

/**
 * Registers DocType controller classes and creates document instances.
 *
 * Controller class names must match their DocType names:
 * Brand -> export class Brand extends Document
 */
function normalizeControllerName(name: string): string {
  return name.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

export class DocTypeControllerRegistry {
  private readonly controllers = new Map<string, DocumentController>();

  registerModules(
    doctypes: DocTypeDefinition[],
    modules: ControllerModules,
  ): void {
    const controllersByName = new Map<string, DocumentController>();

    for (const mod of Object.values(modules)) {
      for (const [name, value] of Object.entries(mod)) {
        if (typeof value !== "function") {
          continue;
        }

        const prototype = value.prototype;

        if (
          !prototype ||
          (prototype !== Document.prototype && !(prototype instanceof Document))
        ) {
          continue;
        }

        controllersByName.set(normalizeControllerName(name), value as DocumentController);
      }
    }

    for (const doctype of doctypes) {
      const controller = controllersByName.get(normalizeControllerName(doctype.name));

      if (controller) {
        this.controllers.set(normalizeControllerName(doctype.name), controller);
      }
    }
  }

  create(
    meta: DocTypeDefinition,
    data: Record<string, unknown> = {},
  ): Document {
    const Controller = this.controllers.get(normalizeControllerName(meta.name));

    if (!Controller) {
      return new Document(meta, data);
    }

    return new Controller(meta, data);
  }

  has(doctype: string): boolean {
    return this.controllers.has(normalizeControllerName(doctype));
  }
}
