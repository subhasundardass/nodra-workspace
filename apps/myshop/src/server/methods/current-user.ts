import type { MethodRegistry } from "nodra/api/method";
import { getNodra } from "../nodra-app";

export function registerCurrentUserMethods(registry: MethodRegistry): void {
  registry.register(
    "app.auth.me",
    async (ctx) => {
      if (!ctx.user || !ctx.session || ctx.session.subject.type !== "User") {
        return { authenticated: false };
      }

      const app = await getNodra();
      const userId = ctx.session.subject.id;

      const user = await app.asSystem(() => app.orm.getDoc("User", userId));

      return {
        authenticated: true,
        user: {
          ...ctx.user,
          defaultFactory: user.get("default_factory")
            ? String(user.get("default_factory"))
            : null,
        },
      };
    },
    { requireAuth: true },
  );
}
