import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import {
  createColumns,
  type TableColumns,
} from "@/features/inventory/stock-ledger-columns";

type DocumentRecord = Record<string, unknown>;

type ListData = {
  doctype: DocTypeDefinition;
  records: DocumentRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export const Route = createFileRoute("/dashboard/inventory/stock-ledger")({
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  validateSearch: (search: Record<string, unknown>) => {
    const page = Number(search.page);
    const pageSize = Number(search.pageSize);

    return {
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize:
        Number.isInteger(pageSize) && pageSize > 0
          ? Math.min(pageSize, 100)
          : 20,
    };
  },

  loaderDeps: ({ search }) => ({
    page: search.page,
    pageSize: search.pageSize,
  }),

  loader: async ({ deps }): Promise<ListData> => {
    const { page, pageSize } = deps;
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "StockLedger",
      }),
      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
      }>("document.list", {
        doctype: "StockLedger",
        fields: [
          "name",
          "posting_date",
          "lot",
          "lot.lot_no",
          "movement_type",
          "location_type",
          "factory",
          "factory.factory_name",
          "warehouse",
          "warehouse.title",
          "bags",
          "quantity",
          "voucher_type",
          "voucher_no",
          "remarks",
        ],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "StockLedger" is not registered.');
    }

    return {
      doctype: doctypeResult.doctype,
      records: Array.isArray(listResult.documents) ? listResult.documents : [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const router = useRouter();
  const { doctype, records, totalCount, page, pageSize } =
    Route.useLoaderData();

  const movements = records as unknown as TableColumns[];

  const { table } = useDataTable({
    data: movements,
    columns: createColumns(),
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
    rowCount: totalCount,
    manualPagination: true,
    initialState: {
      pagination: {
        pageIndex: page - 1,
        pageSize,
      },
    },
  });

  return (
    <DocTypeListTemplate
      title="Stock Ledger"
      showCreateButton={false}
      doctype={doctype}
      records={movements}
      totalCount={totalCount}
      table={table}
      onCreate={() => null}
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
      totals={[
        { fieldname: "bags_in", label: "Total Bags In", align: "right" },
        { fieldname: "bags_out", label: "Total Bags Out", align: "right" },
        { fieldname: "quantity_in", label: "Total KG In", align: "right" },
        { fieldname: "quantity_out", label: "Total KG Out", align: "right" },
      ]}
    ></DocTypeListTemplate>
  );
}
