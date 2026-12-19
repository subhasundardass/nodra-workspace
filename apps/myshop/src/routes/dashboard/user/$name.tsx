import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { UserForm, type UserFormValues } from "@/features/master/user/form";
import { callMethod } from "@/lib/call-method";

type Role = { name: string };
type Factory = { name: string };
type UserRecord = {
  name: string;
  email: string;
  first_name?: string;
  last_name?: string;
  user_type?: "System User" | "System Manager" | "Website User";
  enabled?: boolean;
  default_factory?: string | null;
  roles?: ({ role?: string } | string)[] | string | null;
};
type LoaderData = { user: UserRecord; roles: Role[]; factories: Factory[] };

function roleNames(roles: UserRecord["roles"]): string[] {
  if (Array.isArray(roles)) {
    return roles
      .map((item) => (typeof item === "string" ? item : item.role))
      .filter((role): role is string => Boolean(role));
  }
  return typeof roles === "string"
    ? roles.split(",").map((role) => role.trim()).filter(Boolean)
    : [];
}

export const Route = createFileRoute("/dashboard/user/$name")({
  loader: async ({ params }): Promise<LoaderData> => {
    const [userResult, rolesResult, factoriesResult] = await Promise.all([
      callMethod<{ user: UserRecord }>("users.get", { name: params.name }),
      callMethod<{ roles: Role[] }>("roles.list", { limit: 200 }),
      callMethod<{ documents: Factory[] }>("document.list", {
        doctype: "Factory",
        limit: 200,
        offset: 0,
      }),
    ]);

    if (!userResult.user) {
      throw new Error(`User "${params.name}" was not found.`);
    }

    return {
      user: userResult.user,
      roles: rolesResult.roles ?? [],
      factories: factoriesResult.documents ?? [],
    };
  },
  component: UserEditRoute,
});

function UserEditRoute() {
  const { user, roles, factories } = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: UserFormValues) {
    setSaving(true);
    try {
      await callMethod("users.update", {
        name: user.name,
        first_name: values.first_name,
        last_name: values.last_name,
        user_type: values.user_type,
        default_factory: values.default_factory || null,
        enabled: values.enabled,
        roles: values.roles,
        ...(values.password ? { password: values.password } : {}),
      });
      toast.success("User updated successfully.");
      await navigate({ to: "/dashboard/user", search: { page: 1, pageSize: 20 } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update user.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <UserForm
      mode="edit"
      roles={roles}
      factories={factories}
      initialValues={{
        email: user.email,
        first_name: user.first_name ?? "",
        last_name: user.last_name ?? "",
        user_type: user.user_type === "Website User" ? "Website User" : "System User",
        default_factory: user.default_factory ?? "",
        enabled: user.enabled ?? false,
        roles: roleNames(user.roles),
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/user", search: { page: 1, pageSize: 20 } })}
    />
  );
}
