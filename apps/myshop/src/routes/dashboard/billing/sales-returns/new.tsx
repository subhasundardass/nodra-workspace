import { useState } from "react";
import type { ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate, type NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import { Input } from "@/components/ui/input";
import { callMethod } from "@/lib/call-method";

type ReturnItem = {
  sales_invoice_item: string;
  lot: string;
  mark_brand: string;
  grade: string;
  available_bags: number;
  available_kgs: number;
  rate: number;
  return_bags: number;
  return_kgs: number;
  default_factory?: string;
};

type InvoiceItems = { buyer: string; broker: string; items: ReturnItem[] };
type FormValues = Record<string, unknown>;

function FieldRow({ label, children, required = false }: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-center gap-1.5 sm:grid-cols-[145px_minmax(0,1fr)] sm:gap-3">
      <span className="text-sm font-medium">
        {label}{required && <span className="ml-1 text-destructive">*</span>}
      </span>
      <div className="min-w-0 *:w-full">{children}</div>
    </div>
  );
}

function FormSection({ title, description, children }: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-md border bg-card p-3 md:p-4">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">{children}</div>
    </section>
  );
}

export const Route = createFileRoute("/dashboard/billing/sales-returns/new")({
  loader: async () => {
    const result = await callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", { name: "SalesReturn" });
    if (!result.doctype) throw new Error('DocType "SalesReturn" is not registered.');
    return result.doctype;
  },
  component: NewSalesReturn,
});

