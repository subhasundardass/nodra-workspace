import { DataTableColumnHeader } from "@/components/ui/table/data-table-column-header";
import { formatTimestamp } from "@/lib/format";
import type { ColumnDef } from "@tanstack/react-table";

export interface TableColumns {
  name: string;
  full_name: string;
  email?: string;
  user_type?: string;
  enabled: boolean;
  last_login?: string | null;
  last_ip?: string | null;
  roles?:
    | {
        role: string;
      }[]
    | string
    | null;
  default_factory?: string | null;
}

const displayValue = (value: unknown) =>
  value == null || value === "" ? "—" : String(value);

export function createColumns(
  onEdit: (user: TableColumns) => void,
): ColumnDef<TableColumns>[] {
  return [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ID#" />
      ),
      enableSorting: true,
      size: 110,
      minSize: 90,
      cell: ({ row }) => (
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={() => onEdit(row.original)}
        >
          {row.original.name}
        </button>
      ),
    },
    {
      accessorKey: "full_name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Full Name" />
      ),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="font-semibold">
          {displayValue(row.original.full_name)}
        </span>
      ),
    },
    {
      accessorKey: "email",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Email" />
      ),
      enableSorting: true,
      cell: ({ getValue }) => (
        <span className="text-muted-foreground">
          {displayValue(getValue())}
        </span>
      ),
    },
    {
      accessorKey: "user_type",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="User Type" />
      ),
      enableSorting: true,
      cell: ({ getValue }) => (
        <span className="inline-flex rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
          {displayValue(getValue())}
        </span>
      ),
    },
    {
      id: "roles",
      accessorFn: (user) =>
        Array.isArray(user.roles)
          ? user.roles.map((item) => item.role).filter(Boolean).join(", ")
          : String(user.roles ?? ""),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Roles" />
      ),
      enableSorting: true,
      enableColumnFilter: true,
      cell: ({ row }) => {
        const roles = row.original.roles;

        const names: string[] = Array.isArray(roles)
          ? roles.map((item) => item.role).filter((role): role is string => Boolean(role))
          : typeof roles === "string"
            ? roles.split(",").map((role) => role.trim()).filter(Boolean)
            : [];

        return names.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {names.map((role) => (
              <span
                key={role}
                className="inline-flex rounded-md border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground"
              >
                {role}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      accessorKey: "default_factory",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Factory" />
      ),
      enableSorting: true,
      cell: ({ row }) => {
        return row.original.default_factory ? (
          <span className="font-medium">{row.original.default_factory}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      accessorKey: "enabled",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Enabled" />
      ),
      enableSorting: true,
      cell: ({ row }) => (
        <span
          className={
            row.original.enabled
              ? "inline-flex rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
              : "inline-flex rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"
          }
        >
          {row.original.enabled ? "Enabled" : "Disabled"}
        </span>
      ),
    },

    {
      accessorKey: "last_login",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Last Login" />
      ),
      enableSorting: true,
      cell: ({ row }) => (
        <span>{formatTimestamp(row.original.last_login?.toString())}</span>
      ),
    },
    {
      accessorKey: "last_ip",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Last IP" />
      ),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="font-mono text-sm">
          {displayValue(row.original.last_ip)}
        </span>
      ),
    },
  ];
}
