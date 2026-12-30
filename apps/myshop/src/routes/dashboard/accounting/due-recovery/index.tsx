import { useMemo } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, CalendarClock, IndianRupee, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { callMethod } from "@/lib/call-method";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

type CollectionReport = { records: { transaction_date: string; credit: number }[] };

type RecoveryActivitySummary = {
  name: string;
  buyer: string;
  buyer_title?: string;
  status: string;
  promised_amount?: number;
  promised_date?: string;
  next_follow_up_date?: string;
};

export const Route = createFileRoute("/dashboard/accounting/due-recovery/")({
  loader: async () => {
    const asOfDate = localToday();
    const monthStart = `${asOfDate.slice(0, 7)}-01`;
    const previousMonthEnd = new Date(`${monthStart}T00:00:00.000Z`);
    previousMonthEnd.setUTCDate(0);
    const previousMonthTo = previousMonthEnd.toISOString().slice(0, 10);
    const previousMonthStartDate = new Date(`${previousMonthTo}T00:00:00.000Z`);
    previousMonthStartDate.setUTCDate(1);
    const previousMonthFrom = previousMonthStartDate.toISOString().slice(0, 10);
    const [data, activityData, currentCollections, previousCollections] = await Promise.all([
      callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" }),
      callMethod<{ records: RecoveryActivitySummary[] }>("accounting.get_recovery_activities", {}),
      callMethod<CollectionReport>("accounting.get_buyer_payment_report", { from_date: monthStart, to_date: asOfDate, buyer: "All", transaction_type: "Receipt" }),
      callMethod<CollectionReport>("accounting.get_buyer_payment_report", { from_date: previousMonthFrom, to_date: previousMonthTo, buyer: "All", transaction_type: "Receipt" }),
    ]);
    return { asOfDate, data, activities: activityData.records ?? [], currentCollections: currentCollections.records ?? [], previousCollections: previousCollections.records ?? [] };
  },
  component: DueRecoveryDashboard,
});

function MetricCard({ title, value, description, icon: Icon }: { title: string; value: string; description: string; icon: LucideIcon }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 pt-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-2xl font-semibold tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <span className="rounded-md bg-muted p-2"><Icon className="size-4 text-muted-foreground" /></span>
      </CardContent>
    </Card>
  );
}

