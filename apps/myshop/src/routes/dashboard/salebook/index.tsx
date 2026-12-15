import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";

import type { DocTypeDefinition } from "nodra";
import {
  createColumns,
  type SaleBookRecord,
} from "@/features/salebook/columns";

export const Route = createFileRoute("/dashboard/salebook/")({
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

  loader: async ({ deps }) => {
    const { page, pageSize } = deps;
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "SaleBook",
      }),
      callMethod<{
        documents: SaleBookRecord[];
        total_count: number;
      }>("salebook.get_list", {
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { doctype, records, totalCount, page, pageSize } =
    Route.useLoaderData();

  const navigate = useNavigate();
  const router = useRouter();

  const openSaleBook = (name: string) =>
    navigate({
      to: "/dashboard/salebook/$name",
      params: { name },
    });

  const createSaleBook = () =>
    navigate({
      to: "/dashboard/salebook/new",
    });

  const { table } = useDataTable({
    data: records,
    columns: createColumns(openSaleBook),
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
      title="Sale Book"
      showCreateButton={true}
      createButtonLabel="Create Sale Entry"
      doctype={doctype}
      records={records}
      totalCount={totalCount}
      table={table}
      onCreate={createSaleBook}
      onOpen={openSaleBook}
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
      totals={[
        { fieldname: "bags", label: "Total Bags" },
        { fieldname: "total_kg", label: "Total Kgs", decimals: 2 },
        { fieldname: "sold_bags", label: "Sold Bags" },
        { fieldname: "sold_quantity", label: "Sold Kgs", decimals: 2 },
        {
          fieldname: "total_amount",
          label: "Total Amount",
          currency: true,
        },
      ]}
    />
  );
}
