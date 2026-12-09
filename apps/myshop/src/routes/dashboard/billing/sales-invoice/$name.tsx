import { useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";

import { callMethod } from "@/lib/call-method";
import { SalesInvoiceForm } from "@/features/salesinvoice/create-invoice";

type FormValues = Record<string, unknown>;
type DocumentRecord = Record<string, unknown>;

type LoaderData = {
  doctype: DocTypeDefinition;
  doc: DocumentRecord;
};

export const Route = createFileRoute("/dashboard/billing/sales-invoice/$name")({
  loader: async ({ params }): Promise<LoaderData> => {
    const [doctypeResult, docResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "SalesInvoice",
      }),

      callMethod<{ document: DocumentRecord }>("document.get", {
        doctype: "SalesInvoice",
        name: params.name,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "SalesInvoice" is not registered.');
    }

    if (!docResult.document) {
      throw new Error(`Sales Invoice "${params.name}" was not found.`);
    }

    return {
      doctype: doctypeResult.doctype,
      doc: docResult.document,
    };
  },

  component: SalesInvoiceDetailRoute,
});

function SalesInvoiceDetailRoute() {
  const { doctype, doc } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      const { name, owner, creation, modified, modified_by, ...updatedDoc } =
        values;

      function cleanDocument(value: unknown): unknown {
        if (Array.isArray(value)) {
          return value.map(cleanDocument).filter((item) => item !== undefined);
        }

        if (value && typeof value === "object") {
          const entries = Object.entries(value);

          if (entries.length === 0) return undefined;

          return Object.fromEntries(
            entries
              .map(([key, item]) => [key, cleanDocument(item)] as const)
              .filter(([, item]) => item !== undefined),
          );
        }

        return value;
      }

      const cleanedDoc = cleanDocument(updatedDoc);

      await callMethod("document.update", {
        doctype: doctype.name,
        name: String(name ?? doc.name ?? ""),
        doc: cleanedDoc,
      });

      toast.success("Sales Invoice updated successfully.");

      await navigate({
        to: "/dashboard/billing/sales-invoice",
      });
      await router.invalidate();
    } catch (error) {
      console.error("SALES INVOICE UPDATE ERROR:", error);
      toast.error("Failed to update Sales Invoice.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Edit Sales Invoice"
      doctype={doctype}
      mode="edit"
      initialValues={doc}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/billing/sales-invoice" })}
      onWorkflowAction={async (action) => {
        if (action === "Confirm") {
          await navigate({ to: "/dashboard/billing/sales-invoice" });
          await router.invalidate();
        }
      }}
    >
      {(form) => (
        <SalesInvoiceForm
          form={form}
          buyer={String(doc.buyer ?? "")}
          broker={String(doc.broker ?? "")}
          invoiceName={String(doc.name ?? "")}
        />
      )}
    </DocTypeFormTemplate>
  );
}
