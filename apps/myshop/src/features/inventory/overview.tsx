import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Factory,
  Info,
  Leaf,
  MapPin,
  Package,
  RefreshCw,
  Truck,
  Warehouse,
  ArrowRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { callMethod } from "@/lib/call-method";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SummaryColor = "blue" | "green" | "orange" | "purple";
type ListResponse<T> = { documents?: T[]; total_count?: number };
type LocationBalanceResponse = {
  location: { location_type: "Factory" | "Warehouse"; factory?: string; warehouse?: string };
  closing_bags?: number;
  closing_quantity?: number;
};
type DispatchRow = {
  name: string;
  lot_no?: string;
  bags?: number;
  sold_bags?: number;
  total_kgs?: number;
  sold_quantity?: number;
};
type LocationMaster = { name: string; factory_name?: string; title?: string };
type LedgerRow = {
  name: string;
  posting_date?: string;
  lot?: string;
  "lot.lot_no"?: string;
  movement_type?: string;
  location_type?: "Factory" | "Warehouse";
  factory?: string;
  warehouse?: string;
  bags?: number;
  quantity?: number;
  voucher_type?: string;
  voucher_no?: string;
};
type DispatchedRow = { total_bags?: number; total_kgs?: number };
type LocationRow = {
  id: string;
  name: string;
  type: "factory" | "warehouse";
  bags: number;
  quantity: number;
};
type SummaryItem = {
  title: string;
  bags: number;
  quantity: number;
  description: string;
  icon: LucideIcon;
  color: SummaryColor;
};

const summaryStyles: Record<SummaryColor, { icon: string; iconBg: string }> = {
  blue: { icon: "text-blue-600", iconBg: "bg-blue-50 dark:bg-blue-950/40" },
  green: { icon: "text-emerald-600", iconBg: "bg-emerald-50 dark:bg-emerald-950/40" },
  orange: { icon: "text-orange-600", iconBg: "bg-orange-50 dark:bg-orange-950/40" },
  purple: { icon: "text-violet-600", iconBg: "bg-violet-50 dark:bg-violet-950/40" },
};

const movementStyles: Record<string, string> = {
  "Transfer In": "bg-blue-50 text-blue-700",
  "Transfer Out": "bg-blue-50 text-blue-700",
  Dispatch: "bg-orange-50 text-orange-700",
  "Lot Receipt": "bg-emerald-50 text-emerald-700",
  "Opening Stock": "bg-emerald-50 text-emerald-700",
  "Return In": "bg-violet-50 text-violet-700",
  "Return Out": "bg-violet-50 text-violet-700",
};

const formatNumber = (value: number, decimals = 0) =>
  Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

