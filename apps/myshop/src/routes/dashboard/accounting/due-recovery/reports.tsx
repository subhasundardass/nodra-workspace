import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { callMethod } from "@/lib/call-method";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

type CollectionReport = { records: { transaction_date: string; credit: number; received_by_name?: string }[] };

type RecoveryActivityReport = {
  name: string;
  buyer: string;
  buyer_title?: string;
  invoice?: string;
  contact_date: string;
  contact_type: string;
  handled_by_name?: string;
  notes: string;
  promised_amount?: number;
  promised_date?: string;
  next_follow_up_date?: string;
  status: string;
};

export const Route = createFileRoute("/dashboard/accounting/due-recovery/reports")({
  loader: async () => {
    const asOfDate = localToday();
    const monthStart = `${asOfDate.slice(0, 7)}-01`;
    const [data, activityData, collectionData] = await Promise.all([
      callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" }),
      callMethod<{ records: RecoveryActivityReport[] }>("accounting.get_recovery_activities", {}),
      callMethod<CollectionReport>("accounting.get_buyer_payment_report", { from_date: monthStart, to_date: asOfDate, buyer: "All", transaction_type: "Receipt" }),
    ]);
    return { asOfDate, data, activities: activityData.records ?? [], collections: collectionData.records ?? [] };
  },
  component: RecoveryReports,
});

