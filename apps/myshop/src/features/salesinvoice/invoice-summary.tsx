import { useMemo, useState } from "react";

import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

import type {
  InvoiceDispatch,
  BuyerDetails,
  SellerDetails,
} from "./create-invoice";

import { InvoicePreviewSheet } from "./invoice-preview-sheet";

// --------------------------------------------------
// Types
// --------------------------------------------------

type InvoiceSummaryProps = {
  dispatches: InvoiceDispatch[];
  selectedDispatches: string[];

  gstRate: number;
  gstType: "Intra-State" | "Inter-State" | "";

  buyerDetails: BuyerDetails | null;
  sellerDetails: SellerDetails | null;

  invoiceDate: string;
  isExistingInvoice?: boolean;
};

export type InvoicePreviewSummary = {
  count: number;
  bags: number;
  kgs: number;
  subtotal: number;

  cgstRate: number;
  sgstRate: number;
  igstRate: number;

  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;

  totalTax: number;
  grandTotal: number;
};

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function formatAmount(value: number) {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

// --------------------------------------------------
// Component
// --------------------------------------------------

export function InvoiceSummary({
  dispatches,
  selectedDispatches,
  gstRate,
  gstType,
  buyerDetails,
  sellerDetails,
  invoiceDate,
  isExistingInvoice = false,
}: InvoiceSummaryProps) {
  const [previewOpen, setPreviewOpen] = useState(false);

  // --------------------------------------------------
  // Selected Dispatches
  // --------------------------------------------------

  const selected = useMemo(
    () => dispatches.filter((item) => selectedDispatches.includes(item.name)),
    [dispatches, selectedDispatches],
  );

  // --------------------------------------------------
  // Calculate Summary
  // --------------------------------------------------

  const summary = useMemo<InvoicePreviewSummary>(() => {
    const bags = selected.reduce(
      (total, item) => total + Number(item.bags || 0),
      0,
    );

    const kgs = selected.reduce(
      (total, item) => total + Number(item.kgs || 0),
      0,
    );

    const subtotal = selected.reduce(
      (total, item) => total + Number(item.amount || 0),
      0,
    );

    const validRate = Math.max(0, Number(gstRate) || 0);

    const cgstRate = gstType === "Intra-State" ? validRate / 2 : 0;
    const sgstRate = gstType === "Intra-State" ? validRate / 2 : 0;
    const igstRate = gstType === "Inter-State" ? validRate : 0;

    const cgstAmount = (subtotal * cgstRate) / 100;
    const sgstAmount = (subtotal * sgstRate) / 100;
    const igstAmount = (subtotal * igstRate) / 100;

    const totalTax = cgstAmount + sgstAmount + igstAmount;

    return {
      count: selected.length,
      bags,
      kgs,
      subtotal,

      cgstRate,
      sgstRate,
      igstRate,

      cgstAmount,
      sgstAmount,
      igstAmount,

      totalTax,
      grandTotal: subtotal + totalTax,
    };
  }, [selected, gstRate, gstType]);

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <div className="space-y-3">
      {/* Quantity Cards */}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-md bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">Selected Dispatches</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {summary.count}
          </p>
        </div>

        <div className="rounded-md bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">Total Bags</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {summary.bags.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-md bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">Total Kgs</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {summary.kgs.toLocaleString("en-IN", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 3,
            })}
          </p>
        </div>
      </div>

      <Separator />

      {/* Amount Summary */}

      <div className="mt-4 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <div className="space-y-3">
          <p className="max-w-md text-xs text-muted-foreground">
            GST shown is a preview. Final GST rates and amounts will be
            recalculated and validated by the invoice backend.
          </p>

          {isExistingInvoice ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setPreviewOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setPreviewOpen(true);
                }
              }}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium shadow-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Preview Invoice
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPreviewOpen(true)}
              disabled={selected.length === 0}
            >
              Preview Invoice
            </Button>
          )}
        </div>

        <div className="ml-auto w-full max-w-md space-y-3">
          <SummaryRow
            label="Taxable Amount"
            value={formatAmount(summary.subtotal)}
          />

          {gstType === "Intra-State" && (
            <>
              <SummaryRow
                label={`CGST (${summary.cgstRate}%)`}
                value={formatAmount(summary.cgstAmount)}
              />

              <SummaryRow
                label={`SGST (${summary.sgstRate}%)`}
                value={formatAmount(summary.sgstAmount)}
              />
            </>
          )}

          {gstType === "Inter-State" && (
            <SummaryRow
              label={`IGST (${summary.igstRate}%)`}
              value={formatAmount(summary.igstAmount)}
            />
          )}

          {!gstType && (
            <p className="text-xs text-destructive">
              GST type could not be determined. Please check Place of Supply.
            </p>
          )}

          <Separator />

          <SummaryRow
            label="Total GST"
            value={formatAmount(summary.totalTax)}
          />

          <div className="flex items-center justify-between gap-4">
            <span className="font-semibold">Grand Total</span>
            <span className="text-xl font-bold tabular-nums">
              {formatAmount(summary.grandTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* Invoice Preview */}

      <InvoicePreviewSheet
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        dispatches={selected}
        summary={summary}
        gstType={gstType}
        buyerDetails={buyerDetails}
        sellerDetails={sellerDetails}
        invoiceDate={invoiceDate}
      />
    </div>
  );
}
