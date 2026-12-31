import { cloneElement, isValidElement, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";
import type { ColumnDef, Table } from "@tanstack/react-table";
import type { DocTypeDefinition } from "nodra";
import { Plus } from "lucide-react";

import { GlobalToolbar } from "@/components/toolbar";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DataTable, DataTableTotal } from "@/components/ui/table/data-table";
import { DocTypeListToolbar } from "@/components/doctype/list/doctype-list-toolbar";
import { useDataTable } from "@/hooks/use-data-table";
import PageContainer from "@/components/layout/page-container";

type DocumentRow = Record<string, unknown>;

export type DocTypeListColumn = {
  id: string;
  label: string;
  fieldname?: string;
  searchable?: boolean;
  sortable?: boolean;
  render?: (record: DocumentRow) => ReactNode;
};

export type DocTypeListTotal = {
  fieldname: string;
  label?: string;
  decimals?: number;
  currency?: boolean;
  align?: "left" | "center" | "right";
};

type CalculatedTotal = DocTypeListTotal & {
  value: string;
};

export type DocTypeListTemplateProps<TRecord extends object> = {
  doctype?: DocTypeDefinition;
  records?: TRecord[];
  totalCount?: number;
  columns?: DocTypeListColumn[];
  table?: Table<TRecord>;
  children?: ReactNode;
  totals?: DocTypeListTotal[];
  title?: string;
  createButtonLabel?: string;
  beforeTable?: ReactNode;
  description?: string;
  actions?: GlobalToolbarAction[];
  showCreateButton?: boolean;
  loading?: boolean;
  error?: string | null;
  onCreate?: () => void;
  onOpen?: (name: string) => void;
  onRefresh?: () => void;
  pageSize?: number;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
};

function toDocumentRow(record: object): DocumentRow {
  return record as DocumentRow;
}

function getDisplayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value) ?? "—";
  return String(value);
}

function getListFields(doctype: DocTypeDefinition) {
  const fields = (doctype.fields ?? []).filter(
    (field) =>
      field.in_list_view && !field.hidden && field.fieldtype !== "Table",
  );

  if (fields.some((field) => field.fieldname === "name")) return fields;

  return [
    {
      fieldname: "name",
      label: "ID",
      fieldtype: "Data",
      in_list_view: true,
    },
    ...fields,
  ];
}

function DocTypeListSkeleton({ columnCount }: { columnCount: number }) {
  const columns = Math.max(columnCount, 4);

  return (
    <div
      role="status"
      aria-label="Loading records"
      aria-busy="true"
      className="overflow-hidden rounded-lg border"
    >
      <div
        className="grid min-w-[720px] gap-4 border-b bg-muted/50 px-4 py-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={index} className="h-4 w-3/4" />
        ))}
      </div>
      <div className="min-w-[720px] divide-y">
        {Array.from({ length: 8 }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className="grid items-center gap-4 px-4 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, columnIndex) => (
              <Skeleton
                key={columnIndex}
                className={`h-4 ${columnIndex === 0 ? "w-4/5" : "w-2/3"}`}
              />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading records...</span>
    </div>
  );
}

export function DocTypeListPending() {
  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-4 border-b pb-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-9" />
          </div>
        </div>
        <DocTypeListSkeleton columnCount={6} />
      </div>
    </PageContainer>
  );
}

