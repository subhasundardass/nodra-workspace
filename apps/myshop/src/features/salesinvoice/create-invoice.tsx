import * as React from "react";

import { Input } from "@/components/ui/input";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";

import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";

import { InvoiceDispatchTable } from "./invoice-dispatch-table";
import { InvoiceSummary } from "./invoice-summary";
import { callMethod } from "@/lib/call-method";

// --------------------------------------------------
// Types
// --------------------------------------------------

export type InvoiceDispatch = {
  name: string;
  dispatch: string;
  dispatch_date: string;
  sale_book: string;
  lot: string;
  lot_no: string;
  mark_brand: string;
  grade: string;
  bags: number;
  kgs: number;
  rate: number;
  amount: number;

  location_type?: "Factory" | "Warehouse" | "";
  billing_address?: string;
  shipping_address?: string;

  factory?: string;
  factory_name?: string;
  factory_location?: string;
  transporter?: string;
  transporter_name?: string;
};

export type BuyerDetails = {
  name: string;
  title: string;
  gstin: string;
  pan: string;
  address: string;
  billing_address?: string;
  shipping_address?: string;
  state: string;
  state_name?: string;
  state_code?: string;
  city: string;
  pincode: string;
  country: string;
  phone: string;
  email: string;
  credit_days?: number;
};

export type SellerDetails = {
  name: string;
  gstin: string;
  address: string;
  state: string;
  state_code: string;
  phone: string;
  email: string;
  website: string;
};

type InvoicePreviewResponse = {
  buyer_name?: string;
  broker_name?: string;

  buyer_details?: BuyerDetails;
  seller_details?: SellerDetails;

  dispatches?: InvoiceDispatch[];
  total_count?: number;

  gst_type?: "Intra-State" | "Inter-State" | "";
  gst_rate?: number;

  seller_state_code?: string;
  place_of_supply_code?: string;
};

type PreviewNames = {
  buyerName: string;
  brokerName: string;
};