function NewSalesReturn() {
  const doctype = Route.useLoaderData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);

  async function handleSubmit(values: FormValues) {
    if (saving) return;
    const items = returnItems
      .filter((item) => Number(item.return_bags) > 0 || Number(item.return_kgs) > 0)
      .map((item) => ({
        sales_invoice_item: item.sales_invoice_item,
        return_bags: Number(item.return_bags),
        return_kgs: Number(item.return_kgs),
      }));
    if (!items.length) throw new Error("Enter at least one return item.");
    setSaving(true);
    try {
      const result = await callMethod<{ name: string }>("salesreturn.create", {
        data: { ...values, items },
      });
      toast.success("Sales Return saved as Draft.");
      await navigate({ to: "/dashboard/billing/sales-returns/$name", params: { name: result.name } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save Sales Return.");
      throw error;
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="New Sales Return"
      doctype={doctype}
      mode="create"
      saving={saving}
      initialValues={{
        return_date: new Date().toLocaleDateString("en-CA"),
        sales_invoice: "",
        buyer: "",
        broker: "",
        receiving_location_type: "Factory",
        receiving_factory: "",
        receiving_warehouse: "",
        reason: "",
        remarks: "",
        items: [],
        total_bags: 0,
        total_kgs: 0,
        return_amount: 0,
        workflow_state: "Draft",
      }}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/billing/sales-returns" })}
    >
      {(form) => <SalesReturnFields form={form} rows={returnItems} setRows={setReturnItems} />}
    </DocTypeFormTemplate>
  );
}

function SalesReturnFields({ form, rows, setRows }: {
  form: NodraForm;
  rows: ReturnItem[];
  setRows: (rows: ReturnItem[]) => void;
}) {
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [invoiceLoaded, setInvoiceLoaded] = useState(false);

  async function loadInvoice() {
    const invoice = String(form.state.values.sales_invoice ?? "").trim();
    if (!invoice) {
      toast.error("Select a Sales Invoice first.");
      return;
    }
    setLoadingInvoice(true);
    try {
      const result = await callMethod<InvoiceItems>("salesreturn.get_invoice_items", { sales_invoice: invoice });
      form.setFieldValue("buyer", result.buyer);
      form.setFieldValue("broker", result.broker);
      const nextRows = result.items.map((item) => ({ ...item, return_bags: 0, return_kgs: 0 }));
      setRows(nextRows);
      form.setFieldValue("receiving_location_type", "Factory");
      form.setFieldValue("receiving_factory", nextRows[0]?.default_factory ?? "");
      form.setFieldValue("receiving_warehouse", "");
      setInvoiceLoaded(true);
    } catch (error) {
      setRows([]);
      setInvoiceLoaded(false);
      toast.error(error instanceof Error ? error.message : "Unable to load invoice.");
    } finally {
      setLoadingInvoice(false);
    }
  }

  const totalBags = rows.reduce((sum, item) => sum + Number(item.return_bags || 0), 0);
  const totalKgs = rows.reduce((sum, item) => sum + Number(item.return_kgs || 0), 0);
  const totalAmount = rows.reduce((sum, item) => sum + Number(item.return_kgs || 0) * Number(item.rate || 0), 0);

  function updateRow(index: number, patch: Partial<ReturnItem>) {
    setRows(rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  return (
    <div className="space-y-3">
      <FormSection title="Return Details" description="Select the original invoice and review the return information.">
        <form.Field name="sales_invoice">
          {(field) => (
            <FieldRow label="Sales Invoice" required>
              <div className="flex min-w-0 flex-wrap gap-2">
                <div className="min-w-0 flex-1">
                  <LinkField
                    doctype="SalesInvoice"
                    value={String(field.state.value ?? "")}
                    onChange={(value) => {
                      field.handleChange(value);
                      setRows([]);
                      setInvoiceLoaded(false);
                      form.setFieldValue("buyer", "");
                      form.setFieldValue("broker", "");
                    }}
                    placeholder="Select Sales Invoice"
                    className="w-full"
                  />
                </div>
                <button type="button" onClick={loadInvoice} disabled={loadingInvoice || !field.state.value} className="h-8 shrink-0 rounded-md border px-3 text-sm">
                  {loadingInvoice ? "Loading…" : "Load Invoice"}
                </button>
              </div>
            </FieldRow>
          )}
        </form.Field>
        <form.Field name="return_date">
          {(field) => <FieldRow label="Return Date" required><DateField id={field.name} name={field.name} value={String(field.state.value ?? "")} onChange={field.handleChange} className="w-full" /></FieldRow>}
        </form.Field>
        <form.Field name="buyer">
          {(field) => <FieldRow label="Buyer"><LinkField doctype="Party" value={String(field.state.value ?? "")} onChange={field.handleChange} readOnly className="w-full" /></FieldRow>}
        </form.Field>
        <form.Field name="broker">
          {(field) => <FieldRow label="Broker"><LinkField doctype="Broker" value={String(field.state.value ?? "")} onChange={field.handleChange} readOnly className="w-full" /></FieldRow>}
        </form.Field>
        <form.Field name="receiving_location_type">
          {(field) => <FieldRow label="Receiving Location" required><select className="h-8 w-full rounded-md border bg-background px-2 text-sm" value={String(field.state.value ?? "Factory")} onChange={(event) => { const value = event.target.value; field.handleChange(value); if (value === "Factory") form.setFieldValue("receiving_warehouse", ""); else form.setFieldValue("receiving_factory", ""); }}><option value="Factory">Factory</option><option value="Warehouse">Warehouse</option></select></FieldRow>}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.receiving_location_type}>
          {(locationType) => locationType === "Warehouse" ? (
            <form.Field name="receiving_warehouse">
              {(field) => <FieldRow label="Warehouse" required><LinkField doctype="Warehouse" value={String(field.state.value ?? "")} onChange={field.handleChange} placeholder="Select Warehouse" className="w-full" /></FieldRow>}
            </form.Field>
          ) : (
            <form.Field name="receiving_factory">
              {(field) => <FieldRow label="Factory" required><LinkField doctype="Factory" value={String(field.state.value ?? "")} onChange={field.handleChange} placeholder="Select Factory" className="w-full" /></FieldRow>}
            </form.Field>
          )}
        </form.Subscribe>
        <form.Field name="reason">
          {(field) => <FieldRow label="Reason"><Input value={String(field.state.value ?? "")} onChange={(event) => field.handleChange(event.target.value)} placeholder="Reason for return" /></FieldRow>}
        </form.Field>
        <form.Field name="remarks">
          {(field) => <FieldRow label="Remarks"><textarea value={String(field.state.value ?? "")} onChange={(event) => field.handleChange(event.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></FieldRow>}
        </form.Field>
      </FormSection>

      {invoiceLoaded && (
        <FormSection title="Return Items" description="Enter returned Bags and Kgs. Both quantities are checked against the remaining returnable balance.">
          <div className="min-w-0 md:col-span-2">
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[850px] text-sm">
                <thead className="bg-muted/50"><tr>{["Lot", "Brand", "Grade", "Available Bags", "Available Kgs", "Return Bags", "Return Kgs", "Rate", "Amount"].map((label) => <th key={label} className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold">{label}</th>)}</tr></thead>
                <tbody>
                  {rows.map((item, index) => (
                    <tr key={item.sales_invoice_item} className="border-t">
                      <td className="px-3 py-2">{item.lot}</td><td className="px-3 py-2">{item.mark_brand}</td><td className="px-3 py-2">{item.grade}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{item.available_bags}</td><td className="px-3 py-2 text-right tabular-nums">{Number(item.available_kgs).toFixed(3)}</td>
                      <td className="px-3 py-2"><Input type="number" min={0} max={item.available_bags} step={1} value={String(item.return_bags)} onChange={(event) => updateRow(index, { return_bags: Number(event.target.value || 0) })} className="h-8 w-24 text-right" /></td>
                      <td className="px-3 py-2"><Input type="number" min={0} max={item.available_kgs} step={0.001} value={String(item.return_kgs)} onChange={(event) => updateRow(index, { return_kgs: Number(event.target.value || 0) })} className="h-8 w-28 text-right" /></td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(item.rate).toFixed(2)}</td><td className="px-3 py-2 text-right tabular-nums">{(Number(item.return_kgs) * Number(item.rate)).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Total Bags</p><p className="text-lg font-semibold tabular-nums">{totalBags}</p></div>
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Total Kgs</p><p className="text-lg font-semibold tabular-nums">{totalKgs.toFixed(3)}</p></div>
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Return Amount</p><p className="text-lg font-semibold tabular-nums">{totalAmount.toLocaleString("en-IN", { style: "currency", currency: "INR" })}</p></div>
            </div>
          </div>
        </FormSection>
      )}
    </div>
  );
}
