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
import { getAssignedFactory, isFactoryUser } from "./factory-access";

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
  const rawRoles = user.get("roles");

  const roles = Array.isArray(rawRoles)
    ? rawRoles
        .map((item) =>
          typeof item === "string"
            ? item
            : (item as { role?: string })?.role,
        )
        .filter((role): role is string => typeof role === "string" && role.length > 0)
    : [];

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
  registry.use(async (ctx, next) => {
    const { user, session } = ctx;

    if (!user || !session || session.subject.type !== "User") {
      return next();
    }

    const assignedFactory = getAssignedFactory(user);
    let userPermissions:
      | { Factory: string[]; Lots?: string[] }
      | undefined;

    if (isFactoryUser(user)) {
      if (!assignedFactory) {
        throw new Error(
          "Your user account is not assigned to a Factory. Contact your administrator.",
        );
      }

      userPermissions = { Factory: [assignedFactory] };

      // Documents linked to Lots need the same factory boundary. Resolve the
      // allowed lot names only for methods operating on a DocType that links
      // to Lots, avoiding an extra query on unrelated requests.
      const doctype = String(ctx.args?.doctype ?? "").trim();
      const methodName = String(ctx.method ?? "");
      const methodNeedsLotScope = [
        "stock.get_location_balance",
        "stock.report.index",
        "tea-testing.daily-liquor-report",
        "dispatch.report.index",
        "salesinvoice.register_report",
      ].includes(methodName);

      if (doctype || methodNeedsLotScope) {
        const app = await getNodra();
        let linksToLots = methodNeedsLotScope;

        if (doctype) {
          const meta = app.registry.get(doctype);
          linksToLots ||= meta.fields.some((field) => {
            const options = (field as { options?: string }).options;
            if (field.fieldtype === "Link" && options === "Lots") return true;

            if (
              ((field.fieldtype === "Table" || (field.fieldtype as string) === "Table MultiSelect")) &&
              options
            ) {
              const childMeta = app.registry.get(options);
              return childMeta.fields.some(
                (childField) =>
                  childField.fieldtype === "Link" &&
                  (childField as { options?: string }).options === "Lots",
              );
            }

            return false;
          });
        }

        if (linksToLots) {
          if (assignedFactory) {
            const lots = await app.asSystem(() =>
              app.orm.getList("Lots", {
                filters: { factory: assignedFactory },
                fields: ["name"],
              }),
            );
            userPermissions.Lots = lots.map((lot) => lot.name);
          } else {
            userPermissions.Lots = [];
          }
        }
      }
    }

    return runWithSession(
      {
        user: session.subject.id,
        roles: user.roles,
        ...(userPermissions ? { userPermissions } : {}),
      },
      () => next(),
    );
  });

  // 3. Register generated DocType methods.
  registerGeneratedMethods(registry);
}
