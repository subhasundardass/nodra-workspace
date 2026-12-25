/**
 * Whitelisted server methods, callable via POST /api/method/:methodPath.
 */

import {
  authenticate,
  type MethodContext,
  type MethodRegistry,
  type ResolvedIdentity,
} from "nodra/api/method";
import { extractSessionToken } from "nodra/auth";
import { runWithSession } from "nodra/orm/crud";
import { getNodra } from "./nodra-app";

type AppMethodUser = ResolvedIdentity["user"] & {
  defaultFactory: string | null;
};

type AppResolvedIdentity = Omit<ResolvedIdentity, "user"> & {
  user: AppMethodUser;
};
/**
 * Resolve the authenticated user from the session token.
 */
async function resolveMethodIdentity(
  ctx: MethodContext,
): Promise<AppResolvedIdentity | null> {
  const token = extractSessionToken(ctx.request.headers, "session_token");

  if (!token) {
    console.log("[auth failure]", {
      method: ctx.method,
      reason: "No session token",
    });
    return null;
  }

  const app = await getNodra();
  const session = await app.sessions.resolve(token);

  if (!session) {
    console.log("[auth failure]", {
      method: ctx.method,
      reason: "Session not found",
    });
    return null;
  }

  if (session.subject.type !== "User") {
    console.log("[auth failure]", {
      method: ctx.method,
      reason: "Unexpected session subject",
      subjectType: session.subject.type,
    });
    return null;
  }

  // Load the authenticated User document.
  const user = await app.asSystem(() =>
    app.orm.getDoc("User", session.subject.id),
  );

  if (!user.get("enabled")) {
    console.log("[auth failure]", {
      method: ctx.method,
      reason: "User disabled",
    });
    return null;
  }

  // Resolve user roles.
  const rawRoles = user.get("roles") as Array<{ role: string }> | undefined;

  const roles = rawRoles?.map((item) => item.role).filter(Boolean) ?? [];

  return {
    user: {
      email: String(user.get("email") ?? ""),
      fullName: String(user.get("full_name") ?? ""),
      userType: String(user.get("user_type") ?? ""),

      // Factory assigned to this user.
      defaultFactory: user.get("default_factory")
        ? String(user.get("default_factory"))
        : null,

      roles,
    },
    session,
  };
}

/**
 * Auto-load every ./methods/*.ts file.
 * Any exported function named register<Something>Methods is called once.
 */
const methodModules = import.meta.glob("./methods/*.ts", {
  eager: true,
}) as Record<string, Record<string, unknown>>;

function registerGeneratedMethods(registry: MethodRegistry): void {
  for (const mod of Object.values(methodModules)) {
    for (const [name, fn] of Object.entries(mod)) {
      if (/^register\w+Methods$/.test(name) && typeof fn === "function") {
        (fn as (r: MethodRegistry) => void)(registry);
      }
    }
  }
}

/**
 * Register application-level methods and middleware.
 */
export function registerAppMethods(registry: MethodRegistry): void {
  // 1. Authenticate the request.
  registry.use(authenticate(resolveMethodIdentity));

  // 2. Establish ORM session context.
  registry.use((ctx, next) => {
    const { user, session } = ctx;

    if (!user || !session || session.subject.type !== "User") {
      return next();
    }

    const appUser = user as AppMethodUser;
    const hasGlobalRole = appUser.roles.some((role) =>
      ["System Manager", "Administrator", "Office Administrator"].includes(role),
    );
    const isFactoryManager =
      appUser.roles.includes("Factory Manager") && !hasGlobalRole;

    const factoryScope = isFactoryManager
      ? { Factory: appUser.defaultFactory ? [appUser.defaultFactory] : [] }
      : undefined;

    return runWithSession(
      {
        user: session.subject.id,
        roles: appUser.roles,
        ...(factoryScope
          ? {
              userPermissions: factoryScope,
              strictUserPermissions: ["Factory"],
            }
          : {}),
      },
      () => next(),
    );
  });

  // 3. Register generated DocType methods.
  registerGeneratedMethods(registry);
}
