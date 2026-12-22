import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { AuctionTransferFields } from "@/features/auction/auction-transfer-form";
import { callMethod } from "@/lib/call-method";
import { loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/transfer/new")({
  loader: () => loadAuctionDocType("AuctionTransfer"),
  component: CreateAuctionTransfer,
});

function getToday(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function CreateAuctionTransfer() {
  const doctype = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: Record<string, unknown>) {
    const items = Array.isArray(values.transfer_items) ? values.transfer_items : [];
    if (!items.length) { toast.error("Please select at least one Lot."); return; }
    try {
      setSaving(true);
      await callMethod("auction.transfer.create", {
        transfer_date: values.transfer_date, source_factory: values.source_factory,
        broker: values.broker, auction_centre: values.auction_centre, warehouse: values.warehouse,
        vehicle_no: values.vehicle_no, remarks: values.remarks, items,
      });
      toast.success("Auction Transfer created successfully.");
      await navigate({ to: "/dashboard/auction/transfer" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create Auction Transfer.");
    } finally { setSaving(false); }
  }

  return <DocTypeFormTemplate title="Create Auction Transfer" doctype={doctype} mode="create" saving={saving}
    initialValues={{ transfer_date: getToday(), source_factory: "", broker: "", auction_centre: "",
      warehouse: "", vehicle_no: "", remarks: "", transfer_items: [] }}
    onSubmit={handleSubmit} onCancel={() => void navigate({ to: "/dashboard/auction/transfer" })}>
    {(form) => <AuctionTransferFields form={form} />}
  </DocTypeFormTemplate>;
}
