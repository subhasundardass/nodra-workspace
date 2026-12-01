import {
  Boxes,
  CheckCircle2,
  ChevronRight,
  FileText,
  FlaskConical,
  Package,
  Receipt,
  Truck,
} from "lucide-react";

import { useState } from "react";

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

const metrics = [
  {
    title: "Total Lots",
    value: "—",
    description: "Registered lots",
    icon: Package,
    color: "text-blue-600",
    bg: "bg-blue-50 dark:bg-blue-950/40",
  },
  {
    title: "Available Stock",
    value: "—",
    description: "Total available Kgs",
    icon: Boxes,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/40",
  },
  {
    title: "Pending Dispatch",
    value: "—",
    description: "Lots awaiting dispatch",
    icon: Truck,
    color: "text-rose-600",
    bg: "bg-rose-50 dark:bg-rose-950/40",
  },
  {
    title: "Total Sales Value",
    value: "—",
    description: "Completed sales",
    icon: Receipt,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
  },
];

const operations = [
  {
    label: "Pending Testing",
    description: "Lots awaiting testing",
    count: "—",
    icon: FlaskConical,
    color: "text-violet-600",
    bg: "bg-violet-50 dark:bg-violet-950/40",
  },
  {
    label: "Pending Offers",
    description: "Lots awaiting offers",
    count: "—",
    icon: FileText,
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-950/40",
  },
  {
    label: "Pending Dispatch",
    description: "Lots awaiting dispatch",
    count: "—",
    icon: Truck,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/40",
  },
  {
    label: "Dispatched Today",
    description: "Today's completed dispatches",
    count: "—",
    icon: CheckCircle2,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
  },
];

const performanceData = [
  { month: "Apr", lots: 42, dispatched: 28, sales: 420000 },
  { month: "May", lots: 48, dispatched: 34, sales: 510000 },
  { month: "Jun", lots: 45, dispatched: 38, sales: 570000 },
  { month: "Jul", lots: 56, dispatched: 41, sales: 620000 },
  { month: "Aug", lots: 62, dispatched: 46, sales: 710000 },
  { month: "Sep", lots: 58, dispatched: 49, sales: 680000 },
  { month: "Oct", lots: 67, dispatched: 53, sales: 790000 },
  { month: "Nov", lots: 72, dispatched: 59, sales: 850000 },
  { month: "Dec", lots: 64, dispatched: 56, sales: 820000 },
  { month: "Jan", lots: 78, dispatched: 65, sales: 960000 },
  { month: "Feb", lots: 74, dispatched: 68, sales: 1020000 },
  { month: "Mar", lots: 86, dispatched: 75, sales: 1180000 },
];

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

function MetricCard({ metric }: { metric: (typeof metrics)[number] }) {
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

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
                April – March · Financial year overview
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
                <EmptyTableRow colSpan={5} />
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
                Available inventory across locations
              </CardDescription>
            </div>

            <ChevronRight className="size-4 text-muted-foreground" />
          </CardHeader>

          <CardContent className="overflow-x-auto px-4">
            <table className="w-full min-w-[500px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-3 font-medium">Lot No</th>
                  <th className="pb-3 pr-3 font-medium">Brand</th>
                  <th className="pb-3 pr-3 font-medium">Factory</th>
                  <th className="pb-3 pr-3 font-medium">Warehouse</th>
                  <th className="pb-3 text-right font-medium">Available Kgs</th>
                </tr>
              </thead>

              <tbody>
                <EmptyTableRow colSpan={5} />
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
