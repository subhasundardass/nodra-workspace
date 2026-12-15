import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { createColumns, type TableColumns } from "@/features/master/user/columns";
import { useDataTable } from "@/hooks/use-data-table";
import { callMethod } from "@/lib/call-method";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

type DocumentRecord = Record<string, unknown>;

type UserData = {
  doctype: DocTypeDefinition;
  documents: DocumentRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export const Route = createFileRoute("/dashboard/user/")({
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

  loader: async ({ deps }): Promise<UserData> => {
    const { page, pageSize } = deps;
    const [doctypeResult, listResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "User",
      }),
      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
      }>("document.list", {
        doctype: "User",
        fields: [
          "name",
          "full_name",
          "email",
          "user_type",
          "roles",
          "enabled",
          "last_login",
          "last_ip",
          "default_factory",
        ],
        orderBy: "full_name asc",
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    return {
      doctype: doctypeResult.doctype,
      documents: listResult.documents ?? [],
      totalCount: listResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { doctype, documents, totalCount, page, pageSize } =
    Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();

  const users = documents as unknown as TableColumns[];
  const { table } = useDataTable({
    data: users,
    columns: createColumns((user) =>
      navigate({
        to: "/dashboard/user/$name",
        params: { name: user.name },
      }),
    ),
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
    rowCount: totalCount,
    manualPagination: true,
    initialState: {
      pagination: { pageIndex: page - 1, pageSize },
      sorting: [{ id: "full_name", desc: false }],
    },
  });

  return (
    <DocTypeListTemplate
      title="User Management"
      description="Manage user accounts, roles, and factory assignments."
      doctype={doctype}
      records={users}
      totalCount={totalCount}
      table={table}
      onCreate={() => navigate({ to: "/dashboard/user/new" })}
      onOpen={(name) =>
        navigate({
          to: "/dashboard/user/$name",
          params: { name },
        })
      }
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
    />
  );
}
