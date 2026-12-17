import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { UserForm, type UserFormValues } from "@/features/master/user/form";
import { callMethod } from "@/lib/call-method";

type Role = { name: string };
type Factory = { name: string };
type LoaderResult = { roles: Role[]; factories: Factory[] };

export const Route = createFileRoute("/dashboard/user/new")({
  loader: async (): Promise<LoaderResult> => {
    const [rolesResult, factoriesResult] = await Promise.all([
      callMethod<{ roles: Role[] }>("roles.list", { limit: 200 }),
      callMethod<{ documents: Factory[] }>("document.list", {
        doctype: "Factory",
        limit: 200,
        offset: 0,
      }),
    ]);

    return {
      roles: rolesResult.roles ?? [],
      factories: factoriesResult.documents ?? [],
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const navigate = useNavigate();
  const { roles, factories } = Route.useLoaderData();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: UserFormValues) {
    setSaving(true);
    try {
      await callMethod("users.create", {
        ...values,
        default_factory: values.default_factory || null,
      });
      toast.success("User created successfully.");
      await navigate({ to: "/dashboard/user", search: { page: 1, pageSize: 20 } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create user.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <UserForm
      mode="create"
      roles={roles}
      factories={factories}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/user", search: { page: 1, pageSize: 20 } })}
    />
  );
}
