import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import {
  createBuyerOutstandingColumns,
  type BuyerOutstandingRow,
} from "@/features/accounting/buyer-outstanding/columns";
import { BuyerOutstandingFilter } from "@/features/accounting/buyer-outstanding/filter";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { useDataTable } from "@/hooks/use-data-table";
import { callMethod } from "@/lib/call-method";

type InvoiceRecord = BuyerOutstandingRow & {
  party_title: string;
  broker: string;
  broker_title: string;
  broker_name: string;
  factory: string;
  invoice_amount: number;
  allocated_amount: number;
  buyer_balance: number;
};
type Option = { value: string; label: string };
type ReportResponse = {
  records: InvoiceRecord[];
  buyers: Option[];
  brokers: Option[];
  partyBalances: { party: string; party_title: string; balance: number }[];
};
type Filters = {
  date: string;
  broker: string;
  buyer: string;
  isBillWise: boolean;
};

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function dueDays(date: string, asOf: string) {
  const start = new Date(`${date.slice(0, 10)}T00:00:00Z`).getTime();
  const end = new Date(`${asOf}T00:00:00Z`).getTime();
  return Number.isFinite(start) && Number.isFinite(end)
    ? Math.max(0, Math.floor((end - start) / 86_400_000))
    : 0;
}

export const Route = createFileRoute(
  "/dashboard/accounting/buyer-outstanding/",
)({ component: RouteComponent });

