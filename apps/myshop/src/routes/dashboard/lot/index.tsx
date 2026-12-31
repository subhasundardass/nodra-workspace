import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { DataTable } from "@/components/ui/table/data-table";
import { useDataTable } from "@/hooks/use-data-table";
import { createColumns, type TableColumns } from "@/features/lots/columns";
import { callMethod } from "@/lib/call-method";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";

type DocumentRecord = Record<string, unknown>;

interface ListData {
  doctype: DocTypeDefinition;
  records: DocumentRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export const Route = createFileRoute("/dashboard/lot/")({
  pendingMs: 0,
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
      q: typeof search.q === "string" ? search.q : "",
    };
  },

  loaderDeps: ({ search }) => ({
    page: search.page,
    pageSize: search.pageSize,
    q: search.q,
  }),

  loader: async ({ deps }): Promise<ListData> => {
    const { page, pageSize, q } = deps;
    const searchTerm = q.trim();
    const searchPattern = `%${searchTerm}%`;

    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "Lots",
      }),

      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
        limit: number;
        offset: number;
      }>("document.list", {
        doctype: "Lots",
        limit: pageSize,
        offset: (page - 1) * pageSize,
        orderBy: "lot_no asc",
        ...(searchTerm
          ? {
              orFilters: [
                ["name", "like", searchPattern],
                ["lot_no", "like", searchPattern],
                ["factory.factory_name", "like", searchPattern],
                ["grade.grade_code", "like", searchPattern],
                ["original_brand.title", "like", searchPattern],
                ["warehouse.title", "like", searchPattern],
              ],
            }
          : {}),
        fields: [
          "name",
          "id",
          "lot_no",
          "factory",
          "factory.factory_name",
          "entry_date",
          "arrival_date",
          "grade",
          "grade.grade_code",
          "original_brand",
          "original_brand.title",
          "warehouse",
          "warehouse.title",
          "bags",
          "net_kg_per_bag",
          "docstatus",
          "workflow_state",
        ],
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "Lots" is not registered.');
    }

    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: LotListRoute,
});

function LotListRoute() {
  const { doctype, records, totalCount, page, pageSize } =
    Route.useLoaderData();
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const updateSearch = useDebouncedCallback((value: string) => {
    void navigate({
      search: (prev) => ({ ...prev, q: value.trim() || undefined, page: 1 }),
      replace: true,
    });
  }, 300);
  const lots = records as unknown as TableColumns[];

  const { table } = useDataTable({
    data: lots,
    columns: createColumns((lot) =>
      navigate({
        to: "/dashboard/lot/$name",
        params: { name: lot.name },
      }),
    ),
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
    rowCount: totalCount,
    manualPagination: true,
    initialState: {
      pagination: { pageIndex: page - 1, pageSize },
    },
  });

  return (
    <DocTypeListTemplate
      title="Lot Management"
      doctype={doctype}
      records={lots}
      totalCount={totalCount}
      table={table}
      onCreate={() => navigate({ to: "/dashboard/lot/new" })}
      onOpen={(name) =>
        navigate({
          to: "/dashboard/lot/$name",
          params: { name },
        })
      }
      onRefresh={() => router.invalidate()}
      searchValue={q}
      onSearchChange={updateSearch}
      totals={[
        { fieldname: "bags", label: "Total Bags", align: "right" },
        {
          fieldname: "net_weight",
          label: "Total KG",
          decimals: 2,
          align: "right",
        },
      ]}
    ></DocTypeListTemplate>
  );
}
