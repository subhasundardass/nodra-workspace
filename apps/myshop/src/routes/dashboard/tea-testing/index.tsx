import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

import {
  DocTypeListPending,
  DocTypeListTemplate,
} from "@/components/doctype/templates/doctype-list-template";
import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import {
  createColumns,
  type TableColumns,
} from "@/features/tea-testing/columns";
import {
  TeaTestingFactoryFilter,
  type FactoryOption,
} from "@/features/tea-testing/factory-filter";

type ListData = {
  doctype: DocTypeDefinition;
  lots: TableColumns[];
  totalCount: number;
  page: number;
  pageSize: number;
  factories: FactoryOption[];
  selectedFactory: string;
  canSelectAll: boolean;
};

type LotListResponse = {
  documents: TableColumns[];
  total_count: number;
  factories: FactoryOption[];
  selected_factory: string;
  can_select_all: boolean;
};

export const Route = createFileRoute("/dashboard/tea-testing/")({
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
      factory:
        typeof search.factory === "string" && search.factory.trim()
          ? search.factory
          : "All",
    };
  },

  loaderDeps: ({ search }) => ({
    page: search.page,
    pageSize: search.pageSize,
    factory: search.factory,
  }),

  loader: async ({ deps }): Promise<ListData> => {
    const { page, pageSize, factory } = deps;
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "Lots",
      }),
      callMethod<LotListResponse>("tea-testing.get-lot-list", {
        factory,
        pending_only: false,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "Lots" is not registered.');
    }

    return {
      doctype: doctypeResult.doctype,
      lots: listResult.documents ?? [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
      factories: listResult.factories ?? [],
      selectedFactory: listResult.selected_factory ?? factory,
      canSelectAll: listResult.can_select_all ?? false,
    };
  },

  component: TeaTestingIndex,
});

function TeaTestingIndex() {
  const {
    doctype,
    lots,
    totalCount,
    page,
    pageSize,
    factories,
    selectedFactory,
    canSelectAll,
  } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();

  const handleOpen = (lot: TableColumns) => {
    navigate({
      to: "/dashboard/tea-testing/$name",
      params: { name: lot.name },
    });
  };

  const handleOpenByName = (name: string) => {
    const lot = lots.find((item) => item.name === name);
    if (lot) handleOpen(lot);
  };

  const { table } = useDataTable({
    data: lots,
    columns: createColumns(handleOpen),
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
    rowCount: totalCount,
    initialState: {
      pagination: {
        pageIndex: page - 1,
        pageSize,
      },
    },
  });

  return (
    <DocTypeListTemplate
      doctype={doctype}
      records={lots}
      totalCount={totalCount}
      table={table}
      title="Tea Testing"
      description={`${totalCount} confirmed lots`}
      beforeTable={
        <TeaTestingFactoryFilter
          factory={selectedFactory}
          factories={factories}
          canSelectAll={canSelectAll}
          onChange={(factory) =>
            void navigate({
              to: "/dashboard/tea-testing/",
              search: (previous) => ({ ...previous, factory, page: 1 }),
            })
          }
        />
      }
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
      onOpen={handleOpenByName}
    />
  );
}
