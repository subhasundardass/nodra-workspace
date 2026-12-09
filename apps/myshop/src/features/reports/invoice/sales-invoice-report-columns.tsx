import type { ColumnDef } from "@tanstack/react-table";

export type SalesInvoiceReportRecord = {
  name: string;
  invoice_date: string;
  buyer: string;
  broker: string;
  total_kgs: number;
  grand_total: number;
  workflow_state: "Draft" | "Confirmed" | "Cancelled";
};

export function createSalesInvoiceReportColumns(): ColumnDef<SalesInvoiceReportRecord>[] {
  return [
    {
      accessorKey: "name",
      header: "Invoice No",
    },
    {
      accessorKey: "invoice_date",
      header: "Invoice Date",
    },
    {
      accessorKey: "buyer",
      header: "Buyer",
    },
    {
      accessorKey: "broker",
      header: "Broker",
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
      accessorKey: "grand_total",
      header: () => <div className="text-right">Grand Total</div>,
      cell: ({ row }) => (
        <div className="text-right font-medium tabular-nums">
          {Number(row.original.grand_total ?? 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </div>
      ),
    },
    {
      accessorKey: "workflow_state",
      header: "Status",
    },
  ];
}
