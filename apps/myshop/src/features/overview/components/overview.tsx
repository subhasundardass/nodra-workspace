import {
  Boxes,
  CircleAlert,
  CheckCircle2,
  ChevronRight,
  FileText,
  FlaskConical,
  HandCoins,
  Package,
  Receipt,
  Truck,
} from "lucide-react";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { callMethod } from "@/lib/call-method";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const metricDefinitions = [
  {
    title: "Total Lots",
    value: "0",
    description: "Registered lots",
    icon: Package,
    color: "text-blue-600",
    bg: "bg-blue-50 dark:bg-blue-950/40",
  },
  {
    title: "Available Stock",
    value: "0 kg",
    description: "Total available Kgs",
    icon: Boxes,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/40",
  },
  {
    title: "Pending Dispatch",
    value: "0",
    description: "Lots awaiting dispatch",
    icon: Truck,
    color: "text-rose-600",
    bg: "bg-rose-50 dark:bg-rose-950/40",
  },
  {
    title: "Total Sales Value",
    value: "₹0",
    description: "Completed sales",
    icon: Receipt,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
  },
  {
    title: "Outstanding",
    value: "₹0",
    description: "Buyer balance due",
    icon: HandCoins,
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-950/40",
  },
];

const operationDefinitions = [
  {
    label: "Pending Testing",
    description: "Lots awaiting testing",
    count: "0",
    icon: FlaskConical,
    color: "text-violet-600",
    bg: "bg-violet-50 dark:bg-violet-950/40",
  },
  {
    label: "Pending Offers",
    description: "Lots awaiting offers",
    count: "0",
    icon: FileText,
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-950/40",
  },
  {
    label: "Pending Dispatch",
    description: "Lots awaiting dispatch",
    count: "0",
    icon: Truck,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/40",
  },
  {
    label: "Dispatched Today",
    description: "Today's completed dispatches",
    count: "0",
    icon: CheckCircle2,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
  },
];

type DashboardLot = {
  name: string;
  lot_no?: string;
  entry_date?: string;
  arrival_date?: string;
  bags?: number;
  net_kg_per_bag?: number;
};
type DashboardSale = {
  name: string;
  sale_book_name?: string;
  lot_no?: string;
  party_name?: string;
  broker_name?: string;
  sold_quantity?: number;
  rate?: number;
  total_amount?: number;
  sale_date?: string;
};
type DashboardStock = {
  name: string;
  factory?: string;
  warehouse?: string;
  factory_quantity?: number;
  warehouse_quantity?: number;
  total_kgs?: number;
};
type DashboardDispatch = { documents?: unknown[]; total_count?: number };
type DashboardDispatchRow = { dispatch_date?: string; sale_date?: string };
type DashboardList<T> = { documents?: T[]; total_count?: number };
type BuyerOutstandingResponse = {
  partyBalances?: { balance: number }[];
};

function getPeriodRange(
  period: "this_week" | "this_month" | "last_3_months" | "this_year",
) {
  const now = new Date();
  const start = new Date(now);
  if (period === "this_week") start.setDate(now.getDate() - now.getDay());
  if (period === "this_month") start.setDate(1);
  if (period === "last_3_months") start.setMonth(now.getMonth() - 2, 1);
  if (period === "this_year") start.setMonth(0, 1);
  const date = (value: Date) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  return { from: date(start), to: date(now) };
}

function getPreviousPeriodRange(range: { from: string; to: string }) {
  const start = new Date(`${range.from}T12:00:00`);
  const end = new Date(`${range.to}T12:00:00`);
  const days = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1,
  );
  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - days + 1);
  const format = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { from: format(previousStart), to: format(previousEnd) };
}

