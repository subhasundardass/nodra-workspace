import dotenv from "dotenv";
import { resolve } from "node:path";
import { createGetNodra } from "nodra/app";
import { loadConfig } from "nodra/core/config";

dotenv.config({
  path: resolve(process.cwd(), "apps/myshop/.env"),
});
// Discover application DocType controllers.
const controllerModules = import.meta.glob<Record<string, unknown>>(
  "../../doctypes/*/*.ts",
  { eager: true },
);

// Discover application methods.
const methodModules = import.meta.glob<Record<string, unknown>>(
  "./methods/*.ts",
  { eager: true },
);

// Discover application workflow hooks.
const workflowHookModules = import.meta.glob<Record<string, unknown>>(
  "./hooks/*.ts",
  { eager: true },
);

// Config
const config = await loadConfig(process.cwd());

//--Nodra App
export const getNodra = createGetNodra({
  config,
  controllerModules,
  methodModules,
  workflowHookModules,
  sessionKeyPrefix: process.env.SESSION_PREFIX ?? "nodra",
  resolveUserPermissions: (user, roles) => {
    const hasGlobalRole = roles.some((role) =>
      ["System Manager", "Administrator", "Office Administrator"].includes(role),
    );
    if (!roles.includes("Factory Manager") || hasGlobalRole) {
      return undefined;
    }

    const assignedFactory = user.get("default_factory");
    return {
      userPermissions: {
        Factory: assignedFactory ? [String(assignedFactory)] : [],
      },
      permissionRoles: ["Factory Manager"],
      strictUserPermissions: ["Factory"],
      ...(assignedFactory
        ? { documentDefaults: { Lots: { factory: String(assignedFactory) } } }
        : {}),
    };
  },
});
