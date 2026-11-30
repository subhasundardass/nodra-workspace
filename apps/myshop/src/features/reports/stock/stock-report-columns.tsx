import type { ColumnDef } from "@tanstack/react-table";

export type StockReportRecord = {
  name: string;
  lot_no?: string;
  factory?: string;
  warehouse?: string;
  original_brand?: string;
  grade?: string;
  bags?: number;
  net_kg_per_bag?: number;
  total_kgs?: number;
};

export function createStockReportColumns(): ColumnDef<StockReportRecord>[] {
  return [
    {
      accessorKey: "lot_no",
      header: "Lot No",
    },
    {
      accessorKey: "factory",
      header: "Factory",
    },
    {
      accessorKey: "warehouse",
      header: "Warehouse",
    },
    {
      accessorKey: "original_brand",
      header: "Brand",
    },
    {
      accessorKey: "grade",
      header: "Grade",
    },
    {
      accessorKey: "bags",
      header: () => <div className="text-right">Bags</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {Number(row.original.bags ?? 0).toLocaleString("en-IN")}
        </div>
      ),
    },
    {
      accessorKey: "net_kg_per_bag",
      header: () => <div className="text-right">Kg/Bag</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {Number(row.original.net_kg_per_bag ?? 0).toFixed(2)}
        </div>
      ),
    },
    {
      accessorKey: "total_kgs",
      header: () => <div className="text-right">Total Kgs</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {Number(row.original.total_kgs ?? 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </div>
      ),
    },
  ];
}
