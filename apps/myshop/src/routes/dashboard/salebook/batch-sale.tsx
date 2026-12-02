import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { BatchSaleFields } from "@/features/salebook/batch-sale-form";
import { callMethod } from "@/lib/call-method";

export const Route = createFileRoute("/dashboard/salebook/batch-sale")({
  loader: async () => {
    return await callMethod<DocTypeDefinition>("nodra.doctype.get", {
      name: "SaleBook",
    });
  },

  component: BatchSaleRoute,
});

function getToday(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function BatchSaleRoute() {
  const doctype = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: Record<string, unknown>) {
    const broker = String(values.broker ?? "");
    const saleDate = String(values.sale_date ?? "");
    const items = Array.isArray(values.batch_sale_items)
      ? values.batch_sale_items
      : [];

    if (!broker || !saleDate) {
      toast.error("Please complete the Sale Details.");
      return;
    }

    if (!items.length) {
      toast.error("Please select at least one Lot.");
      return;
    }

    try {
      setSaving(true);

      await callMethod("salebook.create_batch", {
        broker,
        sale_date: saleDate,
        items,
      });

      toast.success("Batch Sale created successfully.");

      await navigate({ to: "/dashboard/salebook" });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to create Batch Sale.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Create Batch Sale"
      doctype={doctype}
      mode="create"
      initialValues={{
        sale_date: getToday(),
        broker: "",
        factory: "",
        brand: "",
        batch_sale_items: [],
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/salebook" })}
    >
      {(form) => <BatchSaleFields form={form} />}
    </DocTypeFormTemplate>
  );
}
