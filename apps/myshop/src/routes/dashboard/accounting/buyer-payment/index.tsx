import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";

import DateField from "@/components/doctype/fields/date-field";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDataTable } from "@/hooks/use-data-table";
import { callMethod } from "@/lib/call-method";

type BuyerPaymentRecord = {
  transaction: string;
  transaction_date: string;
  transaction_type: string;
  reference_name: string;
  description: string;
  buyer: string;
  buyer_title: string;
  debit: number;
  credit: number;
};

type BuyerOption = { buyer: string; buyer_title: string };
type ReportResponse = { records: BuyerPaymentRecord[]; buyers: BuyerOption[] };
type Filters = {
  fromDate: string;
  toDate: string;
  buyer: string;
  transactionType: string;
};

function localDateToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  const [year, month, day] = String(value ?? "").slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function formatAmount(value: number) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const transactionTypes = ["All", "Invoiced", "Receipt", "Debit Note", "Credit Note"];

export const Route = createFileRoute("/dashboard/accounting/buyer-payment/")({
  component: RouteComponent,
});

function RouteComponent() {
  const today = useMemo(localDateToday, []);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [buyer, setBuyer] = useState("All");
  const [transactionType, setTransactionType] = useState("Receipt");
  const [appliedFilters, setAppliedFilters] = useState<Filters>({
    fromDate: today,
    toDate: today,
    buyer: "All",
    transactionType: "Receipt",
  });
  const [records, setRecords] = useState<BuyerPaymentRecord[]>([]);
  const [buyers, setBuyers] = useState<BuyerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void callMethod<ReportResponse>("accounting.get_buyer_payment_report", {
      from_date: appliedFilters.fromDate,
      to_date: appliedFilters.toDate,
      buyer: appliedFilters.buyer,
      transaction_type: appliedFilters.transactionType,
    })
      .then((response) => {
        if (!active) return;
        setRecords(response.records ?? []);
        setBuyers(response.buyers ?? []);
      })
      .catch((error: unknown) => {
        if (active) {
          toast.error(
            error instanceof Error ? error.message : "Failed to load buyer payments.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedFilters, refreshKey]);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  const columns = useMemo<ColumnDef<BuyerPaymentRecord>[]>(
    () => [
      {
        accessorKey: "transaction_date",
        header: "Date",
        cell: ({ row }) => formatDate(row.original.transaction_date),
      },
      {
        accessorKey: "reference_name",
        header: "Reference",
        cell: ({ row }) => row.original.reference_name || row.original.transaction,
      },
      {
        accessorKey: "buyer_title",
        header: "Buyer",
        cell: ({ row }) => row.original.buyer_title || row.original.buyer,
      },
      {
        accessorKey: "transaction_type",
        header: "Transaction Type",
        cell: ({ row }) =>
          row.original.transaction_type === "Sales Invoice"
            ? "Invoiced"
            : row.original.transaction_type === "Receipt Entry"
              ? "Receipt"
              : row.original.transaction_type,
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => row.original.description || "—",
      },
      {
        accessorKey: "debit",
        header: () => <div className="text-right">Debit</div>,
        cell: ({ row }) => (
          <div className="text-right tabular-nums">{formatAmount(row.original.debit)}</div>
        ),
      },
      {
        accessorKey: "credit",
        header: () => <div className="text-right">Credit</div>,
        cell: ({ row }) => (
          <div className="text-right tabular-nums">{formatAmount(row.original.credit)}</div>
        ),
      },
    ],
    [],
  );

  const { table } = useDataTable({
    data: records,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
  });

  const applyFilters = () => {
    setAppliedFilters({ fromDate, toDate, buyer, transactionType });
    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setFromDate(today);
    setToDate(today);
    setBuyer("All");
    setTransactionType("Receipt");
    setAppliedFilters({
      fromDate: today,
      toDate: today,
      buyer: "All",
      transactionType: "Receipt",
    });
    table.setPageIndex(0);
  };

  return (
    <DocTypeListTemplate
      title="Buyer Payment"
      description={`${records.length} transactions`}
      records={records}
      table={table}
      showCreateButton={false}
      loading={loading}
      onRefresh={() => setRefreshKey((value) => value + 1)}
      pageSize={20}
      totals={[
        { fieldname: "debit", label: "Total Debit", decimals: 2, align: "right" },
        { fieldname: "credit", label: "Total Credit", decimals: 2, align: "right" },
      ]}
      beforeTable={
        <div className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <label className="text-sm font-medium">From Date</label>
              <DateField value={fromDate} onChange={setFromDate} />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <label className="text-sm font-medium">To Date</label>
              <DateField value={toDate} onChange={setToDate} />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <label className="text-sm font-medium">Buyer</label>
              <Select value={buyer} onValueChange={setBuyer}>
                <SelectTrigger className="w-full"><SelectValue placeholder="All Buyers" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Buyers</SelectItem>
                  {buyers.map((option) => (
                    <SelectItem key={option.buyer} value={option.buyer}>
                      {option.buyer_title || option.buyer}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <label className="text-sm font-medium">Transaction Type</label>
              <Select value={transactionType} onValueChange={setTransactionType}>
                <SelectTrigger className="w-full"><SelectValue placeholder="All" /></SelectTrigger>
                <SelectContent>
                  {transactionTypes.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="button" onClick={applyFilters} disabled={invalidDateRange || loading}>
                Filter
              </Button>
              <Button type="button" variant="outline" onClick={resetFilters}>
                Reset
              </Button>
            </div>
          </div>
          {invalidDateRange && (
            <p className="text-sm text-destructive">From Date cannot be greater than To Date.</p>
          )}
        </div>
      }
    />
  );
}
