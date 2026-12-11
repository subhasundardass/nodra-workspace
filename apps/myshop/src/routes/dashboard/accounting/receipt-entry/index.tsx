import { useEffect, useState } from "react";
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
  const [selectedBuyer, setSelectedBuyer] = useState("");
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [openInvoices, setOpenInvoices] = useState<{ invoice: string; invoice_date: string; outstanding: number }[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    if (!selectedBuyer) {
      setBuyerBalance(null);
      setBalanceLoading(false);
      return () => {
        active = false;
      };
    }

    setBuyerBalance(null);
    setBalanceLoading(true);

    void callMethod<{ balance: number }>("accounting.get_buyer_balance", {
      buyer: selectedBuyer,
    })
      .then(({ balance }) => {
        if (active) setBuyerBalance(balance);
      })
      .catch((error: unknown) => {
        if (!active) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "Failed to load buyer balance",
        );
      })
      .finally(() => {
        if (active) setBalanceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedBuyer]);

  useEffect(() => {
    let active = true;
    if (!selectedBuyer || !selectedDate) {
      setOpenInvoices([]);
      return () => { active = false; };
    }
    setOpenInvoices([]);
    void callMethod<{ invoices: { invoice: string; invoice_date: string; outstanding: number }[] }>(
      "accounting.get_buyer_open_invoices",
      { buyer: selectedBuyer, as_of_date: selectedDate },
    ).then(({ invoices }) => {
      if (active) setOpenInvoices(invoices ?? []);
    }).catch((error: unknown) => {
      if (active) toast.error(error instanceof Error ? error.message : "Failed to load open invoices.");
    });
    return () => { active = false; };
  }, [selectedBuyer, selectedDate]);

  const handleSubmit = async (values: Record<string, unknown>) => {
    try {
      setSaving(true);

      const invoiceAllocations = Object.entries(allocations)
        .map(([invoice, value]) => ({ invoice, allocated_amount: Number(value) }))
        .filter((row) => row.allocated_amount > 0);
      const amountReceived = Number(values.amount_received ?? 0);
      const totalAllocated = invoiceAllocations.reduce(
        (total, row) => total + row.allocated_amount,
        0,
      );
      if (Math.abs(totalAllocated - amountReceived) > 0.01) {
        throw new Error("Invoice allocations must equal the amount received.");
      }
      await callMethod("accounting.create_receipt_entry", {
        ...values,
        allocations: invoiceAllocations,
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
          onBuyerChange={(buyer) => {
            setSelectedBuyer(buyer);
            setAllocations({});
          }}
          selectedBuyer={selectedBuyer}
          onDateChange={(date) => {
            setSelectedDate(date);
            setAllocations({});
          }}
          openInvoices={openInvoices}
          allocations={allocations}
          onAllocationChange={(invoice, amount) => setAllocations((current) => ({ ...current, [invoice]: amount }))}
        />
      )}
    </DocTypeFormTemplate>
  );
}
