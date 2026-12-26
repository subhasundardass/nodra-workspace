import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { callMethod } from "@/lib/call-method";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

export const Route = createFileRoute("/dashboard/accounting/due-recovery/follow-ups")({
  loader: async () => {
    const asOfDate = localToday();
    const data = await callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" });
    return { asOfDate, data };
  },
  component: RecoveryFollowUps,
});
function RecoveryFollowUps() {
  const { asOfDate, data } = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [age, setAge] = useState("all");
  const rows = useMemo(() => (data.records ?? []).map((invoice) => ({ ...invoice, outstanding: outstandingAmount(invoice), overdueDays: daysOverdue(invoice.bill_date, asOfDate) })).filter((row) => {
    if (row.outstanding <= 0.01 || row.overdueDays <= 0) return false;
    if (age === "30" && row.overdueDays > 30) return false;
    if (age === "31-60" && (row.overdueDays < 31 || row.overdueDays > 60)) return false;
    if (age === "61-90" && (row.overdueDays < 61 || row.overdueDays > 90)) return false;
    if (age === "90+" && row.overdueDays <= 90) return false;
    const query = search.trim().toLowerCase();
    return !query || [row.invoice_no, row.party, row.party_title, row.broker_title].some((value) => String(value ?? "").toLowerCase().includes(query));
  }).sort((a, b) => b.overdueDays - a.overdueDays), [data.records, asOfDate, age, search]);
  const total = rows.reduce((sum, row) => sum + row.outstanding, 0);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">Recovery Follow-ups</h1><p className="text-sm text-muted-foreground">Worklist of overdue buyer invoices that need collection follow-up.</p></div><Button asChild><Link to="/dashboard/accounting/receipt-entry">Receive Payment</Link></Button></div>
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-md border bg-card p-3"><p className="text-xs text-muted-foreground">Invoices to follow up</p><p className="mt-1 text-xl font-semibold tabular-nums">{rows.length}</p></div><div className="rounded-md border bg-card p-3"><p className="text-xs text-muted-foreground">Follow-up outstanding</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(total)}</p></div><div className="rounded-md border bg-card p-3"><p className="text-xs text-muted-foreground">As of</p><p className="mt-1 text-xl font-semibold">{formatDate(asOfDate)}</p></div></div>
    <div className="flex flex-col gap-3 rounded-md border bg-card p-3 sm:flex-row sm:items-center"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice, buyer or broker" className="pl-9" /></div><select value={age} onChange={(event) => setAge(event.target.value)} className="h-[var(--ui-control-md)] rounded-md border bg-background px-3 text-sm sm:w-48"><option value="all">All overdue</option><option value="30">1–30 days</option><option value="31-60">31–60 days</option><option value="61-90">61–90 days</option><option value="90+">Over 90 days</option></select></div>
    <div className="overflow-hidden rounded-md border bg-card"><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-3 py-2">Invoice / Date</th><th className="px-3 py-2">Buyer</th><th className="px-3 py-2">Broker</th><th className="px-3 py-2 text-right">Outstanding</th><th className="px-3 py-2 text-right">Overdue</th><th className="px-3 py-2 text-right">Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.invoice_no} className="border-b odd:bg-muted/30 last:border-0"><td className="px-3 py-2"><div className="font-medium">{row.invoice_no}</div><div className="text-xs text-muted-foreground">{formatDate(row.bill_date)}</div></td><td className="px-3 py-2">{row.party_title || row.party}</td><td className="px-3 py-2">{row.broker_title || "—"}</td><td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(row.outstanding)}</td><td className="px-3 py-2 text-right"><Badge variant={row.overdueDays > 60 ? "destructive" : "secondary"}>{row.overdueDays} days</Badge></td><td className="px-3 py-2 text-right"><Button size="sm" variant="outline" asChild><Link to="/dashboard/accounting/receipt-entry">Record receipt</Link></Button></td></tr>)}{!rows.length && <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No overdue invoices match this filter.</td></tr>}</tbody></table></div></div>
    <p className="text-xs text-muted-foreground">This worklist is calculated from confirmed invoices and posted receipt allocations. Recording a receipt updates the outstanding position automatically.</p>
  </div>;
}
