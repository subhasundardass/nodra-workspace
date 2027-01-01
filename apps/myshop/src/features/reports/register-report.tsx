import { Fragment, useCallback, useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DateField from "@/components/doctype/fields/date-field";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { callMethod } from "@/lib/call-method";

type Child = {
  dispatch?: string; sale_book?: string; lot?: string; lot_no?: string;
  factory?: string; brand?: string; grade?: string; bags?: number;
  kgs?: number; rate?: number; amount?: number;
};
type RecordRow = {
  name: string; report_date?: string; status?: string; buyer_name?: string;
  broker_name?: string; total_bags?: number; total_kgs?: number;
  taxable_amount?: number; grand_total?: number; children?: Child[];
};
type Response = {
  documents: RecordRow[]; factories: string[]; is_factory_user: boolean;
  assigned_factory?: string | null; total_count: number;
};
type Props = { title: string; method: string; dateLabel: string; amountLabel: string };

function fmt(value: unknown, decimals = 2) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  });
}
function date(value?: string) {
  if (!value) return "—";
  const parts = value.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
}

export function RegisterReportPage({ title, method, dateLabel, amountLabel }: Props) {
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [factories, setFactories] = useState<string[]>([]);
  const [isFactoryUser, setIsFactoryUser] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [factory, setFactory] = useState("All");
  const [status, setStatus] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (filters: { from_date: string; to_date: string; factory: string; status: string }) => {
    setLoading(true); setError(null);
    try {
      const result = await callMethod<Response>(method, {
        from_date: filters.from_date,
        to_date: filters.to_date,
        factory: filters.factory,
        status: filters.status,
      });
      setRecords(result.documents ?? []);
      setFactories(result.factories ?? []);
      setIsFactoryUser(Boolean(result.is_factory_user));
      if (result.is_factory_user && result.assigned_factory) setFactory(result.assigned_factory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate report.");
      setRecords([]);
    } finally { setLoading(false); }
  }, [method]);

  useEffect(() => { void generate({ from_date: "", to_date: "", factory: "All", status: "All" }); }, [generate]);

  const actions: GlobalToolbarAction[] = [{
    id: "print", label: "Print", icon: Printer, variant: "outline",
    onClick: () => window.print(),
  }];
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);
  const getAmount = (row: RecordRow) => Number(row.grand_total ?? row.taxable_amount ?? (row.children ?? []).reduce((sum, item) => sum + Number(item.amount ?? (Number(item.kgs ?? 0) * Number(item.rate ?? 0))), 0));
  const amountTotal = records.reduce((sum, row) => sum + getAmount(row), 0);
  const bagTotal = records.reduce((sum, row) => sum + Number(row.total_bags ?? 0), 0);
  const kgTotal = records.reduce((sum, row) => sum + Number(row.total_kgs ?? 0), 0);

  return (
    <DocTypeListTemplate
      title={title} description={`${records.length} records`} records={records}
      columns={[]} showCreateButton={false} loading={loading} error={error}
      actions={actions} onRefresh={() => void generate({ from_date: fromDate, to_date: toDate, factory, status })}
      beforeTable={
        <div className="rounded-lg border bg-card p-4 print:hidden">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-40 flex-1 space-y-1.5">
              <label className="text-sm font-medium">From Date</label>
              <DateField value={fromDate} onChange={setFromDate} />
            </div>
            <div className="min-w-40 flex-1 space-y-1.5">
              <label className="text-sm font-medium">To Date</label>
              <DateField value={toDate} onChange={setToDate} />
            </div>
            {!isFactoryUser && <div className="min-w-44 flex-1 space-y-1.5">
              <label className="text-sm font-medium">Factory</label>
              <Select value={factory} onValueChange={setFactory}>
                <SelectTrigger className="w-full"><SelectValue placeholder="All Factories" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Factories</SelectItem>
                  {factories.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>}
            <div className="min-w-36 flex-1 space-y-1.5">
              <label className="text-sm font-medium">Status</label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button disabled={invalidRange || loading} onClick={() => void generate({ from_date: fromDate, to_date: toDate, factory, status })}>Generate</Button>
              <Button variant="outline" disabled={loading} onClick={() => {
                setFromDate(""); setToDate(""); setFactory(isFactoryUser ? factory : "All"); setStatus("All");
                void generate({ from_date: "", to_date: "", factory: isFactoryUser ? factory : "All", status: "All" });
              }}>Reset</Button>
            </div>
          </div>
          {invalidRange && <p className="mt-2 text-sm text-destructive">From Date cannot be greater than To Date.</p>}
        </div>
      }
    >
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[1050px] border-collapse text-sm">
          <thead className="bg-muted/70">
            <tr>
              {["Reference", dateLabel, "Buyer", "Broker", "Status", "Bags", "Kgs", amountLabel].map((label, index) =>
                <th key={label} className={`border px-3 py-2 font-semibold ${index >= 5 ? "text-right" : "text-left"}`}>{label}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {records.map((row) => (
              <Fragment key={row.name}>
                <tr className="bg-muted/20 font-semibold">
                  <td className="border px-3 py-2">{row.name}</td>
                  <td className="border px-3 py-2 tabular-nums">{date(row.report_date)}</td>
                  <td className="border px-3 py-2">{row.buyer_name || "—"}</td>
                  <td className="border px-3 py-2">{row.broker_name || "—"}</td>
                  <td className="border px-3 py-2">{row.status || "—"}</td>
                  <td className="border px-3 py-2 text-right tabular-nums">{fmt(row.total_bags, 0)}</td>
                  <td className="border px-3 py-2 text-right tabular-nums">{fmt(row.total_kgs, 3)}</td>
                  <td className="border px-3 py-2 text-right tabular-nums font-bold">{fmt(getAmount(row))}</td>
                </tr>
                {row.children && row.children.length > 0 && (
                  <tr>
                    <td colSpan={8} className="border bg-background p-2">
                      <div className="ml-4 overflow-x-auto rounded border">
                        <table className="w-full min-w-[900px] border-collapse text-xs">
                          <thead className="bg-muted/50">
                            <tr>
                              {["Dispatch", "Sale Book", "Lot No", "Factory", "Brand", "Grade", "Bags", "Kgs", "Rate", "Amount"].map((label, index) =>
                                <th key={label} className={`border px-2 py-1.5 font-semibold ${index >= 6 ? "text-right" : "text-left"}`}>{label}</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {row.children.map((child, index) => (
                              <tr key={`${row.name}-child-${index}`}>
                                <td className="border px-2 py-1.5">{child.dispatch || "—"}</td>
                                <td className="border px-2 py-1.5">{child.sale_book || "—"}</td>
                                <td className="border px-2 py-1.5">{child.lot_no || child.lot || "—"}</td>
                                <td className="border px-2 py-1.5">{child.factory || "—"}</td>
                                <td className="border px-2 py-1.5">{child.brand || "—"}</td>
                                <td className="border px-2 py-1.5">{child.grade || "—"}</td>
                                <td className="border px-2 py-1.5 text-right tabular-nums">{fmt(child.bags, 0)}</td>
                                <td className="border px-2 py-1.5 text-right tabular-nums">{fmt(child.kgs, 3)}</td>
                                <td className="border px-2 py-1.5 text-right tabular-nums">{fmt(child.rate)}</td>
                                <td className="border px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(child.amount ?? (Number(child.kgs ?? 0) * Number(child.rate ?? 0)))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
          <tfoot className="bg-muted/70 font-bold">
            <tr>
              <td colSpan={5} className="border px-3 py-2 text-right">Report Total</td>
              <td className="border px-3 py-2 text-right tabular-nums">{fmt(bagTotal, 0)}</td>
              <td className="border px-3 py-2 text-right tabular-nums">{fmt(kgTotal, 3)}</td>
              <td className="border px-3 py-2 text-right tabular-nums">{fmt(amountTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </DocTypeListTemplate>
  );
}
