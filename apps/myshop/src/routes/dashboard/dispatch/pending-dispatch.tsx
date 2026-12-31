import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { DataTable } from "@/components/ui/table/data-table";

import type { DocTypeDefinition } from "nodra";
import {
  createColumns,
  type DispatchRecord,
} from "@/features/dispatch/columns";

export const Route = createFileRoute("/dashboard/dispatch/pending-dispatch")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  loader: async () => {
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "Dispatch",
      }),
      callMethod<{ documents: DispatchRecord[] }>("dispatch.get_pending_list", {
        limit: 100,
        offset: 0,
      }),
    ]);

    return {
      doctype: doctypeResult.doctype,
      records: listResult.documents ?? [],
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { doctype, records } = Route.useLoaderData();

  const navigate = useNavigate();
  const router = useRouter();

  const openDispatch = (name: string) =>
    navigate({
      to: "/dashboard/dispatch/$name",
      params: { name },
    });

  const { table } = useDataTable({
    data: records,
    columns: createColumns(openDispatch, true),
    pageCount: 1,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 20,
      },
    },
  });

  return (
    <DocTypeListTemplate
      title="Pending Dispatch"
      showCreateButton={false}
      doctype={doctype}
      records={records}
      table={table}
      onCreate={() => null}
      onOpen={openDispatch}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        { fieldname: "sold_bags", label: "Total Bags", align: "right" },
        {
          fieldname: "sold_quantity",
          label: "Total KG",
          decimals: 2,
          align: "right",
        },
        {
          fieldname: "total_amount",
          label: "Total Amount",
          currency: true,
          align: "right",
        },
      ]}
    />
  );
}
