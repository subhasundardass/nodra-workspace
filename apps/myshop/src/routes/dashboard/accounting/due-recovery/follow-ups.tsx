import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

export const Route = createFileRoute("/dashboard/accounting/due-recovery/follow-ups")({
  loader: async () => {
    const asOfDate = localToday();
    const data = await callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" });
    return { asOfDate, data };
  },
  component: RecoveryFollowUps,
});
import { callMethod } from "@/lib/call-method";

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

  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <GlobalToolbar
          title="Recovery Follow-ups"
          description="Worklist of overdue buyer invoices that need collection follow-up."
          actions={[{ id: "receive", label: "Receive Payment", onClick: () => { window.location.href = "/dashboard/accounting/receipt-entry"; } }]}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Invoices to follow up</p><p className="mt-1 text-xl font-semibold tabular-nums">{rows.length}</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Follow-up outstanding</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(total)}</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">As of</p><p className="mt-1 text-xl font-semibold">{formatDate(asOfDate)}</p></div>
        </div>
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice, buyer or broker" className="pl-9" /></div>
          <select value={age} onChange={(event) => setAge(event.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3 text-sm sm:w-48"><option value="all">All overdue</option><option value="30">1–30 days</option><option value="31-60">31–60 days</option><option value="61-90">61–90 days</option><option value="90+">Over 90 days</option></select>
        </div>
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-3">Invoice / Date</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Broker</th><th className="px-4 py-3 text-right">Outstanding</th><th className="px-4 py-3 text-right">Overdue</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.invoice_no} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3"><div className="font-medium">{row.invoice_no}</div><div className="text-xs text-muted-foreground">{formatDate(row.bill_date)}</div></td><td className="px-4 py-3">{row.party_title || row.party}</td><td className="px-4 py-3">{row.broker_title || "—"}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(row.outstanding)}</td><td className="px-4 py-3 text-right"><Badge variant={row.overdueDays > 60 ? "destructive" : "secondary"}>{row.overdueDays} days</Badge></td><td className="px-4 py-3 text-right"><Button size="sm" variant="outline" asChild><Link to="/dashboard/accounting/receipt-entry">Record receipt</Link></Button></td></tr>)}{!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">No overdue invoices match this filter.</td></tr>}</tbody></table></div>
        </div>
        <p className="text-xs text-muted-foreground">This worklist is calculated from confirmed invoices and posted receipt allocations. Recording a receipt updates the outstanding position automatically.</p>
      </div>
    </PageContainer>
  );
}
