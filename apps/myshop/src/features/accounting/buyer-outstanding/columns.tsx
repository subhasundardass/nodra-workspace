import type { ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";

export type BuyerOutstandingRow = {
  id: string;
  bill_date: string;
  invoice_no: string;
  party: string;
  factory: string;
  broker_name: string;
  billed_amount: number;
  amount: number;
  broker_amount: number;
  dues_days: number;
  status: "Due" | "Partially Paid" | "Paid";
};

function formatDate(value: string) {
  const [year, month, day] = String(value ?? "")
    .slice(0, 10)
    .split("-");
  return year && month && day ? `${day}/${month}/${year}` : value || "—";
}

function formatAmount(value: number) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function createBuyerOutstandingColumns(
  isBillWise: boolean,
): ColumnDef<BuyerOutstandingRow>[] {
  return [
    ...(isBillWise
      ? [
          {
            accessorKey: "bill_date",
            header: () => (
              <div className="min-w-[120px] whitespace-nowrap">Bill Date</div>
            ),
            cell: ({ row }) => (
              <div className="min-w-[120px] whitespace-nowrap">
                {formatDate(row.original.bill_date)}
              </div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
          {
            accessorKey: "invoice_no",
            header: () => (
              <div className="min-w-[160px] whitespace-nowrap">Invoice No</div>
            ),
            cell: ({ row }) => (
              <div className="min-w-[160px] whitespace-nowrap">
                <Link
                  to="/dashboard/billing/sales-invoice/$name"
                  params={{ name: row.original.invoice_no }}
                  className="font-medium text-primary hover:underline"
                >
                  {row.original.invoice_no}
                </Link>
              </div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
          {
            accessorKey: "factory",
            header: "Factory",
          } satisfies ColumnDef<BuyerOutstandingRow>,
          {
            accessorKey: "broker_name",
            header: "Broker Name",
          } satisfies ColumnDef<BuyerOutstandingRow>,
        ]
      : []),
    { accessorKey: "party", header: "Buyer/Party Name" },
    ...(isBillWise
      ? [
          {
            accessorKey: "billed_amount",
            header: () => <div className="text-right">Billed Amount</div>,
            cell: ({ row }) => (
              <div className="text-right tabular-nums">
                {formatAmount(row.original.billed_amount)}
              </div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
          {
            accessorKey: "amount",
            header: () => <div className="text-right">Outstanding</div>,
            cell: ({ row }) => (
              <div className="text-right tabular-nums font-bold text-destructive">
                {formatAmount(row.original.amount)}
              </div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
          {
            accessorKey: "status",
            header: "Payment Status",
          } satisfies ColumnDef<BuyerOutstandingRow>,
        ]
      : [
          {
            accessorKey: "amount",
            header: () => <div className="text-right">Outstanding</div>,
            cell: ({ row }) => (
              <div className="text-right tabular-nums font-bold text-destructive">
                {formatAmount(row.original.amount)}
              </div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
        ]),
    ...(isBillWise
      ? [
          {
            accessorKey: "dues_days",
            header: () => <div className="text-right">Dues Days</div>,
            cell: ({ row }) => (
              <div className="text-right tabular-nums">{row.original.dues_days}</div>
            ),
          } satisfies ColumnDef<BuyerOutstandingRow>,
        ]
      : []),
  ];
}
