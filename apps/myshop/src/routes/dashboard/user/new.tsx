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
type LoaderData = {
  doctype: DocTypeDefinition;
  roles: Role[];
  factories: Factory[];
};

export const Route = createFileRoute("/dashboard/user/new")({
  loader: async (): Promise<LoaderData> => {
    const [doctypeResult, rolesResult, factoriesResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "User",
      }),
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

    return {
      doctype: doctypeResult.doctype,
      roles: rolesResult.roles ?? [],
      factories: factoriesResult.documents ?? [],
    };
  },
  component: CreateUserRoute,
});

function CreateUserRoute() {
  const { doctype, roles, factories } = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      await callMethod("users.create", {
        email: String(values.email ?? "")
          .trim()
          .toLowerCase(),
        first_name: String(values.first_name ?? "").trim(),
        last_name: String(values.last_name ?? "").trim(),
        password: String(values.password ?? ""),
        user_type: values.user_type,
        default_factory: values.default_factory || null,
        enabled: values.enabled === true,
        roles: Array.isArray(values.roles) ? values.roles : [],
      });

      toast.success("User created successfully.");
      await navigate({
        to: "/dashboard/user",
        search: { page: 1, pageSize: 20 },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create user.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Create User"
      doctype={doctype}
      mode="create"
      initialValues={{
        email: "",
        first_name: "",
        last_name: "",
        user_type: "System Manager",
        default_factory: "",
        password: "",
        enabled: true,
        roles: [],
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
          mode="create"
          roles={roles}
          factories={factories}
        />
      )}
    </DocTypeFormTemplate>
  );
}
