import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";

import { DocTypeListPending, DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import {
  createColumns,
  type TableColumns,
} from "@/features/tea-testing/columns";

type DocumentRecord = Record<string, unknown>;

type ListData = {
  doctype: DocTypeDefinition;
  lots: TableColumns[];
  totalCount: number;
  page: number;
  pageSize: number;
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
    };
  },

  loaderDeps: ({ search }) => ({
    page: search.page,
    pageSize: search.pageSize,
  }),

  loader: async ({ deps }): Promise<ListData> => {
    const { page, pageSize } = deps;
    const [doctypeResult, lotsResult, testingResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "Lots",
      }),

      callMethod<{
        documents: DocumentRecord[];
        total_count: number;
      }>("document.list", {
        doctype: "Lots",
        orderBy: "lot_no asc",
        filters: { docstatus: 51 },
        fields: [
          "name",
          "lot_no",
          "factory",
          "factory.factory_name",
          "entry_date",
          "arrival_date",
          "grade",
          "grade.grade_code",
          "original_brand",
          "original_brand.title",
          "bags",
          "net_kg_per_bag",
          "workflow_state",
        ],
        // Load the complete lot set so global search can find matches across pages.
        limit: 10000,
        offset: 0,
      }),

      callMethod<{ documents: DocumentRecord[] }>("document.list", {
        doctype: "TeaTesting",
        fields: [
          "name",
          "lot",
          "sample_date",
          "incoming_grade",
          "incoming_grade.grade_code",
          "tested_grade",
          "tested_grade.grade_code",
          "appearance",
          "infusion",
          "liquor",
          "taste",
          "defects",
          "quality_score",
          "test_remarks",
          "tested_by",
          "workflow_state",
          "docstatus",
        ],
        orderBy: "sample_date desc",
        limit: 1000,
        offset: 0,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "Lots" is not registered.');
    }

    const testingByLot = new Map<string, DocumentRecord>();

    for (const test of testingResult.documents ?? []) {
      const lotName = test.lot;

      if (typeof lotName === "string" && lotName) {
        testingByLot.set(lotName, test);
      }
    }

    const lots: TableColumns[] = (lotsResult.documents ?? []).map((lot) => {
      const test = testingByLot.get(String(lot.name));

      return {
        ...lot,
        name: String(lot.name),

        test_name: test?.name as string | undefined,
        sample_date: test?.sample_date as string | undefined,

        incoming_grade: test?.incoming_grade as string | undefined,
        "incoming_grade.grade_code": test?.["incoming_grade.grade_code"] as
          string | undefined,

        tested_grade: test?.tested_grade as string | undefined,
        "tested_grade.grade_code": test?.["tested_grade.grade_code"] as
          string | undefined,

        appearance: test?.appearance as string | undefined,
        infusion: test?.infusion as string | undefined,
        liquor: test?.liquor as string | undefined,
        taste: test?.taste as string | undefined,
        defects: test?.defects as string | undefined,

        quality_score: test?.quality_score as number | undefined,
        test_remarks: test?.test_remarks as string | undefined,
        tested_by: test?.tested_by as string | undefined,

        docstatus: test?.docstatus as number | undefined,
      };
    });

    return {
      doctype: doctypeResult.doctype,
      lots,
      totalCount: lotsResult.total_count ?? 0,
      page,
      pageSize,
    };
  },

  component: TeaTestingIndex,
});

function TeaTestingIndex() {
  const { doctype, lots, totalCount, page, pageSize } =
    Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();

  // Open an existing test, or start testing for this Lot.
  const handleOpen = (lot: TableColumns) => {
    navigate({
      to: "/dashboard/tea-testing/$name",
      params: { name: lot.name },
    });
  };

  // DocTypeListTemplate's onOpen callback receives a document name.
  const handleOpenByName = (name: string) => {
    const lot = lots.find((item) => item.name === name);

    if (lot) {
      handleOpen(lot);
    }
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
      onRefresh={() => router.invalidate()}
      pageSize={pageSize}
      onOpen={handleOpenByName}
    />
  );
}
