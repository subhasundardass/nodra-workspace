import type { ColumnDef } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/ui/table/data-table-column-header";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";

export interface TableColumns {
  name: string;
  lot_no?: string;
  factory?: string;
  "factory.factory_name"?: string;
  entry_date?: string;
  arrival_date?: string;
  grade?: string;
  "grade.grade_code"?: string;
  original_brand?: string;
  "original_brand.title"?: string;
  bags?: number;
  net_kg_per_bag?: number;

  // Tea Testing
  test_name?: string;
  sample_date?: string;

  incoming_grade?: string;
  "incoming_grade.grade_code"?: string;

  tested_grade?: string;
  "tested_grade.grade_code"?: string;

  appearance?: string;
  infusion?: string;
  liquor?: string;
  taste?: string;
  defects?: string;

  quality_score?: number;
  test_remarks?: string;
  tested_by?: string;

  docstatus?: number;
}

const displayValue = (value: unknown) =>
  value == null || value === "" ? "—" : String(value);

export function createColumns(
  onOpen: (lot: TableColumns) => void,
): ColumnDef<TableColumns>[] {
  return [
    // {
    //   accessorKey: "name",
    //   header: ({ column }) => (
    //     <DataTableColumnHeader column={column} title="Lot ID#" />
    //   ),
    //   cell: ({ row }) => (
    //     <button
    //       type="button"
    //       className="font-medium text-primary hover:underline"
    //       onClick={() => onOpen(row.original)}
    //     >
    //       {displayValue(row.original.name)}
    //     </button>
    //   ),
    // },
    {
      accessorKey: "lot_no",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Lot No." />
      ),
      cell: ({ row }) => (
        <button
          type="button"
          className="font-bold hover:underline"
          onClick={() => onOpen(row.original)}
        >
          {displayValue(row.original.lot_no)}
        </button>
      ),
    },
    {
      id: "factory",
      accessorFn: (row) => row["factory.factory_name"] || row.factory,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Factory" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },

    {
      accessorKey: "arrival_date",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Arrival Date" />
      ),
      cell: ({ getValue }) => formatDate(getValue<Date | string | null>()),
    },
    {
      id: "grade",
      accessorFn: (row) => row["grade.grade_code"] || row.grade,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Original Grade" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "bags",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Bags" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    // {
    //   accessorKey: "sample_date",
    //   header: ({ column }) => (
    //     <DataTableColumnHeader column={column} title="Testing Date" />
    //   ),
    //   cell: ({ getValue }) => displayValue(getValue()),
    // },
    // {
    //   id: "sample_date",
    //   accessorKey: "sample_date",
    //   header: ({ column }) => (
    //     <DataTableColumnHeader column={column} title="Testing Date" />
    //   ),
    //   cell: ({ getValue }) => displayValue(getValue()),
    // },
    {
      id: "incoming_grade",
      accessorFn: (row) =>
        row["incoming_grade.grade_code"] || row.incoming_grade,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Incoming Grade" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      id: "tested_grade",
      accessorFn: (row) => row["tested_grade.grade_code"] || row.tested_grade,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Tested Grade" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "appearance",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Appearance" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "infusion",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Infusion" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "liquor",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Liquor" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "taste",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Taste" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },
    {
      accessorKey: "defects",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Defects" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },

    {
      accessorKey: "test_remarks",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Remarks" />
      ),
      cell: ({ getValue }) => displayValue(getValue()),
    },

    {
      id: "docstatus",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      accessorFn: (row) => {
        if (!row.test_name) return "Pending";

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
              : status === "Pending"
                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                : "bg-muted text-muted-foreground";

        const dotStyles =
          status === "Confirmed"
            ? "bg-emerald-500"
            : status === "Cancelled"
              ? "bg-red-500"
              : status === "Pending"
                ? "bg-amber-500"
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