function formatTotal(item: DocTypeListTotal, total: number): string {
  const decimals = item.decimals ?? (item.currency ? 2 : 0);

  return new Intl.NumberFormat("en-IN", {
    ...(item.currency
      ? {
          style: "currency",
          currency: "INR",
        }
      : {}),
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(total);
}

export function DocTypeListTemplate<TRecord extends object>({
  doctype,
  records = [],
  totalCount,
  columns: customColumns,
  table: suppliedTable,
  children,
  title,
  createButtonLabel,
  description,
  actions,
  totals,
  loading = false,
  showCreateButton = true,
  error = null,
  onCreate,
  onOpen,
  onRefresh,
  pageSize = 20,
  beforeTable,
  searchValue,
  onSearchChange,
}: DocTypeListTemplateProps<TRecord>) {
  const listName = doctype?.name ?? title ?? "Records";

  // --------------------------------------------------
  // List columns
  // --------------------------------------------------

  const fields = useMemo<DocTypeListColumn[]>(() => {
    if (customColumns !== undefined) return customColumns;

    if (!doctype) return [];

    return getListFields(doctype).map((field) => ({
      id: field.fieldname,
      fieldname: field.fieldname,
      label: field.label || field.fieldname,
      searchable: true,
      sortable: true,
    }));
  }, [customColumns, doctype]);

  // --------------------------------------------------
  // Create permission
  // --------------------------------------------------

  const canCreate =
    showCreateButton &&
    Boolean(doctype) &&
    !doctype?.is_single &&
    !doctype?.is_child;

  // --------------------------------------------------
  // Table columns
  // --------------------------------------------------

  const tableColumns = useMemo<ColumnDef<TRecord>[]>(
    () =>
      fields.map((field) => ({
        id: field.id,
        accessorFn: field.fieldname
          ? (record) => toDocumentRow(record)[field.fieldname!]
          : undefined,
        header: field.label,
        enableSorting: field.sortable ?? Boolean(field.fieldname),
        enableHiding: field.fieldname !== "name",
        cell: ({ row }) => {
          const document = toDocumentRow(row.original);

          if (field.render) return field.render(document);

          const value = field.fieldname ? document[field.fieldname] : undefined;

          if (field.fieldname === "name" && document.name != null) {
            return onOpen ? (
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(String(document.name));
                }}
              >
                {getDisplayValue(value)}
              </button>
            ) : (
              getDisplayValue(value)
            );
          }

          return getDisplayValue(value);
        },
      })),
    [fields, onOpen],
  );

  // --------------------------------------------------
  // Table instance
  // --------------------------------------------------

  // const internalTableResult = useDataTable({
  //   data: records,
  //   columns: tableColumns,
  //   pageCount: Math.max(1, Math.ceil(records.length / pageSize)),
  //   initialState: {
  //     pagination: { pageIndex: 0, pageSize },
  //   },
  // });
  const internalTableResult = useDataTable({
    data: records,
    columns: tableColumns,
    initialState: {
      pagination: { pageIndex: 0, pageSize },
    },
  });

  const table = suppliedTable ?? internalTableResult.table;

  const filteredRows = table.getFilteredRowModel().rows;
  const visibleRecordCount = filteredRows.length;

  // --------------------------------------------------
  // Totals
  // --------------------------------------------------

  const totalValues = useMemo<CalculatedTotal[]>(() => {
    if (!totals?.length) return [];

    return totals.map((item) => {
      const total = filteredRows.reduce((sum, row) => {
        const value = row.getValue(item.fieldname);

        if (value === null || value === undefined || value === "") {
          return sum;
        }

        const number = Number(value);

        return Number.isFinite(number) ? sum + number : sum;
      }, 0);

      return {
        ...item,
        value: formatTotal(item, total),
      };
    });
  }, [totals, filteredRows]);

  // --------------------------------------------------
  // Toolbar actions
  // --------------------------------------------------

  const toolbarActions = useMemo<GlobalToolbarAction[]>(() => {
    if (actions !== undefined) return actions;

    if (!canCreate || !onCreate) return [];

    return [
      {
        id: "create",
        label: createButtonLabel ?? `Create ${listName}`,
        icon: Plus,
        variant: "default",
        onClick: onCreate,
      },
    ];
  }, [actions, canCreate, createButtonLabel, listName, onCreate]);

  // --------------------------------------------------
  // Table content
  // --------------------------------------------------

  const tableContent =
    children === undefined ? (
      <DataTable table={table} totals={totalValues} />
    ) : isValidElement(children) && children.type === DataTable ? (
      cloneElement(children as ReactElement<{ totals?: DataTableTotal[] }>, {
        totals: totalValues,
      })
    ) : (
      children
    );

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <GlobalToolbar
          title={title ?? listName}
          description={
            description ??
            `${totalCount ?? visibleRecordCount} ${
              (totalCount ?? visibleRecordCount) === 1 ? "record" : "records"
            }`
          }
          toolbarContent={
            <DocTypeListToolbar
              table={table}
              doctypeName={listName}
              onRefresh={onRefresh}
              loading={loading}
              actions={toolbarActions}
              searchValue={searchValue}
              onSearchChange={onSearchChange}
            />
          }
        />

        {/* Before Table start */}
        {beforeTable}

        {loading ? (
          <DocTypeListSkeleton columnCount={fields.length} />
        ) : error ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-12 text-center text-sm text-destructive"
          >
            {error || "Unable to load records."}
          </div>
        ) : table.getRowModel().rows.length === 0 ? (
          <div className="rounded-md border border-dashed p-8 text-center">
            <p className="font-medium">No records found</p>

            <p className="mt-1 text-sm text-muted-foreground">
              {canCreate
                ? `Create your first ${listName.toLowerCase()} record or adjust the filters.`
                : "Try adjusting your filters or check again later."}
            </p>

            {canCreate && onCreate && (
              <Button type="button" className="mt-4" onClick={onCreate}>
                <Plus className="mr-2 size-4" />
                {createButtonLabel ?? `Create ${listName}`}
              </Button>
            )}
          </div>
        ) : tableContent}
      </div>
    </PageContainer>
  );
}

export default DocTypeListTemplate;
