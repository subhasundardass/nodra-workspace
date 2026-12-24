import { useState } from "react";
import type { ReactNode } from "react";

import { DataField } from "@/components/doctype/fields/data-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { Input } from "@/components/ui/input";
import { callMethod } from "@/lib/call-method";

type RecordData = Record<string, unknown>;

type AuctionResultSummary = {
  catalogue: string;
  lot: string;
  result_status: string;
  sold_bags: number;
  sold_quantity: number;
  rate: number;
  allocated_bags: number;
  allocated_quantity: number;
};

function numberValue(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function FieldRow({
  label,
  htmlFor,
  required = false,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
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
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <div className="space-y-0">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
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
  value: unknown;
}) {
  return (
    <FieldRow label={label} htmlFor={name}>
      <DataField
        id={name}
        name={name}
        value={String(value ?? "")}
        onChange={() => undefined}
        readOnly
        className="w-full"
      />
    </FieldRow>
  );
}

export function BuyerAllocationForm({ form }: { form: NodraForm }) {
  const [summary, setSummary] = useState<AuctionResultSummary | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);
  const [resultError, setResultError] = useState("");

  async function loadResult(name: string) {
    setSummary(null);
    setResultError("");
    if (!name) return;

    setLoadingResult(true);
    try {
      const [resultResponse, allocationResponse] = await Promise.all([
        callMethod<{ document: RecordData }>("document.get", {
          doctype: "AuctionResult",
          name,
        }),
        callMethod<{ documents: RecordData[] }>("document.list", {
          doctype: "BuyerAllocation",
          filters: { auction_result: name },
          limit: 1000,
          offset: 0,
        }),
      ]);

      const result = resultResponse.document;
      if (!result) throw new Error("Auction Result was not found.");

      const allocations = allocationResponse.documents ?? [];
      const allocatedBags = allocations.reduce(
        (total, row) => total + numberValue(row.allocated_bags),
        0,
      );
      const allocatedQuantity = allocations.reduce(
        (total, row) => total + numberValue(row.allocated_quantity),
        0,
      );

      setSummary({
        catalogue: String(result.catalogue ?? ""),
        lot: String(result.lot ?? ""),
        result_status: String(result.result_status ?? ""),
        sold_bags: numberValue(result.sold_bags),
        sold_quantity: numberValue(result.sold_quantity),
        rate: numberValue(result.rate),
        allocated_bags: allocatedBags,
        allocated_quantity: allocatedQuantity,
      });

      if (numberValue(form.getFieldValue("rate")) <= 0 && numberValue(result.rate) > 0) {
        form.setFieldValue("rate", numberValue(result.rate));
      }
    } catch (error) {
      setResultError(error instanceof Error ? error.message : "Unable to load Auction Result.");
    } finally {
      setLoadingResult(false);
    }
  }

  const remainingBags = summary
    ? Math.max(0, summary.sold_bags - summary.allocated_bags)
    : 0;
  const remainingQuantity = summary
    ? Math.max(0, summary.sold_quantity - summary.allocated_quantity)
    : 0;

  return (
    <div className="space-y-5">
      <FormSection
        title="Auction Details"
        description="Select a sold Auction Result to allocate its quantity to a buyer."
      >
        <form.Field name="auction_result">
          {(field) => (
            <FieldRow label="Auction Result" htmlFor={field.name} required>
              <LinkField
                doctype="AuctionResult"
                value={String(field.state.value ?? "")}
                onChange={(value) => {
                  field.handleChange(value);
                  void loadResult(value);
                }}
                className="w-full"
              />
            </FieldRow>
          )}
        </form.Field>
        <ReadOnlyField label="Catalogue" name="catalogue" value={summary?.catalogue} />
        <ReadOnlyField label="Lot" name="lot" value={summary?.lot} />
        <ReadOnlyField label="Result Status" name="result_status" value={loadingResult ? "Loading..." : summary?.result_status} />
        <ReadOnlyField label="Sold Bags" name="sold_bags" value={summary?.sold_bags} />
        <ReadOnlyField label="Sold Quantity (KG)" name="sold_quantity" value={summary?.sold_quantity?.toFixed(3)} />
      </FormSection>

      {resultError && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {resultError}
        </p>
      )}

      {summary && summary.result_status !== "Sold" && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          Only Sold Auction Results can be allocated.
        </p>
      )}

      {summary?.result_status === "Sold" && (
        <FormSection
          title="Allocation Details"
          description="Allocate part of the sold quantity. The remaining balance is shown for reference."
        >
          <FieldRow label="Buyer" htmlFor="buyer" required>
            <form.Field name="buyer">
              {(field) => (
                <LinkField
                  doctype="Party"
                  value={String(field.state.value ?? "")}
                  onChange={field.handleChange}
                  className="w-full"
                />
              )}
            </form.Field>
          </FieldRow>

          <ReadOnlyField label="Allocated Bags" name="already_allocated_bags" value={summary.allocated_bags} />
          <ReadOnlyField label="Allocated Quantity (KG)" name="already_allocated_quantity" value={summary.allocated_quantity.toFixed(3)} />
          <ReadOnlyField label="Remaining Bags" name="remaining_bags" value={remainingBags} />
          <ReadOnlyField label="Remaining Quantity (KG)" name="remaining_quantity" value={remainingQuantity.toFixed(3)} />

          <form.Field name="allocated_bags">
            {(field) => (
              <FieldRow label="Allocate Bags" htmlFor={field.name} required>
                <Input
                  id={field.name}
                  name={field.name}
                  type="number"
                  min={1}
                  max={remainingBags}
                  step="1"
                  value={String(field.state.value ?? "")}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value === "" ? "" : Number(event.target.value))}
                  className="bg-background text-right shadow-none"
                />
              </FieldRow>
            )}
          </form.Field>

          <form.Field name="allocated_quantity">
            {(field) => (
              <FieldRow label="Allocate Quantity (KG)" htmlFor={field.name} required>
                <Input
                  id={field.name}
                  name={field.name}
                  type="number"
                  min={0}
                  max={remainingQuantity}
                  step="0.001"
                  value={String(field.state.value ?? "")}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value === "" ? "" : Number(event.target.value))}
                  className="bg-background text-right shadow-none"
                />
              </FieldRow>
            )}
          </form.Field>

          <form.Field name="rate">
            {(field) => (
              <FieldRow label="Rate" htmlFor={field.name} required>
                <Input
                  id={field.name}
                  name={field.name}
                  type="number"
                  min={0.01}
                  step="any"
                  value={String(field.state.value ?? "")}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value === "" ? "" : Number(event.target.value))}
                  className="bg-background text-right shadow-none"
                />
              </FieldRow>
            )}
          </form.Field>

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
        </FormSection>
      )}
    </div>
  );
}