function SectionHeader({
  title,
  icon: Icon,
  action,
  to,
}: {
  title: string;
  icon: LucideIcon;
  action?: string;
  to?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-slate-500" />
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>
      {action && to && (
        <Link
          to={to}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {action}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function SummaryCard({ item, loading }: { item: SummaryItem; loading: boolean }) {
  const Icon = item.icon;
  const style = summaryStyles[item.color];
  return (
    <div className="min-w-0 rounded-lg border bg-white px-3 py-3 dark:bg-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`rounded-md p-2 ${style.iconBg}`}>
            <Icon className={`h-4 w-4 ${style.icon}`} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-md font-bold">{item.title}</p>
            <p className="mt-0 text-xs text-slate-400">{item.description}</p>
          </div>
        </div>
        <Info className="h-3.5 w-3.5 shrink-0 text-slate-300" />
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-foreground">
          {loading ? "…" : formatNumber(item.bags)}
        </span>
        <span className="text-sm text-slate-500">Bags</span>
        <span className="ml-auto text-sm font-medium text-slate-500">
          {loading ? "…" : `${formatNumber(item.quantity, 2)} kg`}
        </span>
      </div>
    </div>
  );
}

function LocationStock({ locations, loading }: { locations: LocationRow[]; loading: boolean }) {
  const totalBags = locations.reduce((sum, row) => sum + row.bags, 0);
  const totalQuantity = locations.reduce((sum, row) => sum + row.quantity, 0);
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 dark:bg-card">
      <SectionHeader title="Location-wise Stock" icon={MapPin} action="View All" to="/dashboard/inventory/stock-by-location" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-y border-slate-100 bg-slate-50 text-left text-slate-500 dark:bg-muted/50">
              <th className="px-3 py-2 font-medium">Location</th>
              <th className="px-3 py-2 text-right font-medium">Bags</th>
              <th className="px-3 py-2 text-right font-medium">Quantity (kg)</th>
              <th className="px-3 py-2 font-medium">Share</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-500">Loading stock balances…</td></tr>
            ) : locations.length === 0 ? (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-500">No stock at the selected locations.</td></tr>
            ) : locations.map((location) => {
              const Icon = location.type === "factory" ? Factory : Warehouse;
              const percentage = totalQuantity > 0 ? (location.quantity / totalQuantity) * 100 : 0;
              return (
                <tr key={`${location.type}:${location.name}`} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-2.5 font-medium text-slate-700 dark:text-foreground">
                    <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 text-slate-400" />{location.name}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{formatNumber(location.bags)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{formatNumber(location.quantity, 2)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2"><span className="w-9 text-slate-500">{percentage.toFixed(1)}%</span><div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${percentage}%` }} /></div></div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-semibold text-slate-800 dark:bg-muted/50 dark:text-foreground">
              <td className="px-3 py-2.5">Total</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{loading ? "…" : formatNumber(totalBags)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{loading ? "…" : formatNumber(totalQuantity, 2)}</td>
              <td className="px-3 py-2.5">{loading || totalQuantity === 0 ? "—" : "100%"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function StockDistribution({ locations, totalBags, loading }: { locations: LocationRow[]; totalBags: number; loading: boolean }) {
  const colors = ["#3b82f6", "#10b981", "#fb923c", "#8b5cf6", "#06b6d4", "#f43f5e"];
  const totalQuantity = locations.reduce((sum, row) => sum + row.quantity, 0);
  let stop = 0;
  const gradient = locations.map((location, index) => {
    const start = stop;
    stop += totalQuantity > 0 ? (location.quantity / totalQuantity) * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${stop}%`;
  }).join(", ");
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 dark:bg-card">
      <SectionHeader title="Stock Distribution" icon={Package} />
      {loading ? <p className="py-12 text-center text-sm text-slate-500">Loading stock distribution…</p> : locations.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">No stock to display.</p> : (
        <div className="flex flex-wrap items-center justify-center gap-5 py-2">
          <div className="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(${gradient})` }}>
            <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white dark:bg-card">
              <span className="text-xl font-semibold tabular-nums text-slate-900 dark:text-foreground">{formatNumber(totalBags)}</span>
              <span className="text-sm text-slate-500">Total bags</span>
            </div>
          </div>
          <div className="grid max-h-40 gap-2 overflow-y-auto">
            {locations.map((location, index) => {
              const percentage = totalQuantity > 0 ? (location.quantity / totalQuantity) * 100 : 0;
              return <div key={`${location.type}:${location.name}`} className="flex min-w-40 items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />{location.name}</span><span className="text-sm font-semibold tabular-nums text-slate-800">{percentage.toFixed(1)}%</span></div>;
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function RecentMovements({ movements, loading }: { movements: LedgerRow[]; loading: boolean }) {
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 dark:bg-card">
      <SectionHeader title="Recent Stock Movements" icon={Clock3} action="View All" to="/dashboard/inventory/stock-ledger" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="border-y border-slate-100 bg-slate-50 text-left text-slate-500 dark:bg-muted/50">
            <th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Lot No.</th><th className="px-3 py-2 font-medium">Movement</th><th className="px-3 py-2 font-medium">Location</th><th className="px-3 py-2 text-right font-medium">Bags</th><th className="px-3 py-2 text-right font-medium">Quantity (Kg)</th><th className="px-3 py-2 font-medium">Reference</th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">Loading recent movements…</td></tr> : movements.length === 0 ? <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No recent stock movements found.</td></tr> : movements.map((movement) => {
              const location = movement.location_type === "Factory" ? movement.factory : movement.warehouse;
              return <tr key={movement.name} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">{movement.posting_date ? new Intl.DateTimeFormat("en-IN").format(new Date(`${movement.posting_date.slice(0, 10)}T00:00:00`)) : "—"}</td>
                <td className="whitespace-nowrap px-3 py-2.5 font-medium text-primary">{movement["lot.lot_no"] || movement.lot || "—"}</td>
                <td className="px-3 py-2.5"><span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${movementStyles[movement.movement_type ?? ""] ?? "bg-slate-100 text-slate-600"}`}>{movement.movement_type || "—"}</span></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{location || "—"}</td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-800">{formatNumber(Math.abs(Number(movement.bags ?? 0)))}</td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-800">{formatNumber(Math.abs(Number(movement.quantity ?? 0)), 3)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">{[movement.voucher_type, movement.voucher_no].filter(Boolean).join(" · ") || "—"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function StockOverview() {
  const [factoryFilter, setFactoryFilter] = useState("All");
  const [warehouseFilter, setWarehouseFilter] = useState("All");
  const today = new Date().toLocaleDateString("en-CA");
  const { data: factoryResult } = useQuery({
    queryKey: ["stock", "overview", "factories"],
    queryFn: () => callMethod<ListResponse<LocationMaster>>("document.list", {
      doctype: "Factory", limit: 1000, offset: 0,
      fields: ["name", "factory_name"],
    }),
  });
  const { data: warehouseResult } = useQuery({
    queryKey: ["stock", "overview", "warehouses"],
    queryFn: () => callMethod<ListResponse<LocationMaster>>("document.list", {
      doctype: "Warehouse", limit: 1000, offset: 0,
      fields: ["name", "title"],
    }),
  });
  const { data: balanceResult = [], isPending: stockLoading, isError: stockError, refetch: refetchStock } = useQuery({
    queryKey: ["stock", "overview", "location-balance", today],
    queryFn: () => callMethod<LocationBalanceResponse[]>("stock.get_location_balance", {
      from_date: today,
      to_date: today,
    }),
  });
  const { data: dispatchResult, isPending: dispatchLoading, refetch: refetchDispatch } = useQuery({
    queryKey: ["stock", "overview", "pending-dispatch"],
    queryFn: () => callMethod<ListResponse<DispatchRow>>("dispatch.get_pending_list", { limit: 100, offset: 0 }),
  });
  const { data: movementResult, isPending: movementLoading, refetch: refetchMovements } = useQuery({
    queryKey: ["stock", "overview", "movements"],
    queryFn: () => callMethod<ListResponse<LedgerRow>>("document.list", {
      doctype: "StockLedger",
      fields: ["name", "posting_date", "lot", "lot.lot_no", "movement_type", "location_type", "factory", "warehouse", "bags", "quantity", "voucher_type", "voucher_no"],
      limit: 8,
      offset: 0,
      orderBy: "posting_date desc",
    }),
  });
  const { data: dispatchedResult, isPending: dispatchedLoading, refetch: refetchDispatched } = useQuery({
    queryKey: ["stock", "overview", "dispatched-summary"],
    queryFn: () => callMethod<ListResponse<DispatchedRow>>("document.list", {
      doctype: "Dispatch",
      fields: ["name", "total_bags", "total_kgs"],
      filters: { docstatus: 51 },
      limit: 10000,
      offset: 0,
    }),
  });

  const pendingDispatch = dispatchResult?.documents ?? [];
  const movements = movementResult?.documents ?? [];
  const factoryNames = new Map((factoryResult?.documents ?? []).map((row) => [row.name, row.factory_name || row.name]));
  const warehouseNames = new Map((warehouseResult?.documents ?? []).map((row) => [row.name, row.title || row.name]));
  const locations = balanceResult.map((balance) => ({
    id: balance.location.factory ?? balance.location.warehouse ?? "Unknown",
    name: balance.location.factory
      ? factoryNames.get(balance.location.factory) ?? balance.location.factory
      : balance.location.warehouse
        ? warehouseNames.get(balance.location.warehouse) ?? balance.location.warehouse
        : "Unknown",
    type: balance.location.location_type === "Factory" ? "factory" as const : "warehouse" as const,
    bags: Number(balance.closing_bags ?? 0),
    quantity: Number(balance.closing_quantity ?? 0),
  })).filter((location) => location.bags > 0 || location.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity);
  const filteredLocations = locations.filter((location) =>
    (factoryFilter === "All" || location.type !== "factory" || location.id === factoryFilter) &&
    (warehouseFilter === "All" || location.type !== "warehouse" || location.id === warehouseFilter),
  );

  const physicalBags = locations.reduce((sum, row) => sum + row.bags, 0);
  const physicalQuantity = locations.reduce((sum, row) => sum + row.quantity, 0);
  const pendingBags = pendingDispatch.reduce((sum, row) => sum + Number(row.sold_bags ?? row.bags ?? 0), 0);
  const pendingQuantity = pendingDispatch.reduce((sum, row) => sum + Number(row.sold_quantity ?? row.total_kgs ?? 0), 0);
  const dispatchedRows = dispatchedResult?.documents ?? [];
  const dispatchedBags = dispatchedRows.reduce((sum, row) => sum + Number(row.total_bags ?? 0), 0);
  const dispatchedQuantity = dispatchedRows.reduce((sum, row) => sum + Number(row.total_kgs ?? 0), 0);
  const availableBags = Math.max(0, physicalBags - pendingBags);
  const availableQuantity = Math.max(0, physicalQuantity - pendingQuantity);
  const summary: SummaryItem[] = [
    { title: "Physical Stock", bags: physicalBags, quantity: physicalQuantity, description: "Currently held across all locations", icon: Leaf, color: "blue" },
    { title: "Available for Sale", bags: availableBags, quantity: availableQuantity, description: "Physical stock less pending dispatch", icon: CheckCircle2, color: "green" },
    { title: "Pending Dispatch", bags: pendingBags, quantity: pendingQuantity, description: "Sold and awaiting dispatch", icon: Package, color: "orange" },
    { title: "Dispatched", bags: dispatchedBags, quantity: dispatchedQuantity, description: "Confirmed dispatch records", icon: Truck, color: "purple" },
  ];
  const factories = [...new Map(locations.filter((row) => row.type === "factory").map((row) => [row.id, row.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const warehouses = [...new Map(locations.filter((row) => row.type === "warehouse").map((row) => [row.id, row.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const refresh = () => { void Promise.all([refetchStock(), refetchDispatch(), refetchMovements(), refetchDispatched()]); };

  return (
    <div className="w-full min-w-0 space-y-3 p-3 md:p-4">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-foreground">Stock Overview</h1>
          <p className="text-sm text-muted-foreground">Current stock position across factories and warehouses. Location filters apply to the breakdown below.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-8 items-center gap-2 rounded-md border bg-background px-2.5 text-sm text-foreground">
            <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />As on: {new Intl.DateTimeFormat("en-IN").format(new Date(`${today}T00:00:00`))}
          </div>
          <Select value={factoryFilter} onValueChange={setFactoryFilter}>
            <SelectTrigger className="h-8 w-[170px]"><SelectValue placeholder="All Factories" /></SelectTrigger>
            <SelectContent><SelectItem value="All">All Factories</SelectItem>{factories.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
            <SelectTrigger className="h-8 w-[180px]"><SelectValue placeholder="All Warehouses" /></SelectTrigger>
            <SelectContent><SelectItem value="All">All Warehouses</SelectItem>{warehouses.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
          </Select>
          <button type="button" title="Refresh stock data" onClick={refresh} className="inline-flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted disabled:opacity-50" disabled={stockLoading || dispatchLoading || movementLoading || dispatchedLoading}>
            <RefreshCw className={`h-3.5 w-3.5 ${stockLoading || dispatchLoading || movementLoading || dispatchedLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {stockError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">Unable to load stock balances. Refresh to try again.</p>}

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((item) => <SummaryCard key={item.title} item={item} loading={stockLoading || (item.title === "Pending Dispatch" && dispatchLoading) || (item.title === "Available for Sale" && dispatchLoading) || (item.title === "Dispatched" && dispatchedLoading)} />)}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-[1.2fr_0.8fr]">
        <LocationStock locations={filteredLocations} loading={stockLoading} />
        <StockDistribution locations={filteredLocations} totalBags={filteredLocations.reduce((sum, row) => sum + row.bags, 0)} loading={stockLoading} />
      </div>

      <RecentMovements movements={movements} loading={movementLoading} />

      <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/30">
        <div className="flex min-w-0 items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <p className="text-sm leading-5 text-emerald-950 dark:text-emerald-100"><strong>Physical stock</strong> is tea currently held at the selected locations. <strong>Available for sale</strong> is physical stock minus sale quantities awaiting dispatch.</p>
        </div>
        <Link to="/dashboard/inventory/stock-ledger" search={{ page: 1, pageSize: 20 }} className="shrink-0 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300">Review stock ledger</Link>
      </div>
    </div>
  );
}
