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
  type OfferSheetRecord,
} from "@/features/offers/columns";

export const Route = createFileRoute("/dashboard/offers/")({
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
        name: "OfferSheet",
      }),
      callMethod<{
        documents: OfferSheetRecord[];
        total_count: number;
      }>("document.list", {
        doctype: "OfferSheet",
        fields: [
          "name",
          "offer_date",
          "broker_type",
          "offer_lots",
          "total_bags",
          "total_kg",
          "workflow_state",
        ],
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

  const openOffer = (name: string) =>
    navigate({
      to: "/dashboard/offers/$name",
      params: { name },
    });

  const { table } = useDataTable({
    data: records,
    columns: createColumns(openOffer),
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
      title="Offer Sheets"
      doctype={doctype}
      records={records}
      totalCount={totalCount}
      table={table}
      // actions={offerActions}
      onCreate={() => navigate({ to: "/dashboard/offers/new" })}
      onOpen={openOffer}
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
      totals={[
        { fieldname: "total_bags", label: "Total Bags" },
        { fieldname: "total_kg", label: "Total Kgs", decimals: 2 },
      ]}
    ></DocTypeListTemplate>
  );
}
