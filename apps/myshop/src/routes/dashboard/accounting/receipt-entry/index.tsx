import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { callMethod } from "@/lib/call-method";
import { DocTypeDefinition } from "nodra";
import { ReceiptEntryForm } from "@/features/accounting/receipt-entry/form";

export const Route = createFileRoute("/dashboard/accounting/receipt-entry/")({
  loader: async () => {
    const doctype = (await callMethod("nodra.doctype.get", {
      name: "Transaction",
    })) as DocTypeDefinition;

    return { doctype };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { doctype } = Route.useLoaderData();
  const navigate = useNavigate();

  const [buyerBalance, setBuyerBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (values: Record<string, unknown>) => {
    try {
      setSaving(true);

      await callMethod("document.create", {
        doctype: "Transaction",
        doc: {
          ...values,
          transaction_type: "Receipt Entry",
        },
      });

      toast.success("Receipt Entry created successfully");

      navigate({
        to: "/dashboard/accounting/receipt-entry",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create Receipt Entry",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DocTypeFormTemplate
      title="Create Receipt Entry"
      doctype={doctype}
      mode="create"
      initialValues={{
        transaction_date: new Date().toISOString().slice(0, 10),
        transaction_type: "Receipt Entry",
        buyer: "",
        amount_received: "",
        payment_mode: "",
        bank_account: "",
        payment_reference: "",
        description: "",
        remarks: "",
        items: [],
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/accounting/receipt-entry" })}
    >
      {(form) => (
        <ReceiptEntryForm
          form={form}
          buyerBalance={buyerBalance}
          balanceLoading={balanceLoading}
          buyerTitleField="title"
        />
      )}
    </DocTypeFormTemplate>
  );
}
