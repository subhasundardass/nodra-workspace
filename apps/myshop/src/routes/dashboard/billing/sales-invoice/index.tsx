import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";

import type { ColumnDef } from "@tanstack/react-table";
import type { DocTypeDefinition } from "nodra";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { formatDate, formatMoney } from "@/lib/format";

import { Badge } from "@/components/ui/badge";
import { DataTableColumnHeader } from "@/components/ui/table/data-table-column-header";
import { DataTable } from "@/components/ui/table/data-table";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";

type SalesInvoiceRecord = {
  name: string;
  buyer: string;
  broker: string;

  buyer_details?: {
    name: string;
    title?: string;
  } | null;

  broker_details?: {
    name: string;
    title?: string;
  } | null;
  invoice_date: string | null;
  total_bags: number;
  total_kgs: number;
  subtotal: number;
  total_tax: number;
  grand_total: number;
  workflow_state: string;
  docstatus: number;
};

function formatNumber(value: number, decimals = 0) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function displayValue(value: unknown) {
  return value == null || value === "" ? "—" : String(value);
}

function createColumns(): ColumnDef<SalesInvoiceRecord>[] {
  return [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Invoice No." />
      ),
      enableSorting: true,
      size: 140,
      cell: ({ row }) => (
        <Link
          to="/dashboard/billing/sales-invoice/$name"
          params={{ name: row.original.name }}
          className="font-semibold text-primary hover:underline"
        >
          {displayValue(row.original.name)}
        </Link>
      ),
    },
    {
      id: "invoice_date",
      accessorKey: "invoice_date",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Invoice Date" />
      ),
      cell: ({ getValue }) => {
        const value = getValue<string | null>();
        return value ? formatDate(value) : "—";
      },
      enableSorting: true,
      size: 115,
      minSize: 115,
    },
    {
      accessorKey: "buyer",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Buyer" />
      ),
      enableSorting: true,
      size: 180,
      cell: ({ row }) => displayValue(row.original.buyer_details?.title),
    },
    {
      accessorKey: "broker",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Broker" />
      ),
      enableSorting: true,
      size: 150,
      cell: ({ row }) => displayValue(row.original.broker_details?.title),
    },
    {
      accessorKey: "total_bags",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Bags"
          className="ml-auto flex w-full justify-end text-right [&>span:first-child]:ml-0"
        />
      ),
      enableSorting: true,
      size: 85,
      cell: ({ getValue }) => (
        <div className="w-full text-right tabular-nums">
          {formatNumber(Number(getValue()))}
        </div>
      ),
    },
    {
      accessorKey: "total_kgs",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Total Kgs"
          className="ml-auto flex w-full justify-end text-right [&>span:first-child]:ml-0"
        />
      ),
      enableSorting: true,
      size: 110,
      cell: ({ getValue }) => (
        <div className="w-full text-right tabular-nums">
          {formatNumber(Number(getValue()), 3)}
        </div>
      ),
    },
    {
      accessorKey: "subtotal",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Subtotal"
          className="ml-auto flex w-full justify-end text-right [&>span:first-child]:ml-0"
        />
      ),
      enableSorting: true,
      size: 120,
      cell: ({ getValue }) => (
        <div className="w-full text-right tabular-nums">
          {formatMoney(Number(getValue()))}
        </div>
      ),
    },
    {
      accessorKey: "total_tax",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Tax"
          className="ml-auto flex w-full justify-end text-right [&>span:first-child]:ml-0"
        />
      ),
      enableSorting: true,
      size: 110,
      cell: ({ getValue }) => (
        <div className="w-full text-right tabular-nums">
          {formatMoney(Number(getValue()))}
        </div>
      ),
    },
    {
      accessorKey: "grand_total",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Grand Total"
          className="ml-auto flex w-full justify-end text-right [&>span:first-child]:ml-0"
        />
      ),
      enableSorting: true,
      size: 140,
      cell: ({ getValue }) => (
        <div className="w-full text-right font-semibold tabular-nums">
          {formatMoney(Number(getValue()))}
        </div>
      ),
    },
    {
      id: "status",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      accessorFn: (row) => {
        const status = Number(row.docstatus);

        return status === 51
          ? "Confirmed"
          : status === 98
            ? "Cancelled"
            : "Draft";
      },
      enableSorting: true,
      size: 110,
      cell: ({ getValue }) => {
        const status = getValue<string>();

        const styles =
          status === "Confirmed"
            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
            : status === "Cancelled"
              ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400"
              : "bg-muted text-muted-foreground";

        const dotStyles =
          status === "Confirmed"
            ? "bg-emerald-500"
            : status === "Cancelled"
              ? "bg-red-500"
              : "bg-muted-foreground";

        return (
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium ${styles}`}
          >
            <span className={`size-1.5 rounded-full ${dotStyles}`} />
            {status}
          </span>
        );
      },
    },
  ];
}

export const Route = createFileRoute("/dashboard/billing/sales-invoice/")({
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  loader: async () => {
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "SalesInvoice",
      }),
      callMethod<{ documents: SalesInvoiceRecord[] }>("salesinvoice.get_list", {
        limit: 1000,
        offset: 0,
        sort_order: "desc",
      }),
    ]);

    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { doctype, records } = Route.useLoaderData();

  const navigate = useNavigate();
  const router = useRouter();

  const createInvoice = () => {
    // navigate({
    //   to: "/dashboard/billing/sales-invoice/new",
    // });
  };

  // console.log("RECORDS ", records);

  const { table } = useDataTable({
    data: records,
    columns: createColumns(),
    pageCount: Math.max(1, Math.ceil(records.length / 20)),
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 20,
      },
    },
  });

  return (
    <DocTypeListTemplate
      title="Sales Invoice"
      showCreateButton={true}
      createButtonLabel="New Sales Invoice"
      doctype={doctype}
      records={records}
      table={table}
      onCreate={createInvoice}
      onOpen={() => null}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        {
          fieldname: "total_bags",
          label: "Total Bags",
          align: "right",
        },
        {
          fieldname: "total_kgs",
          label: "Total Kgs",
          decimals: 3,
          align: "right",
        },
        {
          fieldname: "subtotal",
          label: "Subtotal",
          currency: true,
          align: "right",
        },
        {
          fieldname: "total_tax",
          label: "Tax",
          currency: true,
          align: "right",
        },
        {
          fieldname: "grand_total",
          label: "Grand Total",
          currency: true,
          align: "right",
        },
      ]}
    >
      <DataTable table={table} />
    </DocTypeListTemplate>
  );
}