function RecoveryReports() {
  const { asOfDate, data, activities, collections } = Route.useLoaderData();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState(asOfDate);
  const [buyer, setBuyer] = useState("All");
  const [broker, setBroker] = useState("All");
  const [applied, setApplied] = useState({ fromDate: "", toDate: asOfDate, buyer: "All", broker: "All" });
  const rows = useMemo(() => (data.records ?? []).map((invoice) => ({ ...invoice, outstanding: outstandingAmount(invoice), overdueDays: daysOverdue(invoice.due_date, asOfDate) })).filter((row) => row.outstanding > 0.01 && (!applied.fromDate || row.bill_date >= applied.fromDate) && (!applied.toDate || row.bill_date <= applied.toDate) && (applied.buyer === "All" || row.party === applied.buyer) && (applied.broker === "All" || row.broker === applied.broker)), [data.records, asOfDate, applied]);
  const total = rows.reduce((sum, row) => sum + row.outstanding, 0);
  const collectedThisMonth = collections.reduce((sum, row) => sum + Number(row.credit ?? 0), 0);
  const dailyCollections = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of collections) {
      const date = String(row.transaction_date).slice(0, 10);
      grouped.set(date, (grouped.get(date) ?? 0) + Number(row.credit ?? 0));
    }
    return [...grouped.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [collections]);
  const paymentPromises = activities.filter((item) => item.status === "Payment Promised");
  const missedPromises = paymentPromises.filter((item) => item.promised_date && item.promised_date < asOfDate);
  const disputedActivities = activities.filter((item) => item.status === "Disputed" || item.status === "Escalated");
  const employeeRows = useMemo(() => {
    const grouped = new Map<string, { employee: string; interactions: number; promises: number; promisedAmount: number; collected: number }>();
    for (const item of activities) {
      const employee = item.handled_by_name || "Unassigned";
      const row = grouped.get(employee) ?? { employee, interactions: 0, promises: 0, promisedAmount: 0, collected: 0 };
      row.interactions += 1;
      if (item.status === "Payment Promised") {
        row.promises += 1;
        row.promisedAmount += Number(item.promised_amount ?? 0);
      }
      grouped.set(employee, row);
    }
    for (const receipt of collections) {
      const employee = receipt.received_by_name || "Unassigned";
      const row = grouped.get(employee) ?? { employee, interactions: 0, promises: 0, promisedAmount: 0, collected: 0 };
      row.collected += Number(receipt.credit ?? 0);
      grouped.set(employee, row);
    }
    return [...grouped.values()].sort((a, b) => b.interactions - a.interactions);
  }, [activities, collections]);
  const ageing = [
    { label: "Current / Not Due", amount: rows.filter((row) => Boolean(row.due_date) && row.overdueDays === 0).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "Due Date Not Set", amount: rows.filter((row) => !row.due_date).reduce((sum, row) => sum + row.outstanding, 0) },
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
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">Invoice Outstanding</p><p className="text-2xl font-semibold tabular-nums">{formatCurrency(total)}</p><p className="text-xs text-muted-foreground">{rows.length} open invoices · {buyerRows.length} buyers</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">Unallocated Buyer Advances</p><p className="text-2xl font-semibold tabular-nums">{formatCurrency((data.buyerAdvances ?? []).reduce((sum, item) => sum + Number(item.advance_balance ?? 0), 0))}</p><p className="text-xs text-muted-foreground">Posted receipt value not linked to invoice allocations</p></div>
        </div>
        <section className="overflow-hidden rounded-lg border bg-card">
          <div className="border-b px-4 py-3"><h2 className="font-semibold">Buyer Advance Balances</h2></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Buyer</th><th className="px-4 py-3 text-right">Unallocated Advance</th></tr></thead><tbody>{(data.buyerAdvances ?? []).map((item) => <tr key={item.buyer} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3">{data.buyers.find((buyer) => buyer.value === item.buyer)?.label || item.buyer}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(Number(item.advance_balance))}</td></tr>)}{!(data.buyerAdvances ?? []).length && <tr><td colSpan={2} className="px-4 py-8 text-center text-muted-foreground">No unallocated buyer advances.</td></tr>}</tbody></table></div>
        </section>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">Collections This Month</p><p className="text-2xl font-semibold tabular-nums">{formatCurrency(collectedThisMonth)}</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">Collection Days</p><p className="text-2xl font-semibold tabular-nums">{dailyCollections.length}</p></div>
        </div>
        <section className="overflow-hidden rounded-lg border bg-card">
          <div className="border-b px-4 py-3"><h2 className="font-semibold">Daily Collection Summary</h2></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Receipt Date</th><th className="px-4 py-3 text-right">Amount Collected</th></tr></thead><tbody>{dailyCollections.map(([date, amount]) => <tr key={date} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3">{formatDate(date)}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(amount)}</td></tr>)}{!dailyCollections.length && <tr><td colSpan={2} className="px-4 py-8 text-center text-muted-foreground">No receipts recorded this month.</td></tr>}</tbody></table></div>
        </section>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Payment Promises</p><p className="mt-1 text-xl font-semibold">{paymentPromises.length}</p><p className="text-xs text-muted-foreground">{formatCurrency(paymentPromises.reduce((sum, item) => sum + Number(item.promised_amount ?? 0), 0))} committed</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Missed Commitments</p><p className="mt-1 text-xl font-semibold">{missedPromises.length}</p><p className="text-xs text-muted-foreground">Promised date has passed</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Disputed / Escalated</p><p className="mt-1 text-xl font-semibold">{disputedActivities.length}</p><p className="text-xs text-muted-foreground">Accounts needing management attention</p></div>
        </div>
        <section className="overflow-hidden rounded-lg border bg-card">
          <div className="border-b px-4 py-3"><h2 className="font-semibold">Payment Promise & Recovery History</h2><p className="text-xs text-muted-foreground">Latest saved buyer interactions and payment commitments.</p></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Buyer / Invoice</th><th className="px-4 py-3">Discussion</th><th className="px-4 py-3 text-right">Promise</th><th className="px-4 py-3">Promised Date</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{activities.map((item) => <tr key={item.name} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3 whitespace-nowrap">{formatDate(String(item.contact_date).slice(0,10))}</td><td className="px-4 py-3"><div>{item.buyer_title || item.buyer}</div><div className="text-xs text-muted-foreground">{item.invoice || "Buyer account"}</div></td><td className="px-4 py-3 min-w-56 max-w-sm">{item.notes}</td><td className="px-4 py-3 text-right tabular-nums">{Number(item.promised_amount) > 0 ? formatCurrency(Number(item.promised_amount)) : "—"}</td><td className="px-4 py-3 whitespace-nowrap">{item.promised_date ? formatDate(item.promised_date) : "—"}</td><td className="px-4 py-3">{item.status}</td></tr>)}{!activities.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No recovery activities recorded.</td></tr>}</tbody></table></div>
        </section>
        <section className="overflow-hidden rounded-lg border bg-card">
          <div className="border-b px-4 py-3"><h2 className="font-semibold">Employee-wise Recovery Activity</h2><p className="text-xs text-muted-foreground">Interaction and payment-promise activity by assigned employee.</p></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Employee</th><th className="px-4 py-3 text-right">Interactions</th><th className="px-4 py-3 text-right">Promises</th><th className="px-4 py-3 text-right">Promised Amount</th><th className="px-4 py-3 text-right">Collections This Month</th></tr></thead><tbody>{employeeRows.map((row) => <tr key={row.employee} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3">{row.employee}</td><td className="px-4 py-3 text-right tabular-nums">{row.interactions}</td><td className="px-4 py-3 text-right tabular-nums">{row.promises}</td><td className="px-4 py-3 text-right tabular-nums">{formatCurrency(row.promisedAmount)}</td><td className="px-4 py-3 text-right tabular-nums">{formatCurrency(row.collected)}</td></tr>)}{!employeeRows.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No employee activity recorded.</td></tr>}</tbody></table></div>
        </section>
        <div className="grid gap-3 xl:grid-cols-2">
          <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3"><h2 className="font-semibold">Ageing Summary</h2></div><table className="w-full text-sm"><tbody>{ageing.map((item) => <tr key={item.label} className="border-b last:border-0"><td className="px-4 py-3">{item.label}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(item.amount)}</td></tr>)}</tbody></table></section>
          <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3"><h2 className="font-semibold">Buyer-wise Outstanding</h2></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-3">Buyer</th><th className="px-4 py-3 text-right">Invoices</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead><tbody>{buyerRows.map((row) => <tr key={row.name} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3">{row.name}</td><td className="px-4 py-3 text-right tabular-nums">{row.invoices}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(row.amount)}</td></tr>)}{!buyerRows.length && <tr><td colSpan={3} className="px-4 py-10 text-center text-muted-foreground">No records for the selected filters.</td></tr>}</tbody></table></div></section>
        </div>
      </div>
    </PageContainer>
  );
}
