import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { callMethod } from "@/lib/call-method";

type SalesReturnRow = {
  name: string; return_date: string; sales_invoice: string; buyer_title?: string; broker: string; broker_title?: string;
  total_bags: number; total_kgs: number; return_amount: number; workflow_state: string;
};
export const Route = createFileRoute("/dashboard/billing/sales-returns/" as any)({
  loader: async () => {
    const result = await callMethod<{ documents: SalesReturnRow[] }>("salesreturn.get_list", { limit: 1000, offset: 0 });
    return { records: result.documents ?? [] };
  },
  component: SalesReturnsPage,
});
function SalesReturnsPage() {
  const { records } = Route.useLoaderData();
  const router = useRouter();
  return <div className="space-y-3 p-3 md:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="text-lg font-semibold">Sales Returns</h1><p className="text-sm text-muted-foreground">Returns received against confirmed Sales Invoices.</p></div>
      <Link to={"/dashboard/billing/sales-returns/new" as any} className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">New Sales Return</Link>
    </div>
    <div className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="bg-muted/50 text-left"><tr>{["Return No.","Return Date","Sales Invoice","Buyer","Broker","Bags","Kgs","Amount","Status"].map(x=><th key={x} className="px-3 py-2 font-medium">{x}</th>)}</tr></thead>
        <tbody>{records.map(row=><tr key={row.name} className="border-t hover:bg-muted/30">
          <td className="px-3 py-2 font-medium"><Link className="text-primary hover:underline" to={"/dashboard/billing/sales-returns/$name" as any} params={{name:row.name}}>{row.name}</Link></td>
          <td className="px-3 py-2">{row.return_date || "—"}</td><td className="px-3 py-2">{row.sales_invoice}</td><td className="px-3 py-2">{row.buyer_title || "—"}</td><td className="px-3 py-2">{row.broker_title || row.broker || "—"}</td>
          <td className="px-3 py-2 text-right tabular-nums">{row.total_bags}</td><td className="px-3 py-2 text-right tabular-nums">{Number(row.total_kgs).toFixed(3)}</td>
          <td className="px-3 py-2 text-right tabular-nums">{Number(row.return_amount).toLocaleString("en-IN",{style:"currency",currency:"INR"})}</td><td className="px-3 py-2">{row.workflow_state}</td>
        </tr>)}</tbody>
      </table>
      {records.length===0 && <p className="p-6 text-center text-sm text-muted-foreground">No Sales Returns found.</p>}
    </div>
    <div className="flex justify-end"><button className="h-8 rounded-md border px-3 text-sm" onClick={()=>router.invalidate()}>Refresh</button></div>
  </div>;
}
