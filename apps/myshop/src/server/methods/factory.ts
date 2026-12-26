/**
 * Factory lookup methods used by factory-scoped forms.
 */
import type { MethodRegistry } from "nodra";
import { PermissionError } from "nodra";
import { getNodra } from "../nodra-app";
import { getAssignedFactory, isFactoryUser } from "../factory-access";

export function registerFactoryMethods(registry: MethodRegistry): void {
  registry.register(
    "factory.options",
    async (ctx) => {
      const user = ctx.user as
        | { roles?: string[]; defaultFactory?: string | null }
        | null;
      if (!user || !isFactoryUser(user)) {
        throw new PermissionError(
          "Factory",
          "read",
          "This lookup is only available to factory users.",
        );
      }

      const assignedFactory = getAssignedFactory(user);
      if (!assignedFactory) return { items: [] };

      const query = String(ctx.args.query ?? "").trim().toLowerCase();
      const selectedName = String(ctx.args.selectedName ?? "").trim();
      if (selectedName && selectedName !== assignedFactory) {
        return { items: [] };
      }

      const app = await getNodra();
      const factory = await app.asSystem(() =>
        app.orm.getDoc("Factory", assignedFactory),
      );
      const label = String(factory.get("factory_name") ?? factory.name);

      if (
        query &&
        !assignedFactory.toLowerCase().includes(query) &&
        !label.toLowerCase().includes(query)
      ) {
        return { items: [] };
      }

      return {
        items: [{ name: assignedFactory, label }],
      };
    },
    { requireAuth: true },
  );
}
