import { Document } from "../core/document/document";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { File } from "../../doctypes/core/file/file";
import { Role } from "../../doctypes/core/role/role";
import { User } from "../../doctypes/core/user/user";

type ControllerModules = Record<string, Record<string, unknown>>;

type DocumentController = new (
  meta: DocTypeDefinition,
  data?: Record<string, unknown>,
) => Document;

/**
 * Controllers shipped with Nodra. Register these independently of application
 * discovery so framework lifecycle behavior is always available to consumers.
 */
const FRAMEWORK_CONTROLLER_MODULES: ControllerModules = {
  file: { File },
  role: { Role },
  user: { User },
};

/**
 * Registers DocType controller classes and creates document instances.
 *
 * Class names must match their DocType names. Application modules are applied
 * after framework modules so an application can deliberately override a
 * built-in controller.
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
    const allModules = {
      ...FRAMEWORK_CONTROLLER_MODULES,
      ...modules,
    };

    for (const mod of Object.values(allModules)) {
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
