import {
  authenticate,
  type MethodContext,
  type MethodRegistry,
  type ResolvedIdentity,
} from "../api/method";
import { extractSessionToken } from "../auth/session";
import { runWithSession } from "../orm/crud";
import type { NodraApp, NodraAppOptions } from "./nodra-app";

type MethodModules = Record<string, Record<string, unknown>>;

async function resolveMethodIdentity(
  app: NodraApp,
  ctx: MethodContext,
  resolveUserPermissions?: NodraAppOptions["resolveUserPermissions"],
): Promise<ResolvedIdentity | null> {
  const token = extractSessionToken(ctx.request.headers, "session_token");

  if (!token) return null;

  const session = await app.sessions.resolve(token);

  if (!session || session.subject.type !== "User") {
    return null;
  }

  const user = await app.asSystem(() =>
    app.orm.getDoc("User", session.subject.id),
  );

  if (!user.get("enabled")) return null;

  const rawRoles = user.get("roles") as Array<{ role: string }> | undefined;
  const roles = rawRoles?.map((item) => item.role).filter(Boolean) ?? [];

  // console.log("[AUTH DEBUG] Authenticated user:", {
  //   id: session.subject.id,
  //   name: user.get("name"),
  //   email: user.get("email"),
  //   userType: user.get("user_type"),
  //   rawRoles,
  //   resolvedRoles: roles,
  // });

  return {
    user: {
      email: String(user.get("email") ?? ""),
      fullName: String(user.get("full_name") ?? ""),
      userType: String(user.get("user_type") ?? ""),
      roles,
      ...(resolveUserPermissions?.(user, roles) ?? {}),
    },
    session,
  };
}

function registerGeneratedMethods(
  registry: MethodRegistry,
  modules: MethodModules,
): void {
  for (const [file, mod] of Object.entries(modules)) {
    for (const [name, fn] of Object.entries(mod)) {
      if (!/^register\w+Methods$/.test(name) || typeof fn !== "function") {
        continue;
      }

      (fn as (registry: MethodRegistry) => void)(registry);
    }
  }
}

export function registerAppMethods(
  app: NodraApp,
  modules: MethodModules = {},
  resolveUserPermissions?: NodraAppOptions["resolveUserPermissions"],
): void {
  app.methods.use(
    authenticate((ctx) => resolveMethodIdentity(app, ctx, resolveUserPermissions)),
  );

  app.methods.use((ctx, next) => {
    const { user, session } = ctx;

    if (!user || !session || session.subject.type !== "User") {
      return next();
    }

    return runWithSession(
      {
        user: session.subject.id,
        roles: user.roles,
        permissionRoles: user.permissionRoles,
        userPermissions: user.userPermissions,
        strictUserPermissions: user.strictUserPermissions,
        documentDefaults: user.documentDefaults,
      },
      () => next(),
    );
  });

  registerGeneratedMethods(app.methods, modules);
}
