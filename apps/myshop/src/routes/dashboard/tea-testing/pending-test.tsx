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

type LotListResponse = {
  documents: TableColumns[];
  total_count: number;
  factories: FactoryOption[];
  selected_factory: string;
  can_select_all: boolean;
};

type ListData = {
  doctype: DocTypeDefinition;
  lots: TableColumns[];
  factories: FactoryOption[];
  selectedFactory: string;
  canSelectAll: boolean;
};

export const Route = createFileRoute("/dashboard/tea-testing/pending-test")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  validateSearch: (search: Record<string, unknown>) => ({
    factory:
      typeof search.factory === "string" && search.factory.trim()
        ? search.factory
        : "All",
  }),
  loaderDeps: ({ search }) => ({ factory: search.factory }),
  loader: async ({ deps }): Promise<ListData> => {
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "Lots",
      }),
      callMethod<LotListResponse>("tea-testing.get-lot-list", {
        factory: deps.factory,
        pending_only: true,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "Lots" is not registered.');
    }

    return {
      doctype: doctypeResult.doctype,
      lots: listResult.documents ?? [],
      factories: listResult.factories ?? [],
      selectedFactory: listResult.selected_factory ?? deps.factory,
      canSelectAll: listResult.can_select_all ?? false,
    };
  },
  component: PendingTestRoute,
});

function PendingTestRoute() {
  const {
    doctype,
    lots,
    factories,
    selectedFactory,
    canSelectAll,
  } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();

  const openLot = (lot: TableColumns) =>
    navigate({
      to: "/dashboard/tea-testing/$name",
      params: { name: lot.name },
    });

  const handleOpenByName = (name: string) => {
    const lot = lots.find((item) => item.name === name);
    if (lot) void openLot(lot);
  };

  const { table } = useDataTable({
    data: lots,
    columns: createColumns(openLot),
    pageCount: Math.max(1, Math.ceil(lots.length / 20)),
    rowCount: lots.length,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 20 },
    },
  });

  return (
    <DocTypeListTemplate
      doctype={doctype}
      title="Pending Test"
      description={`${lots.length} lots awaiting completed testing`}
      records={lots}
      totalCount={lots.length}
      table={table}
      beforeTable={
        <TeaTestingFactoryFilter
          factory={selectedFactory}
          factories={factories}
          canSelectAll={canSelectAll}
          onChange={(factory) =>
            void navigate({
              to: "/dashboard/tea-testing/pending-test",
              search: { factory },
            })
          }
        />
      }
      onOpen={handleOpenByName}
      onRefresh={() => router.invalidate()}
      pageSize={20}
    />
  );
}
