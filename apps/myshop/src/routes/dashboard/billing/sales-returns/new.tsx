import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { callMethod } from "@/lib/call-method";
import { LinkField } from "@/components/doctype/fields/link-field";

type ReturnItem = { sales_invoice_item:string; lot:string; mark_brand:string; grade:string; available_bags:number; available_kgs:number; rate:number; return_bags:number; return_kgs:number; default_factory?:string; };
type InvoiceItems = { buyer:string; broker:string; items:ReturnItem[] };
export const Route = createFileRoute("/dashboard/billing/sales-returns/new" as any)({ component: NewSalesReturn });
function NewSalesReturn() {
  const navigate=useNavigate();
  const [invoice,setInvoice]=useState(""); const [loaded,setLoaded]=useState(false); const [loading,setLoading]=useState(false); const [saving,setSaving]=useState(false);
  const [buyer,setBuyer]=useState(""); const [broker,setBroker]=useState("");
  const [locationType,setLocationType]=useState("Factory"); const [factory,setFactory]=useState(""); const [warehouse,setWarehouse]=useState("");
  const [items,setItems]=useState<ReturnItem[]>([]); const [reason,setReason]=useState(""); const [remarks,setRemarks]=useState("");
  const [returnDate,setReturnDate]=useState(new Date().toLocaleDateString("en-CA"));
  async function loadInvoice(){
    if(!invoice.trim()) return toast.error("Enter a Sales Invoice number.");
    setLoading(true);
    try {
      const result=await callMethod<InvoiceItems>("salesreturn.get_invoice_items",{sales_invoice:invoice.trim()});
      setBuyer(result.buyer); setBroker(result.broker);
      setItems(result.items.map((item:any)=>({...item,return_bags:0,return_kgs:0})));
      const first=result.items[0]; if(first?.default_factory) {setLocationType("Factory");setFactory(first.default_factory);setWarehouse("");}
      setLoaded(true);
    } catch(e){toast.error(e instanceof Error?e.message:"Unable to load invoice.");}
    finally{setLoading(false);}
  }
  const totalBags=items.reduce((s,x)=>s+Number(x.return_bags||0),0);
  const totalKgs=items.reduce((s,x)=>s+Number(x.return_kgs||0),0);
  const totalAmount=items.reduce((s,x)=>s+Number(x.return_kgs||0)*Number(x.rate||0),0);
  async function save(){
    if(saving)return; setSaving(true);
    try {
      const result=await callMethod<{name:string}>("salesreturn.create",{data:{
        sales_invoice:invoice.trim(),return_date: returnDate,receiving_location_type:locationType,
        receiving_factory:locationType==="Factory"?factory:"",receiving_warehouse:locationType==="Warehouse"?warehouse:"",
        reason,remarks,items:items.filter(x=>Number(x.return_bags)>0||Number(x.return_kgs)>0).map(x=>({sales_invoice_item:x.sales_invoice_item,return_bags:Number(x.return_bags),return_kgs:Number(x.return_kgs)}))
      }});
      toast.success("Sales Return saved as Draft.");
      await navigate({to:"/dashboard/billing/sales-returns/$name" as any,params:{name:result.name}});
    } catch(e){toast.error(e instanceof Error?e.message:"Unable to save Sales Return.");}
    finally{setSaving(false);}
  }
  return <div className="mx-auto max-w-6xl space-y-3 p-3 md:p-4">
    <div><h1 className="text-lg font-semibold">New Sales Return</h1><p className="text-sm text-muted-foreground">Create a return against a confirmed Sales Invoice.</p></div>
    <section className="grid gap-3 rounded-md border bg-card p-3 md:grid-cols-3">
      <label className="space-y-1 text-sm">Sales Invoice<div className="flex gap-2"><LinkField doctype="SalesInvoice" value={invoice} onChange={value=>{setInvoice(value);setLoaded(false);setItems([])}} placeholder="Select Sales Invoice" className="min-w-0 flex-1"/><button type="button" onClick={loadInvoice} disabled={loading||!invoice} className="h-8 rounded-md border px-3">{loading?"Loading…":"Load"}</button></div></label>
      <label className="space-y-1 text-sm">Return Date<input type="date" className="h-8 w-full rounded-md border bg-background px-2" value={returnDate} onChange={e=>setReturnDate(e.target.value)}/></label>
      <label className="space-y-1 text-sm">Buyer<input readOnly className="h-8 w-full rounded-md border bg-muted px-2" value={buyer}/></label>
      <label className="space-y-1 text-sm">Broker<input readOnly className="h-8 w-full rounded-md border bg-muted px-2" value={broker}/></label>
      <label className="space-y-1 text-sm">Receiving Location Type<select className="h-8 w-full rounded-md border bg-background px-2" value={locationType} onChange={e=>setLocationType(e.target.value)}><option>Factory</option><option>Warehouse</option></select></label>
      {locationType==="Factory"?<label className="space-y-1 text-sm">Receiving Factory<LinkField doctype="Factory" value={factory} onChange={setFactory} placeholder="Select Factory" className="w-full"/></label>:<label className="space-y-1 text-sm">Receiving Warehouse<LinkField doctype="Warehouse" value={warehouse} onChange={setWarehouse} placeholder="Select Warehouse" className="w-full"/></label>}
    </section>
    {loaded&&<><section className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full min-w-[900px] text-sm"><thead className="bg-muted/50"><tr>{["Lot","Brand","Grade","Available Bags","Available Kgs","Return Bags","Return Kgs","Rate","Amount"].map(x=><th key={x} className="px-2 py-2 text-left font-medium">{x}</th>)}</tr></thead>
      <tbody>{items.map((item,i)=><tr key={item.sales_invoice_item} className="border-t"><td className="px-2 py-2">{item.lot}</td><td className="px-2 py-2">{item.mark_brand}</td><td className="px-2 py-2">{item.grade}</td><td className="px-2 py-2 text-right">{item.available_bags}</td><td className="px-2 py-2 text-right">{item.available_kgs.toFixed(3)}</td>
        <td className="px-2 py-2"><input type="number" min="0" max={item.available_bags} step="1" className="h-8 w-24 rounded-md border bg-background px-2 text-right" value={item.return_bags} onChange={e=>setItems(old=>old.map((x,j)=>i===j?{...x,return_bags:Number(e.target.value)}:x))}/></td>
        <td className="px-2 py-2"><input type="number" min="0" max={item.available_kgs} step="0.001" className="h-8 w-28 rounded-md border bg-background px-2 text-right" value={item.return_kgs} onChange={e=>setItems(old=>old.map((x,j)=>i===j?{...x,return_kgs:Number(e.target.value)}:x))}/></td><td className="px-2 py-2 text-right">{item.rate.toFixed(2)}</td><td className="px-2 py-2 text-right">{(item.return_kgs*item.rate).toFixed(2)}</td></tr>)}</tbody></table>
    </section>
    <section className="grid gap-3 rounded-md border bg-card p-3 md:grid-cols-2">
      <label className="space-y-1 text-sm">Reason<input className="h-8 w-full rounded-md border bg-background px-2" value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <label className="space-y-1 text-sm">Remarks<textarea rows={2} className="w-full rounded-md border bg-background px-2 py-1" value={remarks} onChange={e=>setRemarks(e.target.value)}/></label>
      <div className="flex flex-wrap gap-5 text-sm font-medium md:col-span-2"><span>Bags: {totalBags}</span><span>Kgs: {totalKgs.toFixed(3)}</span><span>Return Amount: ₹{totalAmount.toFixed(2)}</span></div>
    </section></>}
    <div className="flex justify-end gap-2"><button className="h-8 rounded-md border px-3 text-sm" onClick={()=>navigate({to:"/dashboard/billing/sales-returns" as any})}>Cancel</button><button disabled={!loaded||saving} onClick={save} className="h-8 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving?"Saving…":"Save Draft"}</button></div>
  </div>;
}
