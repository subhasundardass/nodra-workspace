import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { useDataTable } from "@/hooks/use-data-table";
import { createColumns, type TableColumns } from "@/features/broker/columns";
import { callMethod } from "@/lib/call-method";

type DocumentRecord = Record<string, unknown>;

type ListData = {
  doctype: DocTypeDefinition;
  records: DocumentRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export const Route = createFileRoute("/dashboard/broker/")({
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
        name: "Broker",
      }),
      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
        limit: number;
        offset: number;
      }>("document.list", {
        doctype: "Broker",
        fields: [
          "name",
          "title",
          "broker_type",
          "contact_person",
          "phone",
          "email",
          "city",
          "state",
          "is_active",
          "workflow_state",
          "docstatus",
        ],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "Broker" is not registered.');
    }

    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: BrokerListRoute,
});

function BrokerListRoute() {
  const { doctype, records, totalCount, page, pageSize } =
    Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();

  const { table } = useDataTable({
    data: records as unknown as TableColumns[],
    columns: createColumns((broker) =>
      navigate({
        to: "/dashboard/broker/$name",
        params: { name: broker.name },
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
      title="Broker Master"
      doctype={doctype}
      records={records as unknown as TableColumns[]}
      totalCount={totalCount}
      table={table}
      onCreate={() => navigate({ to: "/dashboard/broker/new" })}
      onOpen={(name) =>
        navigate({
          to: "/dashboard/broker/$name",
          params: { name },
        })
      }
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
    />
  );
}