const money = (value: number) =>
  `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-1">
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

function MetricCard({
  metric,
}: {
  metric: (typeof metricDefinitions)[number];
}) {
  const Icon = metric.icon;

  return (
    <Card className="gap-2 rounded-md py-3 shadow-none transition-colors hover:border-primary/30">
      <CardContent className="flex items-center gap-3 px-3">
        <div className={`rounded-md p-2 ${metric.bg}`}>
          <Icon className={`size-5 ${metric.color}`} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">
            {metric.title}
          </p>
          <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
            {metric.value}
          </p>
        </div>

        <p className="max-w-24 text-right text-xs text-muted-foreground">
          {metric.description}
        </p>
      </CardContent>
    </Card>
  );
}

function EmptyTableRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="h-28 text-center text-sm text-muted-foreground"
      >
        No records to display
      </td>
    </tr>
  );
}

export default function TeaDashboard() {
  type DashboardPeriod =
    "this_week" | "this_month" | "last_3_months" | "this_year";

  const [period, setPeriod] = useState<DashboardPeriod>("this_month");
  const range = getPeriodRange(period);
  const previousRange = getPreviousPeriodRange(range);
  const { data: lotsResult, isPending: lotsLoading } = useQuery({
    queryKey: ["dashboard", "lots"],
    queryFn: () =>
      callMethod<DashboardList<DashboardLot>>("document.list", {
        doctype: "Lots",
        limit: 1000,
        offset: 0,
        fields: [
          "name",
          "lot_no",
          "entry_date",
          "arrival_date",
          "bags",
          "net_kg_per_bag",
        ],
      }),
  });
  const { data: salesResult, isPending: salesLoading } = useQuery({
    queryKey: ["dashboard", "sales"],
    queryFn: () =>
      callMethod<DashboardList<DashboardSale>>("salebook.get_list", {
        limit: 100,
        offset: 0,
        sort_order: "desc",
      }),
  });
  const { data: salesReportResult, isPending: salesReportLoading } = useQuery({
    queryKey: ["dashboard", "sales-period-report"],
    queryFn: () =>
      callMethod<DashboardList<DashboardSale>>("sale.report.index", {
        limit: 1000,
        offset: 0,
        sort_order: "desc",
      }),
  });
  const { data: stockResult, isPending: stockLoading } = useQuery({
    queryKey: ["dashboard", "stock"],
    queryFn: () =>
      callMethod<DashboardList<DashboardStock>>("stock.report.index", {
        limit: 10000,
        offset: 0,
      }),
  });
  const { data: dispatchResult, isPending: dispatchLoading } = useQuery({
    queryKey: ["dashboard", "pending-dispatch"],
    queryFn: () =>
      callMethod<DashboardDispatch>("dispatch.get_pending_list", {
        limit: 1,
        offset: 0,
      }),
  });
  const { data: completedDispatchResult } = useQuery({
    queryKey: ["dashboard", "completed-dispatches"],
    queryFn: () =>
      callMethod<DashboardList<DashboardDispatchRow>>("document.list", {
        doctype: "Dispatch",
        limit: 1000,
        offset: 0,
        filters: { docstatus: 51 },
        fields: ["name", "dispatch_date", "sale_date"],
      }),
  });
  const { data: testingResult, isPending: testingLoading } = useQuery({
    queryKey: ["dashboard", "pending-testing"],
    queryFn: () =>
      callMethod<DashboardList<Record<string, unknown>>>("document.list", {
        doctype: "TeaTesting",
        limit: 1000,
        offset: 0,
        filters: { docstatus: 0 },
      }),
  });
  const { data: offersResult, isPending: offersLoading } = useQuery({
    queryKey: ["dashboard", "pending-offers"],
    queryFn: () =>
      callMethod<DashboardList<Record<string, unknown>>>("document.list", {
        doctype: "OfferSheet",
        limit: 1000,
        offset: 0,
        filters: { docstatus: 0 },
      }),
  });
  const { data: outstandingResult, isPending: outstandingLoading } = useQuery({
    queryKey: ["dashboard", "buyer-outstanding", range.to],
    queryFn: () =>
      callMethod<BuyerOutstandingResponse>(
        "accounting.get_buyer_outstanding_report",
        { as_of_date: range.to, buyer: "All", broker: "All" },
      ),
  });

  const lots = lotsResult?.documents ?? [];
  const sales = salesResult?.documents ?? [];
  const salesHistory = salesReportResult?.documents ?? [];
  const stock = stockResult?.documents ?? [];
  const inPeriod = (value?: string) =>
    Boolean(value && value >= range.from && value <= range.to);
  const salesInPeriod = salesHistory.filter((sale) => inPeriod(sale.sale_date));
  const salesValue = salesInPeriod.reduce(
    (sum, sale) =>
      sum +
      Number(
        sale.total_amount ??
          Number(sale.sold_quantity ?? 0) * Number(sale.rate ?? 0),
      ),
    0,
  );
  const previousSales = salesHistory.filter((sale) =>
    Boolean(
      sale.sale_date &&
      sale.sale_date >= previousRange.from &&
      sale.sale_date <= previousRange.to,
    ),
  );
  const previousSalesValue = previousSales.reduce(
    (sum, sale) =>
      sum +
      Number(
        sale.total_amount ??
          Number(sale.sold_quantity ?? 0) * Number(sale.rate ?? 0),
      ),
    0,
  );
  const lotsInPeriod = lots.filter((lot) =>
    inPeriod(lot.entry_date ?? lot.arrival_date),
  ).length;
  const lotsInPreviousPeriod = lots.filter((lot) => {
    const entryDate = lot.entry_date ?? lot.arrival_date;
    return Boolean(
      entryDate &&
      entryDate >= previousRange.from &&
      entryDate <= previousRange.to,
    );
  }).length;
  const salesChange =
    previousSalesValue > 0
      ? ((salesValue - previousSalesValue) / previousSalesValue) * 100
      : null;
  const lotsChange =
    lotsInPreviousPeriod > 0
      ? ((lotsInPeriod - lotsInPreviousPeriod) / lotsInPreviousPeriod) * 100
      : null;
  const outstandingValue = (outstandingResult?.partyBalances ?? []).reduce(
    (sum, party) => sum + Number(party.balance ?? 0),
    0,
  );
  const stockKgs = stock.reduce(
    (sum, row) => sum + Number(row.total_kgs ?? 0),
    0,
  );
  const completedDispatches = completedDispatchResult?.documents ?? [];
  const todayString = new Date().toLocaleDateString("en-CA");
  const dispatchedToday = completedDispatches.filter(
    (row) => row.dispatch_date === todayString,
  ).length;
  const metrics = metricDefinitions.map((metric) => ({
    ...metric,
    value:
      metric.title === "Total Lots"
        ? lotsLoading
          ? "…"
          : (lotsResult?.total_count ?? lots.length).toLocaleString("en-IN")
        : metric.title === "Available Stock"
          ? stockLoading
            ? "…"
            : `${stockKgs.toLocaleString("en-IN", { maximumFractionDigits: 0 })} kg`
          : metric.title === "Pending Dispatch"
            ? dispatchLoading
              ? "…"
              : (dispatchResult?.total_count ?? 0).toLocaleString("en-IN")
            : metric.title === "Outstanding"
              ? outstandingLoading
                ? "…"
                : money(outstandingValue)
              : salesLoading
                ? "…"
                : money(salesValue),
  }));
  const operations = operationDefinitions.map((item) => ({
    ...item,
    count:
      item.label === "Pending Testing"
        ? String(
            testingResult?.total_count ?? testingResult?.documents?.length ?? 0,
          )
        : item.label === "Pending Offers"
          ? String(
              offersResult?.total_count ?? offersResult?.documents?.length ?? 0,
            )
          : item.label === "Pending Dispatch"
            ? String(dispatchResult?.total_count ?? 0)
            : String(dispatchedToday),
  }));
  const performanceData = Array.from({ length: 12 }, (_, index) => {
    const month = (3 + index) % 12;
    const year =
      new Date().getFullYear() -
      (new Date().getMonth() < 3 ? 1 : 0) +
      (month < 3 ? 1 : 0);
    const monthStart = `${year}-${String(month + 1).padStart(2, "0")}`;
    const monthLots = lots.filter(
      (lot) =>
        (lot.entry_date ?? lot.arrival_date ?? "").slice(0, 7) === monthStart,
    ).length;
    const monthSales = salesHistory.filter(
      (sale) => sale.sale_date?.slice(0, 7) === monthStart,
    );
    return {
      month: new Intl.DateTimeFormat("en", { month: "short" }).format(
        new Date(year, month, 1),
      ),
      lots: monthLots,
      dispatched: completedDispatches.filter(
        (row) => row.dispatch_date?.slice(0, 7) === monthStart,
      ).length,
      sales: monthSales.reduce(
        (sum, sale) =>
          sum + Number(sale.sold_quantity ?? 0) * Number(sale.rate ?? 0),
        0,
      ),
    };
  });
  const recentSales = [...sales]
    .sort((a, b) => (b.sale_date ?? "").localeCompare(a.sale_date ?? ""))
    .slice(0, 5);
  const stockByLocation = new Map<
    string,
    { kind: string; location: string; lots: number; kgs: number }
  >();
  for (const row of stock) {
    const balances = [
      {
        kind: "Factory",
        location: row.factory?.trim(),
        kgs: Number(row.factory_quantity ?? 0),
      },
      {
        kind: "Warehouse",
        location: row.warehouse?.trim(),
        kgs: Number(row.warehouse_quantity ?? 0),
      },
    ];
    for (const balance of balances) {
      if (!balance.location || balance.kgs <= 0) continue;
      const key = `${balance.kind}:${balance.location}`;
      const current = stockByLocation.get(key) ?? {
        kind: balance.kind,
        location: balance.location,
        lots: 0,
        kgs: 0,
      };
      current.lots += 1;
      current.kgs += balance.kgs;
      stockByLocation.set(key, current);
    }
  }
  const stockRows = [...stockByLocation.values()]
    .sort((a, b) => b.kgs - a.kgs)
    .slice(0, 8);
  const comparisonLoading = lotsLoading || salesReportLoading;
  const exceptionsLoading =
    testingLoading || offersLoading || dispatchLoading || outstandingLoading;
  const salesChangeLabel =
    salesChange === null
      ? "No prior sales"
      : `${salesChange >= 0 ? "+" : ""}${salesChange.toFixed(1)}%`;
  const lotsChangeLabel =
    lotsChange === null
      ? "No prior lots"
      : `${lotsChange >= 0 ? "+" : ""}${lotsChange.toFixed(1)}%`;
  const pendingTestingCount =
    testingResult?.total_count ?? testingResult?.documents?.length ?? 0;
  const pendingOffersCount =
    offersResult?.total_count ?? offersResult?.documents?.length ?? 0;
  const pendingDispatchCount = dispatchResult?.total_count ?? 0;
  const buyersWithBalance = (outstandingResult?.partyBalances ?? []).filter(
    (party) => Number(party.balance ?? 0) > 0,
  ).length;
  const actionItems = [
    {
      label: "Testing records to complete",
      count: pendingTestingCount,
      to: "/dashboard/tea-testing/",
    },
    {
      label: "Offers awaiting confirmation",
      count: pendingOffersCount,
      to: "/dashboard/offers/",
    },
    {
      label: "Sales awaiting dispatch",
      count: pendingDispatchCount,
      to: "/dashboard/dispatch/pending-dispatch",
    },
    {
      label: "Buyers with outstanding balances",
      count: buyersWithBalance,
      to: "/dashboard/accounting/buyer-outstanding/",
    },
  ].filter((item) => item.count > 0);

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            MJB Group – Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">Operations Overview</p>
        </div>

        <Select
          value={period}
          onValueChange={(value) => setPeriod(value as DashboardPeriod)}
        >
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Select period" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="this_week">This Week</SelectItem>
            <SelectItem value="this_month">This Month</SelectItem>
            <SelectItem value="last_3_months">Last 3 Months</SelectItem>
            <SelectItem value="this_year">This Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Business Metrics */}
      <section>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map((metric) => (
            <MetricCard key={metric.title} metric={metric} />
          ))}
        </div>
      </section>

      {/* Operations and Performance */}
      <section className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-5">
        {/* Operations Overview */}
        <div className="flex min-w-0 flex-col xl:col-span-2">
          <div className="mb-3">
            <SectionHeading
              title="Operations Overview"
              description="Current tea workflow status"
            />
          </div>

          <Card className="flex-1 rounded-md py-0 shadow-none">
            <div className="divide-y">
              {operations.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 px-3 py-3.5"
                  >
                    <div
                      className={`flex size-8 shrink-0 items-center justify-center rounded-md ${item.bg}`}
                    >
                      <Icon className={`size-4 ${item.color}`} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {item.label}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    </div>

                    <span className="text-lg font-semibold tabular-nums">
                      {item.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Business Performance */}
        <div className="flex min-w-0 flex-col xl:col-span-3">
          <Card className="flex-1 gap-3 rounded-md py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Business Performance</CardTitle>
              <CardDescription>
                {range.from} to {range.to} · Based on recorded activity
              </CardDescription>
            </CardHeader>

            <CardContent className="min-w-0 px-2 sm:px-4">
              <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 px-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-blue-600" />
                  Lots Registered
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-emerald-600" />
                  Dispatched
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-orange-500" />
                  Sales Value
                </div>
              </div>

              <div className="h-[260px] w-full min-w-0">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  minHeight={0}
                >
                  <LineChart
                    data={performanceData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      className="stroke-border"
                    />

                    <XAxis
                      dataKey="month"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11 }}
                      tickMargin={10}
                    />

                    <YAxis
                      yAxisId="count"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10 }}
                      width={38}
                    />

                    <YAxis
                      yAxisId="sales"
                      orientation="right"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10 }}
                      width={48}
                      tickFormatter={(value) =>
                        value >= 100000
                          ? `₹${(value / 100000).toFixed(0)}L`
                          : `₹${(value / 1000).toFixed(0)}k`
                      }
                    />

                    <Tooltip
                      contentStyle={{
                        borderRadius: "6px",
                        border: "1px solid var(--border)",
                        fontSize: "12px",
                      }}
                      formatter={(value, name) => {
                        const labels: Record<string, string> = {
                          lots: "Lots Registered",
                          dispatched: "Dispatched",
                          sales: "Sales Value",
                        };

                        const formatted =
                          name === "sales"
                            ? `₹${Number(value).toLocaleString("en-IN")}`
                            : Number(value).toLocaleString("en-IN");

                        return [
                          formatted,
                          labels[String(name)] ?? String(name),
                        ];
                      }}
                    />

                    <Line
                      yAxisId="count"
                      type="monotone"
                      dataKey="lots"
                      name="lots"
                      stroke="#2563eb"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />

                    <Line
                      yAxisId="count"
                      type="monotone"
                      dataKey="dispatched"
                      name="dispatched"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />

                    <Line
                      yAxisId="sales"
                      type="monotone"
                      dataKey="sales"
                      name="sales"
                      stroke="#f97316"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="gap-3 rounded-md py-4 shadow-none">
          <CardHeader className="px-4">
            <CardTitle className="text-base">Period Comparison</CardTitle>
            <CardDescription>
              {range.from} – {range.to} compared with {previousRange.from} –{" "}
              {previousRange.to}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 px-4 sm:grid-cols-2">
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Sales value</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {comparisonLoading ? "…" : money(salesValue)}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                <span
                  className={
                    salesChange !== null && salesChange >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }
                >
                  {comparisonLoading ? "Loading comparison" : salesChangeLabel}
                </span>
                <span className="text-muted-foreground">
                  Previous {comparisonLoading ? "…" : money(previousSalesValue)}
                </span>
              </div>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Lots registered</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {comparisonLoading ? "…" : lotsInPeriod.toLocaleString("en-IN")}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                <span
                  className={
                    lotsChange !== null && lotsChange >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }
                >
                  {comparisonLoading ? "Loading comparison" : lotsChangeLabel}
                </span>
                <span className="text-muted-foreground">
                  Previous{" "}
                  {comparisonLoading
                    ? "…"
                    : lotsInPreviousPeriod.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 rounded-md py-4 shadow-none">
          <CardHeader className="px-4">
            <div className="flex items-center gap-2">
              <CircleAlert className="size-4 text-amber-600" />
              <CardTitle className="text-base">
                Exceptions Needing Action
              </CardTitle>
            </div>
            <CardDescription>
              Open work queues and buyer balances that may need follow-up.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {exceptionsLoading ? (
              <p className="py-3 text-sm text-muted-foreground">
                Checking open queues…
              </p>
            ) : actionItems.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                No open items need attention.
              </p>
            ) : (
              <div className="divide-y">
                {actionItems.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="flex items-center gap-3 py-3 text-sm hover:text-primary"
                  >
                    <span className="min-w-0 flex-1">{item.label}</span>
                    <span className="font-semibold tabular-nums">
                      {item.count.toLocaleString("en-IN")}
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Recent Sales and Stock Levels */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Recent Sales */}
        <Card className="gap-3 rounded-md py-4 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between px-4">
            <div className="space-y-1">
              <CardTitle className="text-base">Recent Sales</CardTitle>
              <CardDescription>Latest SaleBook transactions</CardDescription>
            </div>

            <ChevronRight className="size-4 text-muted-foreground" />
          </CardHeader>

          <CardContent className="overflow-x-auto px-4">
            <table className="w-full min-w-[500px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-3 font-medium">SaleBook No</th>
                  <th className="pb-3 pr-3 font-medium">Lot No</th>
                  <th className="pb-3 pr-3 font-medium">Buyer</th>
                  <th className="pb-3 pr-3 font-medium">Broker</th>
                  <th className="pb-3 text-right font-medium">Amount</th>
                </tr>
              </thead>

              <tbody>
                {salesLoading ? (
                  <EmptyTableRow colSpan={5} />
                ) : recentSales.length === 0 ? (
                  <EmptyTableRow colSpan={5} />
                ) : (
                  recentSales.map((sale) => (
                    <tr key={sale.name} className="border-b last:border-0">
                      <td className="py-3 pr-3 font-medium">
                        {sale.sale_book_name ?? sale.name}
                      </td>
                      <td className="py-3 pr-3">{sale.lot_no ?? "—"}</td>
                      <td className="py-3 pr-3">{sale.party_name ?? "—"}</td>
                      <td className="py-3 pr-3">{sale.broker_name ?? "—"}</td>
                      <td className="py-3 text-right tabular-nums">
                        {money(
                          Number(sale.sold_quantity ?? 0) *
                            Number(sale.rate ?? 0),
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Stock Levels */}
        <Card className="gap-3 rounded-md py-4 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between px-4">
            <div className="space-y-1">
              <CardTitle className="text-base">Stock Levels</CardTitle>
              <CardDescription>
                Available lots and kilograms by factory and warehouse
              </CardDescription>
            </div>

            <ChevronRight className="size-4 text-muted-foreground" />
          </CardHeader>

          <CardContent className="overflow-x-auto px-4">
            <table className="w-full min-w-[500px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-3 font-medium">Location Type</th>
                  <th className="pb-3 pr-3 font-medium">Location</th>
                  <th className="pb-3 pr-3 text-right font-medium">
                    Available Lots
                  </th>
                  <th className="pb-3 text-right font-medium">Available Kgs</th>
                </tr>
              </thead>

              <tbody>
                {stockLoading ? (
                  <EmptyTableRow colSpan={4} />
                ) : stockRows.length === 0 ? (
                  <EmptyTableRow colSpan={4} />
                ) : (
                  stockRows.map((row) => (
                    <tr
                      key={`${row.kind}:${row.location}`}
                      className="border-b last:border-0"
                    >
                      <td className="py-3 pr-3">{row.kind}</td>
                      <td className="py-3 pr-3 font-medium">{row.location}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {row.lots.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 text-right tabular-nums">
                        {row.kgs.toLocaleString("en-IN", {
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
