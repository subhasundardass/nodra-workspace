import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { BuyerAllocationForm } from "@/features/auction/buyer-allocation-form";
import { callMethod } from "@/lib/call-method";
import { loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/allocations/new")({
  loader: () => loadAuctionDocType("BuyerAllocation"),
  component: CreateBuyerAllocation,
});

function CreateBuyerAllocation() {
  const doctype = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    try {
      await callMethod("auction.allocation.create", values);
      toast.success("Buyer Allocation created successfully.");
      await navigate({ to: "/dashboard/auction/allocations" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create Buyer Allocation.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Buyer Allocation"
      doctype={doctype}
      mode="create"
      saving={saving}
      onSubmit={submit}
      onCancel={() => void navigate({ to: "/dashboard/auction/allocations" })}
    >
      {(form) => <BuyerAllocationForm form={form} />}
    </DocTypeFormTemplate>
  );
}
