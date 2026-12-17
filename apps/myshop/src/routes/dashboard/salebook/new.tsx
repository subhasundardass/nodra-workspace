import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { SaleEntryForm } from "@/features/salebook/form";
import { callMethod } from "@/lib/call-method";

type DocumentRecord = Record<string, unknown>;
type SaleEntryValues = Record<string, unknown>;

// async function validateAndGetLot(lotName: string): Promise<DocumentRecord> {
//   const result = await callMethod<{
//     document: DocumentRecord | null;
//   }>("document.get", {
//     doctype: "Lots",
//     name: lotName,
//   });

//   const document = result.document;

//   if (!document) {
//     throw new Error("Lot not found.");
//   }

//   if (
//     document.workflow_state !== "Confirmed" &&
//     Number(document.docstatus) !== 51
//   ) {
//     throw new Error("Only confirmed Lots can be selected for Sale Entry.");
//   }

//   const stock = await callMethod<{
//     factory_bags: number;
//     factory_quantity: number;
//     warehouse_bags: number;
//     warehouse_quantity: number;
//   }>("stock.get_lot_balance", { lot: lotName });

//   if (stock.factory_bags <= 0 || stock.factory_quantity <= 0) {
//     throw new Error("This Lot does not have available stock in Factory.");
//   }

//   if (stock.warehouse_bags > 0 || stock.warehouse_quantity > 0) {
//     throw new Error(
//       "This Lot is in Warehouse and cannot be selected for Sale Entry.",
//     );
//   }

//   const saleBookEntries = await callMethod<{
//     documents: DocumentRecord[];
//   }>("salebook.get_by_lot", { lot: lotName });

//   const hasCancelledEntry = saleBookEntries.documents.some(
//     (entry) => entry.workflow_state === "Cancelled",
//   );

//   if (hasCancelledEntry) {
//     throw new Error(
//       "This Lot has a cancelled Sale Entry. Please contact the administrator.",
//     );
//   }

//   return document;
// }

// async function validateAndGetLot(lotName: string): Promise<DocumentRecord> {
//   const result = await callMethod<{
//     documents: Array<{
//       name: string;
//       lot: string;
//       factory_bags: number;
//       factory_quantity: number;
//       warehouse_bags: number;
//       warehouse_quantity: number;
//     }>;
//   }>("stock.get_available_lots", {
//     lot: lotName,
//     limit: 1,
//   });

//   const availableLot = result.documents.find((lot) => lot.name === lotName);

//   if (!availableLot) {
//     throw new Error("Lot not found or does not have available stock.");
//   }

//   if (availableLot.factory_bags <= 0 || availableLot.factory_quantity <= 0) {
//     throw new Error("This Lot does not have available stock in Factory.");
//   }

//   if (availableLot.warehouse_bags > 0 || availableLot.warehouse_quantity > 0) {
//     throw new Error(
//       "This Lot is in Warehouse and cannot be selected for Sale Entry.",
//     );
//   }

//   const lotResult = await callMethod<{
//     document: DocumentRecord | null;
//   }>("document.get", {
//     doctype: "Lots",
//     name: lotName,
//   });

//   const document = lotResult.document;

//   if (!document) {
//     throw new Error("Lot not found.");
//   }

//   if (
//     document.workflow_state !== "Confirmed" &&
//     Number(document.docstatus) !== 51
//   ) {
//     throw new Error("Only confirmed Lots can be selected for Sale Entry.");
//   }

//   // Check whether the Lot already has an active SaleBook entry.
//   const saleBookEntries = await callMethod<{
//     documents: DocumentRecord[];
//   }>("salebook.get_by_lot", {
//     lot: lotName,
//   });

//   const hasActiveEntry = saleBookEntries.documents.some(
//     (entry) =>
//       entry.workflow_state !== "Cancelled" &&
//       Number(entry.docstatus) !== 2 &&
//       Number(entry.docstatus) !== 98,
//   );

//   if (hasActiveEntry) {
//     throw new Error("This Lot already has an active Sale Entry.");
//   }

//   return document;
// }

// export const Route = createFileRoute("/dashboard/salebook/new")({
//   loader: async () => {
//     const result = await callMethod<{
//       doctype: DocTypeDefinition;
//     }>("nodra.doctype.get", {
//       name: "SaleBook",
//     });

//     return {
//       doctype: result.doctype,
//     };
//   },

//   component: SaleEntryPage,
// });
export const Route = createFileRoute("/dashboard/salebook/new")({
  loader: async () => {
    const [doctypeResult, lotsResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "SaleBook",
      }),
      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
      }>("stock.get_available_lots", {
        is_sale_eligible: true,
        limit: 1000,
        offset: 0,
      }),
    ]);

    return {
      doctype: doctypeResult.doctype,
      availableLots: lotsResult.documents,
    };
  },

  component: SaleEntryPage,
});

function getToday(): string {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function SaleEntryPage() {
  const { doctype, availableLots } = Route.useLoaderData();
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: SaleEntryValues) {
    const lot = String(values.lot ?? "");

    const selectedLot = availableLots.find((item) => String(item.name) === lot);

    if (!selectedLot) {
      toast.error("Please select an available Lot.");
      return;
    }

    const bags = Number(values.sold_bags ?? 0);
    const quantity = Number(values.sold_quantity ?? 0);
    const rate = Number(values.rate ?? 0);

    const totalBags = Number(selectedLot.bags ?? 0);
    const totalKg = Number(selectedLot.total_kgs ?? 0);

    if (bags <= 0 || bags > totalBags) {
      toast.error("Enter a valid Sold Bags quantity.");
      return;
    }

    if (quantity <= 0 || quantity > totalKg) {
      toast.error("Enter a valid Sold KG quantity.");
      return;
    }

    if (rate <= 0) {
      toast.error("Selling Rate must be greater than zero.");
      return;
    }

    if (!values.sale_date || !values.sale_type || !values.broker) {
      toast.error("Please complete all required Sale Details.");
      return;
    }

    try {
      setSaving(true);

      await callMethod("document.create", {
        doctype: doctype.name,
        doc: {
          ...values,
          lot,
          sold_bags: bags,
          sold_quantity: quantity,
          rate,
          workflow_state: "Draft",
        },
      });

      toast.success("Sale Entry created successfully.");

      await navigate({
        to: "/dashboard/salebook", search: { page: 1, pageSize: 20 },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to create Sale Entry.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Create Sale Entry"
      doctype={doctype}
      mode="create"
      initialValues={{
        lot: "",
        sale_date: getToday(),
        sale_type: "Advance",
        broker: "",
        sold_bags: 0,
        sold_quantity: 0,
        rate: 0,
        remarks: "",
        workflow_state: "Draft",
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() =>
        navigate({
          to: "/dashboard/salebook", search: { page: 1, pageSize: 20 },
        })
      }
    >
      {(form) => (
        <SaleEntryForm form={form} lot={{}} availableLots={availableLots} />
      )}
    </DocTypeFormTemplate>
  );
}
