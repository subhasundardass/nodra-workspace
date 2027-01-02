import type { ColumnDef } from "@tanstack/react-table";

export type StockReportRecord = {
  name: string;
  lot_id: string;
  lot_no: string;

  factory: string;
  warehouse: string;

  factory_bags: number;
  warehouse_bags: number;
  factory_quantity: number;
  warehouse_quantity: number;

  bags: number;
  net_kg_per_bag: number;
  total_kgs: number;

  arrival_date: string;
  original_brand: string;
  final_brand: string;
  grade: string;

  liq_test: string;
  tf: string;
  remarks: string;
};

export function createStockReportColumns(): ColumnDef<StockReportRecord>[] {
  return [
    {
      accessorKey: "lot_id",
      header: "Lot ID",
    },
    {
      accessorKey: "lot_no",
      header: "Lot No",
    },
    {
      accessorKey: "original_brand",
      header: "Brand",
    },
    {
      accessorKey: "final_brand",
      header: "Final Brand",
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
      header: () => <div className="text-right">Kgs</div>,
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
    {
      accessorKey: "arrival_date",
      header: "Arrival Date",
    },
    {
      accessorKey: "liq_test",
      header: "APP/LIQ",
      cell: ({ row }) => (
        <span className="text-xs">{row.getValue("liq_test")}</span>
      ),
    },
    {
      accessorKey: "tf",
      header: "Test",
      cell: ({ row }) => <span className="text-xs">{row.getValue("tf")}</span>,
    },

    {
      accessorKey: "remarks",
      header: "Lot Remarks",
    },
  ];
}