interface SalesInvoiceFormProps {
  form: NodraForm;
  buyer: string;
  broker: string;
  factory?: string;
  invoiceName?: string;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function FieldRow({
  label,
  htmlFor,
  required = false,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[120px_minmax(0,1fr)] items-center gap-3">
      <label htmlFor={htmlFor} className="min-w-0 text-sm font-medium">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>

      <div className="min-w-0 *:w-full">{children}</div>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

function ReadOnlyField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <FieldRow label={label} htmlFor={name}>
      <Input
        id={name}
        name={name}
        value={value}
        readOnly
        tabIndex={-1}
        className="w-full bg-muted/50 shadow-none"
      />
    </FieldRow>
  );
}

// --------------------------------------------------
// Component
// --------------------------------------------------

export function SalesInvoiceForm({
  form,
  buyer,
  broker,
  factory = "",
  invoiceName = "",
}: SalesInvoiceFormProps) {
  const [dispatches, setDispatches] = React.useState<InvoiceDispatch[]>([]);
  // const [selectedDispatches, setSelectedDispatches] = React.useState<string[]>(
  //   [],
  // );
  const [dispatchesLoaded, setDispatchesLoaded] = React.useState(false);
  const [selectedDispatches, setSelectedDispatches] = React.useState<string[]>(
    () => {
      const items = form.state.values.items;

      if (!Array.isArray(items)) return [];

      return items
        .map((item) =>
          item && typeof item === "object"
            ? String((item as Record<string, unknown>).dispatch ?? "")
            : "",
        )
        .filter(Boolean);
    },
  );

  const [buyerDetails, setBuyerDetails] = React.useState<BuyerDetails | null>(
    null,
  );

  const [sellerDetails, setSellerDetails] =
    React.useState<SellerDetails | null>(null);

  const [gstType, setGstType] = React.useState<
    "Intra-State" | "Inter-State" | ""
  >("");

  const [gstRate, setGstRate] = React.useState(0);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [previewNames, setPreviewNames] = React.useState<PreviewNames>({
    buyerName: "",
    brokerName: "",
  });

  // --------------------------------------------------
  // Reset form values
  // --------------------------------------------------

  const resetPreview = React.useCallback(() => {
    setDispatches([]);

    // Only clear selections and child rows for a new invoice.
    if (!invoiceName) {
      setSelectedDispatches([]);
      form.setFieldValue("items", []);
    }

    setBuyerDetails(null);
    setSellerDetails(null);
    setDispatchesLoaded(false);

    setGstType("");
    setGstRate(0);

    setPreviewNames({
      buyerName: "",
      brokerName: "",
    });

    // Preserve existing invoice values while editing.
    if (!invoiceName) {
      form.setFieldValue("buyer_gstin", "");
      form.setFieldValue("buyer_pan", "");
      form.setFieldValue("place_of_supply", "");
      form.setFieldValue("billing_address", "");
      form.setFieldValue("shipping_address", "");
    }
  }, [form, invoiceName]);

  // --------------------------------------------------
  // Load eligible Dispatches
  // --------------------------------------------------

  React.useEffect(() => {
    let cancelled = false;

    async function loadDispatches() {
      resetPreview();
      setError(null);
      setDispatchesLoaded(false);

      if (!buyer || !broker) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const result = await callMethod<InvoicePreviewResponse>(
          "salesinvoice.get_invoice_preview",
          {
            buyer,
            broker,
            factory,
            invoice_name: invoiceName,
          },
        );

        if (cancelled) return;

        const loadedDispatches = result.dispatches ?? [];
        const loadedBuyer = result.buyer_details ?? null;
        const loadedSeller = result.seller_details ?? null;

        setDispatches(loadedDispatches);
        setBuyerDetails(loadedBuyer);
        setSellerDetails(loadedSeller);

        setGstType(result.gst_type ?? "");
        setGstRate(Math.max(0, Number(result.gst_rate ?? 0)));

        setPreviewNames({
          buyerName: result.buyer_name ?? "",
          brokerName: result.broker_name ?? "",
        });

        if (!invoiceName) {
          form.setFieldValue("buyer_gstin", loadedBuyer?.gstin ?? "");
          form.setFieldValue("buyer_pan", loadedBuyer?.pan ?? "");
          form.setFieldValue("place_of_supply", loadedBuyer?.state ?? "");

          form.setFieldValue(
            "billing_address",
            loadedBuyer?.billing_address || loadedBuyer?.address || "",
          );

          form.setFieldValue(
            "shipping_address",
            loadedBuyer?.shipping_address || loadedBuyer?.address || "",
          );
        }

        setDispatchesLoaded(true);
      } catch (err) {
        if (cancelled) return;

        resetPreview();

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load eligible Dispatch records.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDispatches();

    return () => {
      cancelled = true;
    };
  }, [buyer, broker, factory, invoiceName, form, resetPreview]);
  // --------------------------------------------------
  // Selected Dispatches -> SalesInvoiceItem rows
  // --------------------------------------------------

  const selectedItems = React.useMemo(() => {
    return dispatches
      .filter((item) => selectedDispatches.includes(item.name))
      .map((item) => ({
        dispatch: item.name,
        sale_book: item.sale_book,
        lot: item.lot,

        mark_brand: item.mark_brand,
        grade: item.grade,

        bags: item.bags,
        kgs: item.kgs,
        rate: item.rate,
        amount: item.amount,

        // location_type: item.location_type ?? "",
        // factory: item.factory ?? "",
        // factory_name: item.factory_name ?? "",
        // factory_location: item.factory_location ?? "",
      }));
  }, [dispatches, selectedDispatches]);

  // --------------------------------------------------
  // Synchronize child table
  // --------------------------------------------------

  React.useEffect(() => {
    form.setFieldValue("items", selectedItems);
  }, [form, selectedItems]);

  // --------------------------------------------------
  // Selection
  // --------------------------------------------------

  const handleSelection = (selected: string[]) => {
    setSelectedDispatches(selected);
  };

  const displayBuyerName = previewNames.buyerName;
  const displayBrokerName = previewNames.brokerName;

  const invoiceDate = String(form.state.values.invoice_date ?? "");

  React.useEffect(() => {
    if (invoiceName || !buyerDetails || buyerDetails.credit_days === undefined || buyerDetails.credit_days === null || !invoiceDate) return;
    const dueDate = new Date(`${invoiceDate}T00:00:00.000Z`);
    if (!Number.isFinite(dueDate.getTime())) return;
    dueDate.setUTCDate(dueDate.getUTCDate() + Math.max(0, Math.trunc(Number(buyerDetails.credit_days ?? 0))));
    form.setFieldValue("due_date", dueDate.toISOString().slice(0, 10));
  }, [buyerDetails, invoiceDate, invoiceName, form]);

  const factoryNames = [
    ...new Set(
      dispatches
        .map((item) => item.factory_name)
        .filter((value): value is string => Boolean(value)),
    ),
  ];

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <div className="space-y-2">
      {/* Invoice Details */}

      <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold">Invoice Details</h3>
            <p className="text-sm text-muted-foreground">
              Review the buyer, broker and invoice date.
            </p>
          </div>

          <div className="text-right">
            <p className="text-sm font-bold">
              {factoryNames.length > 0 ? factoryNames.join(", ") : "—"}
            </p>
            {factoryNames.length > 1 && (
              <p className="text-xs text-muted-foreground">
                Multiple factories
              </p>
            )}
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
          <ReadOnlyField
            label="Buyer"
            name="buyer_display"
            value={displayBuyerName}
          />

          <ReadOnlyField
            label="Broker"
            name="broker_display"
            value={displayBrokerName}
          />

          <form.Field name="buyer_gstin">
            {(field) => (
              <FieldRow label="Buyer GSTIN" htmlFor={field.name}>
                <Input
                  id={field.name}
                  name={field.name}
                  value={String(field.state.value ?? "")}
                  readOnly
                  className="bg-muted/50 shadow-none"
                />
              </FieldRow>
            )}
          </form.Field>

          <form.Field name="buyer_pan">
            {(field) => (
              <FieldRow label="Buyer PAN" htmlFor={field.name}>
                <Input
                  id={field.name}
                  name={field.name}
                  value={String(field.state.value ?? "")}
                  readOnly
                  className="bg-muted/50 shadow-none"
                />
              </FieldRow>
            )}
          </form.Field>
        </div>
      </section>

      {/* Billing and Shipping */}

      <FormSection
        title="Billing & Shipping Details"
        description="Review the billing and delivery addresses."
      >
        <form.Field name="invoice_date">
          {(field) => (
            <FieldRow label="Invoice Date" htmlFor={field.name} required>
              <DateField
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onChange={field.handleChange}
                className="w-full"
                inputClassName="text-right"
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="due_date">
          {(field) => (
            <FieldRow label="Due Date" htmlFor={field.name}>
              <DateField
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onChange={field.handleChange}
                className="w-full"
                inputClassName="text-right"
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="place_of_supply">
          {(field) => (
            <FieldRow label="Place of Supply" htmlFor={field.name}>
              <LinkField
                doctype="State"
                value={String(field.state.value ?? "")}
                onChange={field.handleChange}
                className="w-full"
                readOnly
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="billing_address">
          {(field) => (
            <FieldRow label="Billing Address" htmlFor={field.name} required>
              <textarea
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                rows={3}
                readOnly
                className="w-full rounded-md border bg-background px-3 py-2 text-sm shadow-none"
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="shipping_address">
          {(field) => (
            <FieldRow label="Shipping Address" htmlFor={field.name} required>
              <textarea
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                rows={3}
                readOnly
                className="w-full rounded-md border bg-background px-3 py-2 text-sm shadow-none"
              />
            </FieldRow>
          )}
        </form.Field>
      </FormSection>

      {/* Dispatch Items */}

      <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
        <div>
          <h3 className="text-base font-semibold">Dispatch Items</h3>
          <p className="text-sm text-muted-foreground">
            Select confirmed dispatches for this buyer and broker.
          </p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <InvoiceDispatchTable
          dispatches={dispatches}
          selectedDispatches={selectedDispatches}
          onSelectionChange={handleSelection}
          loading={loading}
        />
      </section>

      {/* Invoice Summary */}

      <FormSection
        title="Invoice Summary"
        description="Review quantities and invoice amounts."
      >
        <div className="md:col-span-2">
          <InvoiceSummary
            dispatches={dispatches}
            selectedDispatches={selectedDispatches}
            gstRate={gstRate}
            gstType={gstType}
            buyerDetails={buyerDetails}
            sellerDetails={sellerDetails}
            invoiceDate={invoiceDate}
            isExistingInvoice={Boolean(invoiceName)}
          />
        </div>
      </FormSection>

      {/* Remarks */}

      <form.Field name="remarks">
        {(field) => (
          <FieldRow label="Remarks" htmlFor={field.name}>
            <textarea
              id={field.name}
              name={field.name}
              value={String(field.state.value ?? "")}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              rows={2}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm shadow-none"
            />
          </FieldRow>
        )}
      </form.Field>
    </div>
  );
}