function RouteComponent() {
  const today = useMemo(todayLocal, []);
  const [date, setDate] = useState(today);
  const [broker, setBroker] = useState("All");
  const [buyer, setBuyer] = useState("All");
  const [isBillWise, setIsBillWise] = useState(false);
  const [applied, setApplied] = useState<Filters>({
    date: today,
    broker: "All",
    buyer: "All",
    isBillWise: false,
  });
  const [records, setRecords] = useState<InvoiceRecord[]>([]);
  const [buyers, setBuyers] = useState<Option[]>([]);
  const [brokers, setBrokers] = useState<Option[]>([]);
  const [partyBalances, setPartyBalances] = useState<ReportResponse["partyBalances"]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void callMethod<ReportResponse>("accounting.get_buyer_outstanding_report", {
      as_of_date: applied.date,
      buyer: applied.buyer,
      broker: applied.broker,
    })
      .then((response) => {
        if (!active) return;
      const buyerInvoices = new Map<string, InvoiceRecord[]>();
      for (const source of response.records ?? []) {
        const rows = buyerInvoices.get(source.party) ?? [];
        rows.push(source);
        buyerInvoices.set(source.party, rows);
      }
      const allocated: InvoiceRecord[] = [];
      const paymentStatus = (due: number, invoiceTotal: number): InvoiceRecord["status"] =>
        due <= 0.01 ? "Paid" : due < invoiceTotal - 0.01 ? "Partially Paid" : "Due";
      for (const rows of buyerInvoices.values()) {
        rows.sort((a, b) => a.bill_date.localeCompare(b.bill_date) || a.invoice_no.localeCompare(b.invoice_no));
        if (rows.some((invoice) => Number(invoice.allocated_amount ?? 0) > 0)) {
          for (const invoice of rows) {
            const amount = Math.max(0, Number(invoice.invoice_amount ?? 0) - Number(invoice.allocated_amount ?? 0));
            if (amount <= 0.01) continue;
            allocated.push({
              ...invoice,
              id: invoice.invoice_no,
              broker_name: invoice.broker_title || invoice.broker_name || invoice.broker,
              factory: invoice.factory || "—",
              billed_amount: Number(invoice.invoice_amount ?? 0),
              amount,
              broker_amount: amount,
              status: paymentStatus(amount, Number(invoice.invoice_amount ?? 0)),
            });
          }
          continue;
        }
        let outstanding = Math.max(0, Number(rows[0]?.buyer_balance ?? 0));
        const balances = new Map<string, number>();
        for (const invoice of [...rows].reverse()) {
          const amount = Math.min(Number(invoice.invoice_amount ?? 0), outstanding);
          balances.set(invoice.invoice_no, amount);
          outstanding -= amount;
        }
        for (const invoice of rows) {
          const amount = balances.get(invoice.invoice_no) ?? 0;
          if (amount <= 0.01) continue;
          allocated.push({
            ...invoice,
            id: invoice.invoice_no,
            broker_name: invoice.broker_title || invoice.broker_name || invoice.broker,
            factory: invoice.factory || "—",
            billed_amount: Number(invoice.invoice_amount ?? 0),
            amount,
            broker_amount: amount,
            status: paymentStatus(amount, Number(invoice.invoice_amount ?? 0)),
          });
        }
      }
      setRecords(allocated);
        const buyerOptions = new Map((response.buyers ?? []).map((option) => [option.value, option]));
        for (const entry of response.partyBalances ?? []) {
          buyerOptions.set(entry.party, { value: entry.party, label: entry.party_title || entry.party });
        }
        setBuyers([...buyerOptions.values()].sort((a, b) => a.label.localeCompare(b.label)));
        setBrokers(response.brokers ?? []);
        setPartyBalances(response.partyBalances ?? []);
      })
      .catch((error: unknown) => {
        if (active)
          toast.error(
            error instanceof Error
              ? error.message
              : "Failed to load buyer outstanding.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied.date, applied.buyer, applied.broker, refreshKey]);

  const rows = useMemo<BuyerOutstandingRow[]>(() => {
    if (!applied.isBillWise && applied.broker === "All") {
      return partyBalances
        .filter((entry) => entry.balance > 0 && (applied.buyer === "All" || entry.party === applied.buyer))
        .map((entry) => ({
          id: entry.party,
          bill_date: "",
          invoice_no: "",
          party: entry.party_title || entry.party,
          factory: "",
          broker_name: "",
          amount: entry.balance,
          billed_amount: entry.balance,
          broker_amount: entry.balance,
          dues_days: 0,
          status: "Due",
        }));
    }
    const filteredRecords = records.filter((record) =>
      (applied.buyer === "All" || record.party === applied.buyer) &&
      (applied.broker === "All" || record.broker === applied.broker),
    );
    if (applied.isBillWise)
      return filteredRecords.map((record) => ({
        ...record,
        party: record.party_title || record.party,
        dues_days: dueDays(record.bill_date, applied.date),
      }));
    const groups = new Map<string, BuyerOutstandingRow>();
    for (const record of filteredRecords) {
      const key = `${record.party}\u0000${record.broker}`;
      const existing = groups.get(key);
      if (existing) {
        existing.broker_amount += record.broker_amount;
        existing.amount += record.amount;
        existing.billed_amount += record.billed_amount;
        if (record.bill_date < existing.bill_date)
          existing.bill_date = record.bill_date;
      } else {
        groups.set(key, {
          id: key,
          bill_date: record.bill_date,
          invoice_no: "",
          party: `${record.party_title || record.party}${record.broker_title ? ` (${record.broker_title})` : ""}`,
          factory: "",
          broker_name: record.broker_title || record.broker_name || record.broker,
          billed_amount: record.billed_amount,
          amount: record.amount,
          broker_amount: record.broker_amount,
          dues_days: dueDays(record.bill_date, applied.date),
          status: record.status,
        });
      }
    }
    return [...groups.values()];
  }, [records, applied, partyBalances]);
  const columns = useMemo(
    () => createBuyerOutstandingColumns(isBillWise),
    [isBillWise],
  );
  const { table } = useDataTable({
    data: rows,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
  });
  const filterOptions = (values: Option[]) =>
    values.map(({ value, label }) => [value, label] as [string, string]);
  const apply = () => {
    setApplied({ date, broker, buyer, isBillWise });
    table.setPageIndex(0);
  };
  const changeBillWise = (checked: boolean) => {
    setIsBillWise(checked);
    setApplied((current) => ({ ...current, isBillWise: checked }));
    table.setPageIndex(0);
  };
  const reset = () => {
    setDate(today);
    setBroker("All");
    setBuyer("All");
    setIsBillWise(false);
    setApplied({ date: today, broker: "All", buyer: "All", isBillWise: false });
    table.setPageIndex(0);
  };

  return (
    <DocTypeListTemplate
      title="Buyer Outstanding"
      description={`${rows.length} outstanding ${applied.isBillWise ? "bills" : "parties"} as of ${applied.date}`}
      records={rows}
      table={table}
      showCreateButton={false}
      loading={loading}
      onRefresh={() => setRefreshKey((value) => value + 1)}
      pageSize={20}
      beforeTable={
        <BuyerOutstandingFilter
          date={date}
          broker={broker}
          buyer={buyer}
          isBillWise={isBillWise}
          brokers={filterOptions(brokers)}
          buyers={filterOptions(buyers)}
          onDateChange={setDate}
          onBrokerChange={setBroker}
          onBuyerChange={setBuyer}
          onIsBillWiseChange={changeBillWise}
          onApply={apply}
          onReset={reset}
        />
      }
    />
  );
}
