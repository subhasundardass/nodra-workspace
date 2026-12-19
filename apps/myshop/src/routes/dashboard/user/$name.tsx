import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { UserForm } from "@/features/master/user/form";
import { callMethod } from "@/lib/call-method";

type FormValues = Record<string, unknown>;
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
type LoaderData = {
  doctype: DocTypeDefinition;
  user: UserRecord;
  roles: Role[];
  factories: Factory[];
};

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
    const [doctypeResult, userResult, rolesResult, factoriesResult] =
      await Promise.all([
        callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
          name: "User",
        }),
        callMethod<{ user: UserRecord }>("users.get", { name: params.name }),
        callMethod<{ roles: Role[] }>("roles.list", { limit: 200 }),
        callMethod<{ documents: Factory[] }>("document.list", {
          doctype: "Factory",
          fields: ["name"],
          limit: 200,
          offset: 0,
        }),
      ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "User" is not registered.');
    }

    if (!userResult.user) {
      throw new Error(`User "${params.name}" was not found.`);
    }

    return {
      doctype: doctypeResult.doctype,
      user: userResult.user,
      roles: rolesResult.roles ?? [],
      factories: factoriesResult.documents ?? [],
    };
  },
  component: EditUserRoute,
});

function EditUserRoute() {
  const { doctype, user, roles, factories } = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      await callMethod("users.update", {
        name: user.name,
        first_name: String(values.first_name ?? "").trim(),
        last_name: String(values.last_name ?? "").trim(),
        user_type: values.user_type,
        default_factory: values.default_factory || null,
        enabled: values.enabled === true,
        roles: Array.isArray(values.roles) ? values.roles : [],
        ...(values.password
          ? { password: String(values.password) }
          : {}),
      });

      toast.success("User updated successfully.");
      await navigate({
        to: "/dashboard/user",
        search: { page: 1, pageSize: 20 },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update user.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title={`Edit User: ${user.name}`}
      doctype={doctype}
      mode="edit"
      initialValues={{
        name: user.name,
        email: user.email,
        first_name: user.first_name ?? "",
        last_name: user.last_name ?? "",
        user_type:
          user.user_type === "Website User" ? "Website User" : "System User",
        default_factory: user.default_factory ?? "",
        enabled: user.enabled ?? false,
        roles: roleNames(user.roles),
        password: "",
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() =>
        navigate({
          to: "/dashboard/user",
          search: { page: 1, pageSize: 20 },
        })
      }
    >
      {(form) => (
        <UserForm
          form={form}
          mode="edit"
          roles={roles}
          factories={factories}
        />
      )}
    </DocTypeFormTemplate>
  );
}
