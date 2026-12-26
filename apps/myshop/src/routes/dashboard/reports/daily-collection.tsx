import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkField } from "@/components/doctype/fields/link-field";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { callMethod } from "@/lib/call-method";
import { formatCurrency, formatDate, localToday } from "@/features/accounting/due-recovery";

type Row = { transaction: string; transaction_date: string; reference_name?: string; description?: string; buyer: string; buyer_title?: string; debit: number; credit: number; received_by_name?: string };
type Response = { records: Row[]; buyers: { buyer: string; buyer_title: string }[] };
type Filters = { fromDate: string; toDate: string; buyer: string };
export const Route = createFileRoute("/dashboard/reports/daily-collection")({ component: Report });

function Report() {
  const today = useMemo(localToday, []);
  const monthStart = `${today.slice(0,7)}-01`;
  const [fromDate,setFromDate] = useState(monthStart);
  const [toDate,setToDate] = useState(today);
  const [buyer,setBuyer] = useState("All");
  const [filters,setFilters] = useState<Filters>({fromDate:monthStart,toDate:today,buyer:"All"});
  const [data,setData] = useState<Response>({records:[],buyers:[]});
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const invalid = Boolean(fromDate && toDate && fromDate > toDate);
  useEffect(() => {
    let active=true; setLoading(true); setError("");
    void callMethod<Response>("accounting.get_buyer_payment_report",{from_date:filters.fromDate,to_date:filters.toDate,buyer:filters.buyer,transaction_type:"Receipt"})
      .then(r=>{if(active)setData(r);})
      .catch((e:unknown)=>{if(active)setError(e instanceof Error?e.message:"Unable to load collection report.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[filters]);
  const rows=data.records??[];
  const total=rows.reduce((s,r)=>s+Number(r.credit??0),0);
  const daily=useMemo(()=>{
    const map=new Map<string,{date:string;count:number;amount:number}>();
    for(const r of rows){const date=String(r.transaction_date).slice(0,10);const v=map.get(date)??{date,count:0,amount:0};v.count++;v.amount+=Number(r.credit??0);map.set(date,v);}
    return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date));
  },[rows]);
  const buyers=useMemo(()=>{
    const map=new Map<string,{name:string;count:number;amount:number}>();
    for(const r of rows){const v=map.get(r.buyer)??{name:r.buyer_title||r.buyer,count:0,amount:0};v.count++;v.amount+=Number(r.credit??0);map.set(r.buyer,v);}
    return [...map.values()].sort((a,b)=>b.amount-a.amount);
  },[rows]);
  const reset=()=>{setFromDate(monthStart);setToDate(today);setBuyer("All");setFilters({fromDate:monthStart,toDate:today,buyer:"All"});};
  return <PageContainer><div className="flex min-w-0 flex-1 flex-col gap-3">
    <GlobalToolbar title="Daily Collection" description={`Buyer receipts from ${formatDate(filters.fromDate)} to ${formatDate(filters.toDate)}.`} actions={[{id:"print",label:"Print",icon:Printer,variant:"outline",disabled:loading||!rows.length,onClick:()=>window.print()}]} />
    <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
      <label className="space-y-2 text-sm"><span>From Date</span><Input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label>
      <label className="space-y-2 text-sm"><span>To Date</span><Input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
      <div className="space-y-2 text-sm"><span>Buyer</span><LinkField doctype="Party" filters={{ party_type: "Buyer" }} value={buyer === "All" ? "" : buyer} onChange={(value) => setBuyer(value || "All")} placeholder="All Buyers" clearable /></div>
      <div className="flex items-end gap-2"><Button disabled={invalid||loading} onClick={()=>setFilters({fromDate,toDate,buyer})}>Generate Report</Button><Button variant="outline" onClick={reset}><RotateCcw/> Reset</Button></div>
      {invalid&&<p className="text-sm text-destructive sm:col-span-2 xl:col-span-4">From Date cannot be greater than To Date.</p>}
    </section>
    {error&&<p className="text-sm text-destructive">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-3">{[{t:"Total Collected",v:formatCurrency(total)},{t:"Receipt Entries",v:String(rows.length)},{t:"Collection Days",v:String(daily.length)}].map(x=><div key={x.t} className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">{x.t}</p><p className="text-xl font-bold tabular-nums">{x.v}</p></div>)}</div>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Daily Summary</div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="px-4 py-3 text-left">Date</th><th className="px-4 py-3 text-right">Receipts</th><th className="px-4 py-3 text-right">Collected</th></tr></thead><tbody>{daily.map(r=><tr key={r.date} className="border-t"><td className="px-4 py-3">{formatDate(r.date)}</td><td className="px-4 py-3 text-right tabular-nums">{r.count}</td><td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(r.amount)}</td></tr>)}{!daily.length&&<tr><td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">{loading?"Loading...":"No receipts found."}</td></tr>}</tbody></table></div></section>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Buyer-wise Collections</div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="px-4 py-3 text-left">Buyer</th><th className="px-4 py-3 text-right">Receipts</th><th className="px-4 py-3 text-right">Collected</th></tr></thead><tbody>{buyers.map(r=><tr key={r.name} className="border-t"><td className="px-4 py-3">{r.name}</td><td className="px-4 py-3 text-right">{r.count}</td><td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(r.amount)}</td></tr>)}{!buyers.length&&<tr><td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">No collections.</td></tr>}</tbody></table></div></section>
    <section className="overflow-hidden rounded-lg border bg-card"><div className="border-b px-4 py-3 font-semibold">Receipt Details</div><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="bg-muted/50"><tr>{["Date","Receipt","Buyer","Description","Received By","Amount"].map(x=><th key={x} className={`px-3 py-3 ${x === "Amount" ? "text-right" : "text-left"}`}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.transaction} className="border-t"><td className="px-3 py-3">{formatDate(r.transaction_date)}</td><td className="px-3 py-3 font-medium">{r.reference_name||r.transaction}</td><td className="px-3 py-3">{r.buyer_title||r.buyer}</td><td className="px-3 py-3">{r.description||"—"}</td><td className="px-3 py-3">{r.received_by_name||"—"}</td><td className="px-3 py-3 text-right font-bold tabular-nums">{formatCurrency(Number(r.credit??0))}</td></tr>)}{!rows.length&&<tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">{loading?"Loading...":"No receipt entries."}</td></tr>}</tbody></table></div></section>
  </div></PageContainer>;
}
