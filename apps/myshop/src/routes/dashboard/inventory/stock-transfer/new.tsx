import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { StockTransferForm } from "@/features/inventory/stock-transfer/form";
import { callMethod } from "@/lib/call-method";

type FormValues = Record<string, unknown>;

export const Route = createFileRoute("/dashboard/inventory/stock-transfer/new")(
  {
    loader: async (): Promise<DocTypeDefinition> => {
      const result = await callMethod<{
        doctype: DocTypeDefinition;
      }>("nodra.doctype.get", {
        name: "StockTransfer",
      });

      if (!result.doctype) {
        throw new Error('DocType "StockTransfer" is not registered.');
      }

      return result.doctype;
    },

    component: CreateStockTransferRoute,
  },
);

function CreateStockTransferRoute() {
  const doctype = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: FormValues): Promise<void> {
    setSaving(true);

    try {
      const items = Array.isArray(values.transfer_items)
        ? (values.transfer_items as Record<string, unknown>[])
        : [];

      if (items.length === 0) {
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

      const doc = {
        ...values,

        dispatch_date: values.dispatch_date || undefined,
        received_date: values.received_date || undefined,

        received_bags: Number(values.received_bags ?? 0),
        received_quantity: Number(values.received_quantity ?? 0),

        bags: items.reduce(
          (sum, item) => sum + Number(item.transfer_bags ?? 0),
          0,
        ),

        quantity: Number(
          items
            .reduce((sum, item) => sum + Number(item.transfer_quantity ?? 0), 0)
            .toFixed(3),
        ),

        transfer_items: items,
      };

      await callMethod("document.create", {
        doctype: doctype.name,
        doc,
      });

      toast.success("Stock Transfer created successfully.");

      await navigate({
        to: "/dashboard/inventory/stock-transfer",
      });
    } catch (error) {
      console.error("Failed to create Stock Transfer:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create Stock Transfer.",
      );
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
      onCancel={() => navigate({ to: "/dashboard/inventory/stock-transfer" })}
      initialValues={{
        transfer_date: new Date().toLocaleDateString("en-CA"),
        bags: 0,
        quantity: 0,
      }}
    >
      {(form) => <StockTransferForm form={form} />}
    </DocTypeFormTemplate>
  );
}
