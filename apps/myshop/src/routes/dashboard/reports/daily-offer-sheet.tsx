import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import DateField from "@/components/doctype/fields/date-field";
import { callMethod } from "@/lib/call-method";
import { formatDate } from "@/lib/format";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { generateDailyOfferSheetPdf, type DailyOfferSheetRow } from "@/features/reports/daily-offer-sheet/daily-offer-sheet-pdf";

type Response = { documents: DailyOfferSheetRow[]; total_count: number };
export const Route = createFileRoute("/dashboard/reports/daily-offer-sheet")({
  pendingMs: 0, pendingMinMs: 300, pendingComponent: DocTypeListPending, component: RouteComponent,
});
function RouteComponent() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = useState(today);
  const [records, setRecords] = useState<DailyOfferSheetRow[]>([]);
  const [hasShown, setHasShown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const columns = useMemo(() => [
    {accessorKey:"lot_no",header:"Lot No"},{accessorKey:"mark",header:"Mark"},{accessorKey:"grade",header:"Grade"},
    {accessorKey:"bags",header:"Bags"},{accessorKey:"kgs",header:"Kgs"},{accessorKey:"total_kgs",header:"Total Kgs"},
    {accessorKey:"arrival_date",header:"Arrival Date",cell:({getValue})=>{const value=getValue<string>();const dateOnly=value?.match(/^\\d{4}-\\d{2}-\\d{2}/)?.[0]??value;return formatDate(dateOnly)||"-";}},{accessorKey:"app_inf_liq",header:"APP / INF / LIQ"},
    {accessorKey:"tf",header:"T/F"},{accessorKey:"tata_rate",header:"TATA"},{accessorKey:"hul_rate",header:"HUL"},
    {accessorKey:"asking_rate",header:"Ask Rate"},{accessorKey:"bins_rate",header:"Bins Rate"},
    {accessorKey:"bid",header:"Bid"},{accessorKey:"broker",header:"Broker"},
    {accessorKey:"last_update",header:"Last Update"},{accessorKey:"remarks",header:"Remarks"},
  ], []);
  const { table } = useDataTable({ data:records, columns, pageCount:Math.max(1,Math.ceil(records.length/20)), initialState:{pagination:{pageIndex:0,pageSize:20}} });
  const show = async () => {
    if (!date) return;
    setLoading(true); setError(null);
    try {
      const result = await callMethod<Response>("offers.daily_sheet",{date});
      setRecords(result.documents ?? []); setHasShown(true); table.setPageIndex(0);
    } catch (cause) {
      setRecords([]); setHasShown(false);
      setError(cause instanceof Error ? cause.message : "Unable to load Daily Offer Sheet.");
    } finally { setLoading(false); }
  };
  const actions: GlobalToolbarAction[] = [{
    id:"generate-pdf",label:"Generate PDF",icon:Printer,variant:"outline",
    disabled:!hasShown||loading||records.length===0,
    onClick:()=>generateDailyOfferSheetPdf(records,date),
  }];
  return <DocTypeListTemplate title="Daily Offer Sheet" description={hasShown ? `${records.length} offer lots for ${formatDate(date)}` : "Select a date and show the offer sheet"}
    records={records} table={table} totalCount={records.length} loading={loading} error={error}
    showCreateButton={false} actions={actions} onRefresh={()=>{if(hasShown) void show();}} pageSize={20}
    beforeTable={<div className="rounded-lg border bg-card p-4 print:hidden"><div className="flex flex-wrap items-end gap-3">
      <div className="w-full max-w-xs space-y-2"><label className="text-sm font-medium">Offer Date</label><DateField value={date} onChange={setDate}/></div>
      <Button type="button" onClick={()=>void show()} disabled={!date||loading}>{loading ? "Loading..." : "Show"}</Button>
    </div></div>}
  />;
}
