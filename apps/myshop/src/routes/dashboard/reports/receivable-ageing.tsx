import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkField } from "@/components/doctype/fields/link-field";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { callMethod } from "@/lib/call-method";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

type Filters = { asOfDate: string; buyer: string; broker: string };
export const Route = createFileRoute("/dashboard/reports/receivable-ageing")({ component: Report });

function Report() {
  const today = useMemo(localToday, []);
  const [asOfDate, setAsOfDate] = useState(today);
  const [buyer, setBuyer] = useState("All");
  const [broker, setBroker] = useState("All");
  const [filters, setFilters] = useState<Filters>({ asOfDate: today, buyer: "All", broker: "All" });
  const [data, setData] = useState<DueRecoveryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    void callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: filters.asOfDate, buyer: filters.buyer, broker: filters.broker })
      .then((result) => { if (active) setData(result); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Unable to load report."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters]);
  const rows = useMemo(() => (data?.records ?? []).map((r) => {
    const outstanding = outstandingAmount(r);
    const overdue = daysOverdue(r.due_date, filters.asOfDate);
    const bucket = !r.due_date ? "Due Date Not Set" : overdue === 0 ? "Current / Not Due" : overdue <= 30 ? "1–30 Days" : overdue <= 60 ? "31–60 Days" : overdue <= 90 ? "61–90 Days" : "Over 90 Days";
    return { ...r, outstanding, overdue, bucket };
  }).filter((r) => r.outstanding > 0.01), [data, filters.asOfDate]);
  const labels = ["Current / Not Due", "Due Date Not Set", "1–30 Days", "31–60 Days", "61–90 Days", "Over 90 Days"];
  const buckets = labels.map((label) => ({ label, rows: rows.filter((r) => r.bucket === label) }));
  const total = rows.reduce((s, r) => s + r.outstanding, 0);
  const overdueTotal = rows.filter((r) => r.overdue > 0).reduce((s, r) => s + r.outstanding, 0);
  const buyerRows = useMemo(() => {
    const map = new Map<string, { name: string; invoices: number; total: number; overdue: number }>();
    for (const r of rows) { const v = map.get(r.party) ?? { name: r.party_title || r.party, invoices: 0, total: 0, overdue: 0 }; v.invoices++; v.total += r.outstanding; if (r.overdue) v.overdue += r.outstanding; map.set(r.party, v); }
    return [...map.values()].sort((a,b) => b.total-a.total);
  }, [rows]);
  const reset = () => { setAsOfDate(today); setBuyer("All"); setBroker("All"); setFilters({ asOfDate: today, buyer: "All", broker: "All" }); };
  return <PageContainer><div className="flex min-w-0 flex-1 flex-col gap-3">
    <GlobalToolbar title="Receivable Ageing" description={`Outstanding invoices grouped by actual due date as of ${formatDate(filters.asOfDate)}.`} actions={[{ id: "print", label: "Print", icon: Printer, variant: "outline", disabled: loading || !data, onClick: () => window.print() }]} />
    <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
      <label className="space-y-2 text-sm"><span>Ageing As Of</span><Input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} /></label>
      <div className="space-y-2 text-sm"><span>Buyer</span><LinkField doctype="Party" filters={{ party_type: "Buyer" }} value={buyer === "All" ? "" : buyer} onChange={(value) => setBuyer(value || "All")} placeholder="All Buyers" clearable /></div>
      <div className="space-y-2 text-sm"><span>Broker</span><LinkField doctype="Broker" value={broker === "All" ? "" : broker} onChange={(value) => setBroker(value || "All")} placeholder="All Brokers" clearable /></div>
      <div className="flex items-end gap-2"><Button disabled={!asOfDate || loading} onClick={() => setFilters({ asOfDate, buyer, broker })}>Generate Report</Button><Button variant="outline" onClick={reset}><RotateCcw /> Reset</Button></div>
    </section>
    {error && <p className="text-sm text-destructive">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-3">{[{t:"Total Outstanding",v:formatCurrency(total)},{t:"Overdue Outstanding",v:formatCurrency(overdueTotal)},{t:"Open Invoices",v:String(rows.length)}].map(x => <div key={x.t} className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">{x.t}</p><p className="text-xl font-bold tabular-nums">{x.v}</p></div>)}</div>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Ageing Summary</div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="px-4 py-3 text-left">Ageing Bucket</th><th className="px-4 py-3 text-right">Invoices</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead><tbody>{buckets.map(b => <tr key={b.label} className="border-t"><td className="px-4 py-3">{b.label}</td><td className="px-4 py-3 text-right">{b.rows.length}</td><td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(b.rows.reduce((s,r)=>s+r.outstanding,0))}</td></tr>)}</tbody></table></div></section>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Buyer-wise Ageing</div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="px-4 py-3 text-left">Buyer</th><th className="px-4 py-3 text-right">Invoices</th><th className="px-4 py-3 text-right">Outstanding</th><th className="px-4 py-3 text-right">Overdue</th></tr></thead><tbody>{buyerRows.map(r=><tr key={r.name} className="border-t"><td className="px-4 py-3">{r.name}</td><td className="px-4 py-3 text-right">{r.invoices}</td><td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(r.total)}</td><td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(r.overdue)}</td></tr>)}{!buyerRows.length&&<tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">{loading?"Loading...":"No outstanding invoices."}</td></tr>}</tbody></table></div></section>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Invoice-wise Details</div><div className="overflow-x-auto"><table className="w-full min-w-[1120px] table-fixed text-sm"><thead className="bg-muted/50"><tr>{[{label:"Invoice",align:"text-left",width:"w-[110px]"},{label:"Buyer",align:"text-left",width:"w-[150px]"},{label:"Broker",align:"text-left",width:"w-[130px]"},{label:"Bill Date",align:"text-center",width:"w-[105px]"},{label:"Due Date",align:"text-center",width:"w-[105px]"},{label:"Ageing",align:"text-left",width:"w-[145px]"},{label:"Invoice Amount",align:"text-right",width:"w-[125px]"},{label:"Allocated",align:"text-right",width:"w-[115px]"},{label:"Outstanding",align:"text-right",width:"w-[135px]"}].map(x=><th key={x.label} className={`px-3 py-3 font-semibold whitespace-nowrap ${x.align} ${x.width}`}>{x.label}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.invoice_no} className="border-t"><td className="px-3 py-3 text-left font-medium whitespace-nowrap">{r.invoice_no}</td><td className="px-3 py-3 text-left">{r.party_title||r.party}</td><td className="px-3 py-3 text-left">{r.broker_title||r.broker||"—"}</td><td className="px-3 py-3 text-center whitespace-nowrap">{formatDate(r.bill_date)}</td><td className="px-3 py-3 text-center whitespace-nowrap">{r.due_date?formatDate(r.due_date):"Not set"}</td><td className="px-3 py-3 text-left">{r.overdue? `${r.overdue} days overdue`:r.bucket}</td><td className="px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap">{formatCurrency(r.invoice_amount)}</td><td className="px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap">{formatCurrency(r.allocated_amount)}</td><td className="px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap">{formatCurrency(r.outstanding)}</td></tr>)}{!rows.length&&<tr><td colSpan={9} className="px-3 py-6 text-center text-muted-foreground">{loading?"Loading...":"No outstanding invoices."}</td></tr>}</tbody></table></div></section>
  </div></PageContainer>;
}
