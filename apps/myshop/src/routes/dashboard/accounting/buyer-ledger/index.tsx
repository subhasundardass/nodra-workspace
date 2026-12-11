import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { useDataTable } from "@/hooks/use-data-table";
import { callMethod } from "@/lib/call-method";
import {
  createBuyerLedgerColumns,
  type BuyerLedgerRecord,
} from "@/features/accounting/buyer-ledger/columns";
import {
  BuyerLedgerFilter,
  type BuyerLedgerBuyer,
} from "@/features/accounting/buyer-ledger/filter";

type ReportResponse = {
  records: Omit<BuyerLedgerRecord, "balance">[];
  buyers: BuyerLedgerBuyer[];
  openingBalance: number;
};
type Filters = { buyer: string; fromDate: string; toDate: string };

function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function firstDayOfMonth(today: string) {
  return `${today.slice(0, 7)}-01`;
}
function formatDate(value: string) {
  const [year, month, day] = String(value ?? "")
    .slice(0, 10)
    .split("-");
  return year && month && day ? `${day}/${month}/${year}` : value || "—";
}

export const Route = createFileRoute("/dashboard/accounting/buyer-ledger/")({
  loader: async () => {
    const result = await callMethod<{ doctype: DocTypeDefinition }>(
      "nodra.doctype.get",
      { name: "Transaction" },
    );
    if (!result.doctype)
      throw new Error('DocType "Transaction" is not registered.');
    return { doctype: result.doctype };
  },
  component: BuyerLedgerRoute,
});

function BuyerLedgerRoute() {
  const { doctype } = Route.useLoaderData();
  const today = useMemo(localToday, []);
  const defaultFromDate = firstDayOfMonth(today);
  const [buyer, setBuyer] = useState("");
  const [fromDate, setFromDate] = useState(defaultFromDate);
  const [toDate, setToDate] = useState(today);
  const [applied, setApplied] = useState<Filters>({
    buyer: "",
    fromDate: defaultFromDate,
    toDate: today,
  });
  const [buyers, setBuyers] = useState<BuyerLedgerBuyer[]>([]);
  const [records, setRecords] = useState<BuyerLedgerRecord[]>([]);
  const [openingBalance, setOpeningBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (applied.buyer) setLoading(true);
    void callMethod<ReportResponse>("accounting.get_buyer_ledger_statement", {
      buyer: applied.buyer,
      from_date: applied.fromDate,
      to_date: applied.toDate,
    })
      .then((response) => {
        if (!active) return;
        setBuyers(response.buyers ?? []);
        const opening = Number(response.openingBalance ?? 0);
        let balance = opening;
        setOpeningBalance(applied.buyer ? opening : null);
        setRecords(
          (response.records ?? []).map((record) => {
            balance += Number(record.debit ?? 0) - Number(record.credit ?? 0);
            return {
              ...record,
              debit: Number(record.debit ?? 0),
              credit: Number(record.credit ?? 0),
              balance,
            };
          }),
        );
      })
      .catch((error: unknown) => {
        if (active)
          toast.error(
            error instanceof Error
              ? error.message
              : "Failed to load buyer ledger.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, refreshKey]);

  const columns = useMemo(createBuyerLedgerColumns, []);
  const { table } = useDataTable({
    data: records,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
  });
  const closingBalance = records.at(-1)?.balance ?? openingBalance ?? 0;
  const applyFilters = () => {
    if (!buyer) {
      toast.error("Select a buyer.");
      return;
    }
    if (fromDate > toDate) {
      toast.error("From Date cannot be greater than To Date.");
      return;
    }
    setApplied({ buyer, fromDate, toDate });
    table.setPageIndex(0);
  };
  const resetFilters = () => {
    setBuyer("");
    setFromDate(defaultFromDate);
    setToDate(today);
    setApplied({ buyer: "", fromDate: defaultFromDate, toDate: today });
    setRecords([]);
    setOpeningBalance(null);
    table.setPageIndex(0);
  };
  const buyerTitle =
    buyers.find((option) => option.buyer === applied.buyer)?.buyer_title ||
    applied.buyer;

  return (
    <DocTypeListTemplate
      title="Buyer Ledger Statement"
      doctype={doctype}
      description={
        applied.buyer
          ? `${buyerTitle} · ${formatDate(applied.fromDate)} to ${formatDate(applied.toDate)}`
          : "Select a buyer and date range to view the ledger."
      }
      records={records}
      table={table}
      showCreateButton={false}
      loading={loading}
      onRefresh={() => setRefreshKey((value) => value + 1)}
      pageSize={20}
      totals={[
        {
          fieldname: "debit",
          label: "Total Debit",
          decimals: 2,
          align: "right",
        },
        {
          fieldname: "credit",
          label: "Total Credit",
          decimals: 2,
          align: "right",
        },
      ]}
      beforeTable={
        <BuyerLedgerFilter
          buyer={buyer}
          fromDate={fromDate}
          toDate={toDate}
          buyers={buyers}
          loading={loading}
          openingBalance={applied.buyer ? openingBalance : null}
          closingBalance={closingBalance}
          onBuyerChange={setBuyer}
          onFromDateChange={setFromDate}
          onToDateChange={setToDate}
          onApply={applyFilters}
          onReset={resetFilters}
        />
      }
    />
  );
}