function DueRecoveryDashboard() {
  const { asOfDate, data, activities, currentCollections, previousCollections } = Route.useLoaderData();
  const router = useRouter();
  const invoices = useMemo(() => (data.records ?? []).map((invoice) => ({ ...invoice, outstanding: outstandingAmount(invoice), overdueDays: daysOverdue(invoice.due_date, asOfDate) })).filter((invoice) => invoice.outstanding > 0.01), [data.records, asOfDate]);
  const totalOutstanding = (data.partyBalances ?? []).reduce((sum, row) => sum + Math.max(0, Number(row.balance ?? 0)), 0);
  const totalAdvances = (data.buyerAdvances ?? []).reduce((sum, row) => sum + Math.max(0, Number(row.advance_balance ?? 0)), 0);
  const collectedThisMonth = currentCollections.reduce((sum, row) => sum + Number(row.credit ?? 0), 0);
  const collectedPreviousMonth = previousCollections.reduce((sum, row) => sum + Number(row.credit ?? 0), 0);
  const collectionChange = collectedPreviousMonth > 0 ? ((collectedThisMonth - collectedPreviousMonth) / collectedPreviousMonth) * 100 : null;
  const overdueInvoices = invoices.filter((row) => row.overdueDays > 0);
  const missingDueDateInvoices = invoices.filter((row) => !row.due_date);
  const overdueAmount = overdueInvoices.reduce((sum, row) => sum + row.outstanding, 0);
  const overdueBuyers = new Set(overdueInvoices.map((row) => row.party)).size;
  const promisesDueToday = activities.filter((item) => item.status === "Payment Promised" && item.promised_date === asOfDate);
  const missedPromises = activities.filter((item) => item.status === "Payment Promised" && item.promised_date && item.promised_date < asOfDate);
  const followUpsDueToday = activities.filter((item) => item.next_follow_up_date && item.next_follow_up_date <= asOfDate && !["Recovered"].includes(item.status));
  const buckets = [
    { label: "1–30 days", amount: invoices.filter((row) => row.overdueDays >= 1 && row.overdueDays <= 30).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "31–60 days", amount: invoices.filter((row) => row.overdueDays >= 31 && row.overdueDays <= 60).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "61–90 days", amount: invoices.filter((row) => row.overdueDays >= 61 && row.overdueDays <= 90).reduce((sum, row) => sum + row.outstanding, 0) },
    { label: "Over 90 days", amount: invoices.filter((row) => row.overdueDays > 90).reduce((sum, row) => sum + row.outstanding, 0) },
  ];
  const topBuyers = [...(data.partyBalances ?? [])].filter((row) => Number(row.balance) > 0).sort((a, b) => Number(b.balance) - Number(a.balance)).slice(0, 8);

  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <GlobalToolbar
          title="Due Recovery"
          description={`Buyer receivables and overdue recovery position as of ${asOfDate}.`}
          actions={[
            { id: "refresh", label: "Refresh", variant: "outline", onClick: () => void router.invalidate().catch((error) => toast.error(error instanceof Error ? error.message : "Refresh failed.")) },
            { id: "receive", label: "Receive Payment", onClick: () => void router.navigate({ to: "/dashboard/accounting/receipt-entry" }) },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="Total Buyer Outstanding" value={formatCurrency(totalOutstanding)} description="Net buyer debit balances" icon={IndianRupee} />
          <MetricCard title="Overdue Amount" value={formatCurrency(overdueAmount)} description="Invoices past their due date" icon={AlertCircle} />
          <MetricCard title="Overdue Buyers" value={String(overdueBuyers)} description="Buyers with overdue invoices" icon={Users} />
          <MetricCard title="Open Invoices" value={String(invoices.length)} description="Invoices with an unpaid balance" icon={CalendarClock} />
          <MetricCard title="Due Date Missing" value={String(missingDueDateInvoices.length)} description="Set buyer terms or invoice due dates" icon={AlertCircle} />
          <MetricCard title="Unallocated Advances" value={formatCurrency(totalAdvances)} description="Buyer receipts not yet allocated to invoices" icon={IndianRupee} />
          <MetricCard title="Collected This Month" value={formatCurrency(collectedThisMonth)} description={collectionChange === null ? "No previous-month baseline" : `${collectionChange >= 0 ? "+" : ""}${collectionChange.toFixed(1)}% vs previous month`} icon={IndianRupee} />
          <MetricCard title="Promises Due Today" value={String(promisesDueToday.length)} description={formatCurrency(promisesDueToday.reduce((sum, item) => sum + Number(item.promised_amount ?? 0), 0)) + " promised"} icon={CalendarClock} />
          <MetricCard title="Missed Promises" value={String(missedPromises.length)} description="Payment commitments past date" icon={AlertCircle} />
          <MetricCard title="Follow-ups Due" value={String(followUpsDueToday.length)} description="Next actions due on or before today" icon={Users} />
        </div>
        <div className="grid gap-3 xl:grid-cols-[1.1fr_1fr]">
          <Card>
            <CardHeader><CardTitle className="text-base">Ageing Summary</CardTitle><CardDescription>Outstanding invoice value by overdue age.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {buckets.map((bucket) => {
                const percent = overdueAmount > 0 ? Math.min(100, bucket.amount / overdueAmount * 100) : 0;
                return <div key={bucket.label} className="space-y-1.5"><div className="flex justify-between gap-3 text-sm"><span>{bucket.label}</span><span className="font-medium tabular-nums">{formatCurrency(bucket.amount)}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></div></div>;
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div><CardTitle className="text-base">Highest Outstanding Buyers</CardTitle><CardDescription>Ranked by current ledger balance.</CardDescription></div>
              <Button variant="ghost" size="sm" asChild><Link to="/dashboard/accounting/due-recovery/reports">View report <ArrowRight /></Link></Button>
            </CardHeader>
            <CardContent>
              {topBuyers.length ? <div className="divide-y">{topBuyers.map((buyer) => <div key={buyer.party} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 truncate">{buyer.party_title || buyer.party}</span><span className="shrink-0 font-medium tabular-nums">{formatCurrency(Number(buyer.balance))}</span></div>)}</div> : <p className="py-6 text-center text-sm text-muted-foreground">No outstanding buyer balances.</p>}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle className="text-base">Priority Recovery</CardTitle><CardDescription>Oldest unpaid invoices requiring attention.</CardDescription></div>
            <Button variant="outline" size="sm" asChild><Link to="/dashboard/accounting/due-recovery/follow-ups">Open follow-up list <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            {overdueInvoices.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Buyer</th><th className="py-2 pr-3 text-right">Outstanding</th><th className="py-2 text-right">Overdue</th></tr></thead><tbody>{[...overdueInvoices].sort((a, b) => b.overdueDays - a.overdueDays).slice(0, 8).map((row) => <tr key={row.invoice_no} className="border-b last:border-0"><td className="py-2 pr-3 font-medium">{row.invoice_no}</td><td className="py-2 pr-3">{row.party_title || row.party}</td><td className="py-2 pr-3 text-right tabular-nums">{formatCurrency(row.outstanding)}</td><td className="py-2 text-right"><Badge variant={row.overdueDays > 60 ? "destructive" : "secondary"}>{row.overdueDays} days</Badge></td></tr>)}</tbody></table></div> : <p className="py-6 text-center text-sm text-muted-foreground">No overdue invoices as of {asOfDate}.</p>}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
