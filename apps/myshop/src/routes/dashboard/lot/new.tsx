import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { LotForm } from "@/features/lots/form";
import { callMethod } from "@/lib/call-method";
import { getCurrentUser } from "@/lib/auth-current-user";

type FormValues = Record<string, unknown>;

type CreateLotData = {
  doctype: DocTypeDefinition;
  defaultFactory: string | null;
  isFactoryUser: boolean;
};

export const Route = createFileRoute("/dashboard/lot/new")({
  loader: async (): Promise<CreateLotData> => {
    const [result, user] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>(
        "nodra.doctype.get",
        { name: "Lots" },
      ),
      getCurrentUser(),
    ]);

    if (!result.doctype) {
      throw new Error('DocType "Lots" is not registered.');
    }

    const isFactoryUser = Boolean(user?.roles.includes("Factory Manager"));
    return {
      doctype: result.doctype,
      defaultFactory: isFactoryUser ? user?.defaultFactory ?? null : null,
      isFactoryUser,
    };
  },

  component: CreateLotRoute,
});

function CreateLotRoute() {
  const { doctype, defaultFactory, isFactoryUser } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      await callMethod("document.create", {
        doctype: doctype.name,
        doc: values,
      });

      toast.success("Lot created successfully.");
      await navigate({ to: "/dashboard/lot", search: { page: 1, pageSize: 20 } });
      await router.invalidate();
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      doctype={doctype}
      mode="create"
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/lot", search: { page: 1, pageSize: 20 } })}

      initialValues={{
        entry_date: new Date().toLocaleDateString("en-CA"),
        arrival_date: new Date().toLocaleDateString("en-CA"),
        ...(isFactoryUser ? { factory: defaultFactory ?? "" } : {}),
      }}
    >
      {(form) => <LotForm form={form} factoryRestricted={isFactoryUser} />}
    </DocTypeFormTemplate>
  );
}
