import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { DailyLiquorReportFilter } from "@/features/reports/daily-liquor/daily-liquor-report-filter";
import { generateDailyLiquorReportPdf, type DailyLiquorReportRow } from "@/features/reports/daily-liquor/daily-liquor-report-pdf";

type FactoryOption = { name: string; title: string };
type Response = { documents: DailyLiquorReportRow[]; total_count: number; factories: FactoryOption[]; selected_factory?: string };
export const Route = createFileRoute("/dashboard/reports/daily-liquor")({
  pendingMs: 0, pendingMinMs: 300, pendingComponent: DocTypeListPending, component: RouteComponent,
});
function RouteComponent() {
  const today = new Date().toLocaleDateString("en-CA");
  const [date, setDate] = useState(today);
  const [factory, setFactory] = useState("All");
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [factories, setFactories] = useState<FactoryOption[]>([]);
  const [records, setRecords] = useState<DailyLiquorReportRow[]>([]);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const columns = useMemo(() => [
    // Hidden from the report layout, but included in global search.
    { accessorKey:"factory",header:"Factory", enableHiding:true },
    { accessorKey:"invoice",header:"Lot No (Invoice)" },{ accessorKey:"mark",header:"Mark" },{ accessorKey:"grade",header:"Grade" },
    { accessorKey:"bags",header:"Bags" },{ accessorKey:"kgs",header:"Kgs" },{ accessorKey:"arrival_date",header:"Arrival Date" },
    { accessorKey:"app_inf_liq",header:"APP/INF/LIQ" },
    { accessorKey:"tf",header:"T/F" },{ accessorKey:"remarks",header:"Remarks" },{ accessorKey:"manager_liquor_report",header:"Manager's Liquor Report" },
  ], []);
  const { table } = useDataTable({ data:records, columns, pageCount:Math.max(1,Math.ceil(records.length/20)), initialState:{pagination:{pageIndex:0,pageSize:20},columnVisibility:{factory:false}} });
  const generate = async () => {
    if (!date) return;
    setLoading(true); setError(null);
    try {
      const result = await callMethod<Response>("tea-testing.daily-liquor-report",{date,factory,show_all_brands:showAllBrands});
      setRecords(result.documents ?? []); setFactories(result.factories ?? []); if (result.selected_factory) setFactory(result.selected_factory); setHasGenerated(true); table.setPageIndex(0);
    } catch (cause) {
      setRecords([]); setHasGenerated(false); setError(cause instanceof Error ? cause.message : "Unable to generate Daily Liquor Report.");
    } finally { setLoading(false); }
  };
  const actions: GlobalToolbarAction[] = [{ id:"export-pdf",label:"Export PDF",icon:Printer,variant:"outline",disabled:!hasGenerated||loading||records.length===0,onClick:()=>generateDailyLiquorReportPdf({rows:records,date,factory}) }];
  return <DocTypeListTemplate title="Daily Liquor Report" description={hasGenerated ? `${records.length} report rows` : "Select report filters and generate"} records={records} table={table} totalCount={records.length} loading={loading} error={error} showCreateButton={false} actions={actions} onRefresh={()=>{if(hasGenerated) void generate();}} pageSize={20}
    beforeTable={<DailyLiquorReportFilter date={date} factory={factory} factories={factories} showAllBrands={showAllBrands} onDateChange={setDate} onFactoryChange={setFactory} onShowAllBrandsChange={setShowAllBrands} onGenerate={()=>{void generate();}} />} />;
}
