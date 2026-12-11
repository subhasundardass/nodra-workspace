import type { ColumnDef } from "@tanstack/react-table";

export type BuyerLedgerRecord = {
  transaction: string;
  transaction_date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
};

function formatDate(value: string) {
  const [year, month, day] = String(value ?? "").slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value || "—";
}
function formatAmount(value: number) {
  return Number(value ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function createBuyerLedgerColumns(): ColumnDef<BuyerLedgerRecord>[] {
  return [
    { accessorKey: "transaction_date", header: "Date", cell: ({ row }) => formatDate(row.original.transaction_date) },
    { accessorKey: "reference", header: "Reference", cell: ({ row }) => row.original.reference || row.original.transaction },
    { accessorKey: "description", header: "Description", cell: ({ row }) => row.original.description || "—" },
    { accessorKey: "debit", header: () => <div className="text-right">Debit</div>, cell: ({ row }) => <div className="text-right tabular-nums">{formatAmount(row.original.debit)}</div> },
    { accessorKey: "credit", header: () => <div className="text-right">Credit</div>, cell: ({ row }) => <div className="text-right tabular-nums">{formatAmount(row.original.credit)}</div> },
    { accessorKey: "balance", header: () => <div className="text-right">Balance</div>, cell: ({ row }) => <div className="text-right font-semibold tabular-nums">{formatAmount(row.original.balance)}</div> },
  ];
}
