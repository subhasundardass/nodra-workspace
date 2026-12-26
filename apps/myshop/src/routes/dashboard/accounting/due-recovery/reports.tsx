import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { callMethod } from "@/lib/call-method";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

export const Route = createFileRoute("/dashboard/accounting/due-recovery/reports")({
  loader: async () => {
    const asOfDate = localToday();
    const data = await callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" });
    return { asOfDate, data };
  },
  component: RecoveryReports,
});

function RecoveryReports() {
  const { asOfDate, data } = Route.useLoaderData();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState(asOfDate);
  const [buyer, setBuyer] = useState("All");
  const [broker, setBroker] = useState("All");
  const [applied, setApplied] = useState({ fromDate: "", toDate: asOfDate, buyer: "All", broker: "All" });
  const rows = useMemo(() => (data.records ?? []).map((invoice) => ({ ...invoice, outstanding: outstandingAmount(invoice), overdueDays: daysOverdue(invoice.bill_date, asOfDate) })).filter((row) => row.outstanding > 0.01 && (!applied.fromDate || row.bill_date >= applied.fromDate) && (!applied.toDate || row.bill_date <= applied.toDate) && (applied.buyer === "All" || row.party === applied.buyer) && (applied.broker === "All" || row.broker === applied.broker)), [data.records, asOfDate, applied]);
  const total = rows.reduce((sum, row) => sum + row.outstanding, 0);
  const ageing = [
    { label: "Current", amount: rows.filter((row) => row.overdueDays === 0).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "1–30 days", amount: rows.filter((row) => row.overdueDays >= 1 && row.overdueDays <= 30).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "31–60 days", amount: rows.filter((row) => row.overdueDays >= 31 && row.overdueDays <= 60).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "61–90 days", amount: rows.filter((row) => row.overdueDays >= 61 && row.overdueDays <= 90).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "Over 90 days", amount: rows.filter((row) => row.overdueDays > 90).reduce((sum, row) => sum + row.outstanding, 0) },
  ];
  const buyerRows = useMemo(() => {
    const groups = new Map<string, { name: string; amount: number; invoices: number }>();
    for (const row of rows) {
      const current = groups.get(row.party) ?? { name: row.party_title || row.party, amount: 0, invoices: 0 };
      current.amount += row.outstanding;
      current.invoices += 1;
      groups.set(row.party, current);
    }
    return [...groups.values()].sort((a, b) => b.amount - a.amount);
  }, [rows]);
  const reset = () => {
    setFromDate("");
    setToDate(asOfDate);
    setBuyer("All");
    setBroker("All");
    setApplied({ fromDate: "", toDate: asOfDate, buyer: "All", broker: "All" });
  };

  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <GlobalToolbar
          title="Recovery Reports"
          description={`Receivable ageing and buyer-wise recovery position as of ${formatDate(asOfDate)}.`}
          actions={[{ id: "print", label: "Print", icon: Printer, variant: "outline", onClick: () => window.print() }]}
        />
        <div className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
          <label className="space-y-2 text-sm"><span className="font-medium">Bill From</span><Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
          <label className="space-y-2 text-sm"><span className="font-medium">Bill To</span><Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
          <label className="space-y-2 text-sm"><span className="font-medium">Buyer</span><select value={buyer} onChange={(event) => setBuyer(event.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3 text-sm"><option value="All">All buyers</option>{(data.buyers ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="space-y-2 text-sm"><span className="font-medium">Broker</span><select value={broker} onChange={(event) => setBroker(event.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3 text-sm"><option value="All">All brokers</option>{(data.brokers ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4"><Button onClick={() => setApplied({ fromDate, toDate, buyer, broker })} disabled={Boolean(fromDate && toDate && fromDate > toDate)}>Generate Report</Button><Button variant="outline" onClick={reset}><RotateCcw /> Reset</Button></div>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm text-muted-foreground">Total receivables</p><p className="text-2xl font-semibold tabular-nums">{formatCurrency(total)}</p></div><p className="text-sm text-muted-foreground">{rows.length} open invoices · {buyerRows.length} buyers</p></div>
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3"><h2 className="font-semibold">Ageing Summary</h2></div><table className="w-full text-sm"><tbody>{ageing.map((item) => <tr key={item.label} className="border-b last:border-0"><td className="px-4 py-3">{item.label}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(item.amount)}</td></tr>)}</tbody></table></section>
          <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3"><h2 className="font-semibold">Buyer-wise Outstanding</h2></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Buyer</th><th className="px-4 py-3 text-right">Invoices</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead><tbody>{buyerRows.map((row) => <tr key={row.name} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3">{row.name}</td><td className="px-4 py-3 text-right tabular-nums">{row.invoices}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(row.amount)}</td></tr>)}{!buyerRows.length && <tr><td colSpan={3} className="px-4 py-10 text-center text-muted-foreground">No records for the selected filters.</td></tr>}</tbody></table></div></section>
        </div>
      </div>
    </PageContainer>
  );
}
