import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { BatchSaleFields } from "@/features/salebook/batch-sale-form";
import { callMethod } from "@/lib/call-method";

type DocumentRecord = Record<string, unknown>;

export const Route = createFileRoute("/dashboard/salebook/batch-sale")({
  loader: async () => {
    const [doctype, lotsResult] = await Promise.all([
      callMethod<DocTypeDefinition>("nodra.doctype.get", {
        name: "SaleBook",
      }),

      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
      }>("stock.get_available_lots", {
        is_sale_eligible: true,
        limit: 10000,
        offset: 0,
      }),
    ]);

    return {
      doctype,
      availableLots: lotsResult.documents,
    };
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
  const { doctype, availableLots } = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: Record<string, unknown>) {
    const broker = String(values.broker ?? "");
    const saleDate = String(values.sale_date ?? "");

    const rawItems = Array.isArray(values.batch_sale_items)
      ? values.batch_sale_items
      : [];

    // const items = rawItems.map((item) => {
    //   const lotItem = item as Record<string, unknown>;

    //   const lotName = String(lotItem.lot ?? "");
    //   const lot = availableLots.find(
    //     (availableLot) => String(availableLot.name ?? "") === lotName,
    //   );

    //   const bags = Number(lot?.factory_bags ?? lot?.bags ?? 0);
    //   const netKgPerBag = Number(lot?.net_kg_per_bag ?? 0);
    //   const soldBags = Number(lotItem.sold_bags ?? 0);
    //   const saleRate = Number(lotItem.sale_rate ?? 0);

    //   return {
    //     lot: lotName,
    //     sale_type: String(lotItem.sale_type ?? "Advance"),
    //     bags,
    //     net_kg_per_bag: netKgPerBag,
    //     sold_bags: soldBags,
    //     sold_quantity: soldBags * netKgPerBag,
    //     sale_rate: saleRate,
    //   };
    // });

    const items = rawItems.map((item) => {
      const lotItem = item as Record<string, unknown>;

      const lotName = String(lotItem.lot ?? "");
      const lot = availableLots.find(
        (availableLot) => String(availableLot.name ?? "") === lotName,
      );

      const bags = Number(lot?.factory_bags ?? lot?.bags ?? 0);
      const netKgPerBag = Number(lot?.net_kg_per_bag ?? 0);
      const soldBags = Number(lotItem.sold_bags ?? 0);

      return {
        lot: lotName,
        bags,
        net_kg_per_bag: netKgPerBag,
        sale_type: String(lotItem.sale_type ?? "Advance"),
        sold_bags: soldBags,
        sold_quantity: soldBags * netKgPerBag,
        sale_rate: Number(lotItem.sale_rate ?? 0),
      };
    });

    if (!broker || !saleDate) {
      toast.error("Please complete the Sale Details.");
      return;
    }

    if (!items.length) {
      toast.error("Please select at least one Lot.");
      return;
    }

    const invalidRate = items.find((item) => item.sale_rate <= 0);

    if (invalidRate) {
      throw new Error(
        `Selling Rate must be greater than zero for Lot ${invalidRate.lot}`,
      );
    }

    try {
      setSaving(true);

      // console.log("Batch Sale Data:", {
      //   broker,
      //   sale_date: saleDate,
      //   items,
      // });

      // Enable this when ready to create SaleBook documents.
      await callMethod("salebook.create_batch", {
        broker,
        sale_date: saleDate,
        items,
      });

      toast.success("Batch Sale data prepared successfully.");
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
      {(form) => <BatchSaleFields form={form} availableLots={availableLots} />}
    </DocTypeFormTemplate>
  );
}
