import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { StockTransferForm } from "@/features/inventory/stock-transfer/form";
import { callMethod } from "@/lib/call-method";

type DocumentRecord = Record<string, unknown>;
type FormValues = Record<string, unknown>;

type EditData = {
  doctype: DocTypeDefinition;
  document: DocumentRecord;
};

const SYSTEM_FIELDS = [
  "name",
  "owner",
  "creation",
  "modified",
  "modified_by",
  "docstatus",
  "idx",
  "parent",
  "parenttype",
  "parentfield",
];

function cleanDocument(data: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(data).filter(([key]) => !SYSTEM_FIELDS.includes(key)),
  );
}

function normalizeDate(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export const Route = createFileRoute(
  "/dashboard/inventory/stock-transfer/$name",
)({
  loader: async ({ params }): Promise<EditData> => {
    const [doctypeResult, documentResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "StockTransfer",
      }),
      callMethod<{ document: DocumentRecord }>("document.get", {
        doctype: "StockTransfer",
        name: params.name,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "StockTransfer" is not registered.');
    }

    if (!documentResult.document) {
      throw new Error(`Stock Transfer "${params.name}" was not found.`);
    }

    return {
      doctype: doctypeResult.doctype,
      document: documentResult.document,
    };
  },

  component: EditStockTransferRoute,
});

function EditStockTransferRoute() {
  const { doctype, document } = Route.useLoaderData();
  const { name } = Route.useParams();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      const items = Array.isArray(values.transfer_items)
        ? (values.transfer_items as Record<string, unknown>[])
        : [];

      if (!items.length) {
        toast.error("Please select at least one Lot.");
        return;
      }

      for (const item of items) {
        const transferBags = Number(item.transfer_bags ?? 0);
        const availableBags = Number(item.available_bags ?? 0);

        if (
          !Number.isInteger(transferBags) ||
          transferBags <= 0 ||
          transferBags > availableBags
        ) {
          toast.error(`Invalid transfer bags for Lot ${item.lot}.`);
          return;
        }
      }

      const cleanItems = items.map(cleanDocument);

      const doc = {
        ...cleanDocument(values),
        transfer_date: normalizeDate(values.transfer_date),
        dispatch_date: normalizeDate(values.dispatch_date),
        received_date: normalizeDate(values.received_date),
        received_bags: Number(values.received_bags ?? 0),
        received_quantity: Number(values.received_quantity ?? 0),
        bags: cleanItems.reduce(
          (sum, item) => sum + Number(item.transfer_bags ?? 0),
          0,
        ),
        quantity: Number(
          cleanItems
            .reduce((sum, item) => sum + Number(item.transfer_quantity ?? 0), 0)
            .toFixed(3),
        ),
        transfer_items: cleanItems,
      };

      await callMethod("document.update", {
        doctype: doctype.name,
        name,
        doc,
      });

      toast.success("Stock Transfer updated successfully.");
      await navigate({ to: "/dashboard/inventory/stock-transfer" });
    } catch (error) {
      console.error("Failed to update Stock Transfer:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to update Stock Transfer.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      doctype={doctype}
      mode="edit"
      initialValues={document}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/inventory/stock-transfer" })}
    >
      {(form) => <StockTransferForm form={form} />}
    </DocTypeFormTemplate>
  );
}
