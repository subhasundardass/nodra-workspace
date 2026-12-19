import {
  createFileRoute,
  useNavigate,
  useRouter,
  Link,
} from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import type { DocTypeDefinition } from "nodra";

import {
  DocTypeListPending,
  DocTypeListTemplate,
} from "@/components/doctype/templates/doctype-list-template";
import { DataTable } from "@/components/ui/table/data-table";
import { DataTableColumnHeader } from "@/components/ui/table/data-table-column-header";
import { useDataTable } from "@/hooks/use-data-table";
import { callMethod } from "@/lib/call-method";
import { formatDate, formatMoney } from "@/lib/format";

type SalesReturnRecord = {
  name: string;
  return_date: string | null;
  sales_invoice: string;
  buyer_title?: string;
  broker_title?: string;
  total_bags: number;
  total_kgs: number;
  return_amount: number;
  workflow_state: string;
  docstatus: number;
};

type ListData = { doctype: DocTypeDefinition; records: SalesReturnRecord[] };

function display(value: unknown) {
  return value == null || value === "" ? "—" : String(value);
}

function createColumns(): ColumnDef<SalesReturnRecord>[] {
  return [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Return No." />
      ),
      cell: ({ row }) => (
        <Link
          to="/dashboard/billing/sales-returns/$name"
          params={{ name: row.original.name }}
          className="font-semibold text-primary hover:underline"
        >
          {row.original.name}
        </Link>
      ),
      size: 150,
    },
    {
      accessorKey: "return_date",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Return Date" />
      ),
      cell: ({ getValue }) => {
        const value = getValue<string | null>();
        return value ? formatDate(value) : "—";
      },
      size: 120,
    },
    {
      accessorKey: "sales_invoice",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Sales Invoice" />
      ),
      cell: ({ getValue }) => display(getValue()),
      size: 160,
    },
    {
      id: "buyer",
      accessorFn: (row) => row.buyer_title ?? "",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Buyer" />
      ),
      cell: ({ getValue }) => display(getValue()),
      size: 180,
    },
    {
      id: "broker",
      accessorFn: (row) => row.broker_title ?? "",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Broker" />
      ),
      cell: ({ getValue }) => display(getValue()),
      size: 150,
    },
    {
      accessorKey: "total_bags",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Bags" />
      ),
      cell: ({ getValue }) => (
        <div className="text-right tabular-nums">
          {Number(getValue() ?? 0).toLocaleString("en-IN")}
        </div>
      ),
      size: 90,
    },
    {
      accessorKey: "total_kgs",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Kgs" />
      ),
      cell: ({ getValue }) => (
        <div className="text-right tabular-nums">
          {Number(getValue() ?? 0).toLocaleString("en-IN", {
            minimumFractionDigits: 3,
            maximumFractionDigits: 3,
          })}
        </div>
      ),
      size: 110,
    },
    {
      accessorKey: "return_amount",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Amount" />
      ),
      cell: ({ getValue }) => (
        <div className="text-right tabular-nums">
          {formatMoney(Number(getValue() ?? 0))}
        </div>
      ),
      size: 130,
    },
    {
      id: "status",
      accessorFn: (row) =>
        Number(row.docstatus) === 51
          ? "Confirmed"
          : Number(row.docstatus) === 98
            ? "Cancelled"
            : "Draft",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      cell: ({ getValue }) => {
        const status = String(getValue());
        const styles =
          status === "Confirmed"
            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
            : status === "Cancelled"
              ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400"
              : "bg-muted text-muted-foreground";
        return (
          <span
            className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${styles}`}
          >
            {status}
          </span>
        );
      },
      size: 110,
    },
  ];
}

export const Route = createFileRoute("/dashboard/billing/sales-returns/")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  loader: async (): Promise<ListData> => {
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "SalesReturn",
      }),
      callMethod<{ documents: SalesReturnRecord[] }>("salesreturn.get_list", {
        limit: 1000,
        offset: 0,
      }),
    ]);
    if (!doctypeResult.doctype)
      throw new Error('DocType "SalesReturn" is not registered.');
    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
    };
  },
  component: SalesReturnsPage,
});

function SalesReturnsPage() {
  const { doctype, records } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const { table } = useDataTable({
    data: records,
    columns: createColumns(),
    pageCount: Math.max(1, Math.ceil(records.length / 20)),
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
  });

  return (
    <DocTypeListTemplate
      title="Sales Returns"
      description="Returns received against confirmed Sales Invoices."
      doctype={doctype}
      records={records}
      table={table}
      onCreate={() => navigate({ to: "/dashboard/billing/sales-returns/new" })}
      onOpen={(name) =>
        navigate({
          to: "/dashboard/billing/sales-returns/$name",
          params: { name },
        })
      }
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        { fieldname: "total_bags", label: "Total Bags" },
        { fieldname: "total_kgs", label: "Total Kgs", decimals: 3 },
        { fieldname: "return_amount", label: "Return Amount", currency: true },
      ]}
    >
      <DataTable table={table} />
    </DocTypeListTemplate>
  );
}
