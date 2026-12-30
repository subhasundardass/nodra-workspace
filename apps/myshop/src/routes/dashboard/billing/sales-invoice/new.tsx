import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { SalesInvoiceForm } from "@/features/salesinvoice/create-invoice";
import { callMethod } from "@/lib/call-method";
import { DocTypeDefinition } from "nodra";

export const Route = createFileRoute("/dashboard/billing/sales-invoice/new")({
  validateSearch: (search: Record<string, unknown>) => ({
    buyer: typeof search.buyer === "string" ? search.buyer : "",
    broker: typeof search.broker === "string" ? search.broker : "",
    factory: typeof search.factory === "string" ? search.factory : "",
  }),

  loader: async () => {
    const result = await callMethod<{
      doctype: DocTypeDefinition;
    }>("nodra.doctype.get", {
      name: "SalesInvoice",
    });

    return {
      doctype: result.doctype,
    };
  },

  component: RouteComponent,
});

function getToday() {
  return new Date().toLocaleDateString("en-CA");
}

function RouteComponent() {
  const navigate = useNavigate();
  const { buyer, broker, factory } = Route.useSearch();
  const [saving, setSaving] = useState(false);
  const { doctype } = Route.useLoaderData();

  const handleSubmit = async (values: Record<string, unknown>) => {
    if (saving) return;

    setSaving(true);

    try {
      const items = Array.isArray(values.items) ? values.items : [];

      if (items.length === 0) {
        throw new Error("Please select at least one dispatch.");
      }

      const result = await callMethod<{ name: string }>("salesinvoice.create", {
        factory,
        data: {
          buyer: values.buyer,
          broker: values.broker,
          invoice_date: values.invoice_date,
          due_date: values.due_date,
          billing_address: values.billing_address,
          shipping_address: values.shipping_address,
          buyer_gstin: values.buyer_gstin,
          place_of_supply: values.place_of_supply,
          remarks: values.remarks,
          items: values.items,
        },
      });

      await navigate({
        to: "/dashboard/billing/sales-invoice/$name",
        params: {
          name: result.name,
        },
      });
    } catch (error) {
      console.error("Sales Invoice save failed:", error);

      throw error;
    } finally {
      setSaving(false);
    }
  };

  return (
    <DocTypeFormTemplate
      title="Create Sales Invoice"
      doctype={doctype}
      mode="create"
      initialValues={{
        buyer,
        broker,
        invoice_date: getToday(),
        due_date: "",
        billing_address: "",
        shipping_address: "",
        buyer_gstin: "",
        place_of_supply: "",
        items: [],
        total_bags: 0,
        total_kgs: 0,
        subtotal: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        grand_total: 0,
        remarks: "",
        workflow_state: "Draft",
      }}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() =>
        navigate({
          to: "/dashboard/billing/pending-invoices",
        })
      }
    >
      {(form) => (
        <SalesInvoiceForm
          form={form}
          buyer={buyer}
          broker={broker}
          factory={factory}
        />
      )}
    </DocTypeFormTemplate>
  );
}
