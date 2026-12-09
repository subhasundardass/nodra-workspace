import type { ColumnDef } from "@tanstack/react-table";

export type SalesInvoiceReportRecord = {
  name: string;
  invoice_date: string;
  buyer: string;
  buyer_title: string;
  broker: string;
  broker_title: string;
  no_of_lots: number;
  total_bags: number;
  total_kgs: number;
  taxable_amount: number;
  total_tax: number;
  grand_total: number;
  docstatus: number;
};

function formatDate(value: string): string {
  if (!value) return "";

  const [year, month, day] = value.slice(0, 10).split("-");

  return year && month && day ? `${day}/${month}/${year}` : value;
}

function formatNumber(value: number, decimals = 2): string {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function createSalesInvoiceReportColumns(): ColumnDef<SalesInvoiceReportRecord>[] {
  return [
    {
      accessorKey: "name",
      header: "Invoice No",
    },
    {
      accessorKey: "invoice_date",
      header: "Invoice Date",
      cell: ({ row }) => formatDate(row.original.invoice_date),
    },
    {
      accessorKey: "buyer_title",
      header: "Buyer",
      cell: ({ row }) => row.original.buyer_title || row.original.buyer,
    },
    {
      accessorKey: "broker_title",
      header: "Broker",
      cell: ({ row }) => row.original.broker_title || row.original.broker,
    },
    {
      accessorKey: "no_of_lots",
      header: () => <div className="text-right">No. of Lots</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.no_of_lots, 0)}
        </div>
      ),
    },
    {
      accessorKey: "total_bags",
      header: () => <div className="text-right">Total Bags</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.total_bags, 0)}
        </div>
      ),
    },
    {
      accessorKey: "total_kgs",
      header: () => <div className="text-right">Total Kgs</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.total_kgs)}
        </div>
      ),
    },
    {
      accessorKey: "taxable_amount",
      header: () => <div className="text-right">Taxable Amount</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.taxable_amount)}
        </div>
      ),
    },
    {
      accessorKey: "total_tax",
      header: () => <div className="text-right">Total Tax</div>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {formatNumber(row.original.total_tax)}
        </div>
      ),
    },
    {
      accessorKey: "grand_total",
      header: () => <div className="text-right">Grand Total</div>,
      cell: ({ row }) => (
        <div className="text-right font-bold tabular-nums">
          {formatNumber(row.original.grand_total)}
        </div>
      ),
    },
  ];
}
