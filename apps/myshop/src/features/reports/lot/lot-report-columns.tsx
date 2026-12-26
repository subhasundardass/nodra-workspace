import type { ColumnDef } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/ui/table/data-table-column-header";

export type LotReportRecord = {
  name: string;
  lot_no: string;
  arrival_date?: string | null;
  factory: string;
  original_brand?: string | null;
  grade?: string | null;
  bags: number;
  net_kg_per_bag: number;
  workflow_state: "Draft" | "Confirmed" | "Cancelled";
  total_kgs: number;
};

function formatNumber(value: unknown, decimals = 0): string {
  const number = Number(value ?? 0);

  return number.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function formatDate(value: unknown): string {
  if (!value) return "—";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-GB").format(date);
}

export function createLotReportColumns(): ColumnDef<LotReportRecord>[] {
  return [
    {
      accessorKey: "lot_no",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Lot No" />,
      enableSorting: true,
      cell: ({ row }) => (
        <span className="font-bold text-primary">{row.original.lot_no}</span>
      ),
    },
    {
      accessorKey: "arrival_date",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Arrival Date" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-left tabular-nums">
          {formatDate(row.original.arrival_date)}
        </div>
      ),
    },
    {
      accessorKey: "factory",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Factory" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-left">{row.original.factory || "—"}</div>
      ),
    },
    {
      accessorKey: "original_brand",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Brand" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-left">{row.original.original_brand || "—"}</div>
      ),
    },
    {
      accessorKey: "grade",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Grade" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-left">{row.original.grade || "—"}</div>
      ),
    },
    {
      accessorKey: "bags",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Bags" className="justify-end" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.bags)}
        </div>
      ),
    },
    {
      accessorKey: "net_kg_per_bag",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Net KG/Bag" className="justify-end" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.net_kg_per_bag, 2)}
        </div>
      ),
    },
    {
      accessorKey: "total_kgs",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Total Kgs" className="justify-end" />,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="text-right font-semibold tabular-nums">
          {formatNumber(row.original.total_kgs, 2)}
        </div>
      ),
    },
    {
      accessorKey: "workflow_state",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Status" className="justify-center" />,
      enableSorting: true,
      cell: ({ row }) => {
        const status = row.original.workflow_state;

        const statusClass =
          status === "Confirmed"
            ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
            : status === "Cancelled"
              ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
              : "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300";

        return (
          <div className="text-center">
            <span
              className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${statusClass}`}
            >
              {status}
            </span>
          </div>
        );
      },
    },
  ];
}
