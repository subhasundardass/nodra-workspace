import { useMemo, useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { LotReportFilter } from "@/features/reports/lot/lot-report-filter";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import {
  DocTypeListPending,
  DocTypeListTemplate,
} from "@/components/doctype/templates/doctype-list-template";

import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { Printer, Plus } from "lucide-react";
import { createLotReportColumns } from "@/features/reports/lot/lot-report-columns";
import { getCurrentUser } from "@/lib/auth-current-user";

type LotRecord = {
  name: string;
  lot_no: string;
  entry_date: string;
  arrival_date?: string | null;
  factory: string;
  original_brand?: string | null;
  grade?: string | null;
  bags: number;
  net_kg_per_bag: number;
  warehouse?: string | null;
  workflow_state: "Draft" | "Confirmed" | "Cancelled";
  total_kgs: number;
};

type LotListResponse = {
  documents: Omit<LotRecord, "total_kgs">[];
  total_count?: number;
};

function getTodayDate(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const Route = createFileRoute("/dashboard/reports/lot/")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  loader: async () => {
    const [result, user] = await Promise.all([
      callMethod<LotListResponse>("lots.report.index", {
        limit: 1000,
        offset: 0,
        sort_order: "desc",
      }),
      getCurrentUser(),
    ]);

    const records: LotRecord[] = (result.documents ?? []).map((lot) => ({
      ...lot,
      total_kgs: Number(lot.bags ?? 0) * Number(lot.net_kg_per_bag ?? 0),
    }));

    const isFactoryUser = Boolean(user?.roles.includes("Factory Manager"));
    return {
      records,
      isFactoryUser,
      assignedFactory: isFactoryUser ? user?.defaultFactory ?? null : null,
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { records, isFactoryUser, assignedFactory } = Route.useLoaderData();

  const navigate = useNavigate();
  const router = useRouter();

  // Default both date filters to the current local date.
  const [fromDate, setFromDate] = useState(getTodayDate);
  const [toDate, setToDate] = useState(getTodayDate);
  const [factory, setFactory] = useState(
    isFactoryUser ? assignedFactory ?? "All" : "All",
  );
  const [brand, setBrand] = useState("All");
  const [status, setStatus] = useState("All");

  const [appliedFilters, setAppliedFilters] = useState({
    fromDate: getTodayDate(),
    toDate: getTodayDate(),
    factory: isFactoryUser ? assignedFactory ?? "All" : "All",
    brand: "All",
    status: "All",
  });

  const factories = useMemo(
    () =>
      [...new Set(records.map((lot) => lot.factory).filter(Boolean))].sort(),
    [records],
  );

  const brands = useMemo(
    () =>
      [
        ...new Set(
          records
            .map((lot) => lot.original_brand)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort(),
    [records],
  );

  const filteredRecords = useMemo(() => {
    return records.filter((lot) => {
      // The report displays Arrival Date, so apply the date range to that
      // same field. Compare calendar dates only (not timestamp values).
      const lotDate = String(lot.arrival_date ?? "").slice(0, 10);

      if (appliedFilters.fromDate && lotDate < appliedFilters.fromDate) {
        return false;
      }

      if (appliedFilters.toDate && lotDate > appliedFilters.toDate) {
        return false;
      }

      if (
        appliedFilters.factory !== "All" &&
        lot.factory !== appliedFilters.factory
      ) {
        return false;
      }

      if (
        appliedFilters.brand !== "All" &&
        lot.original_brand !== appliedFilters.brand
      ) {
        return false;
      }

      if (
        appliedFilters.status !== "All" &&
        lot.workflow_state !== appliedFilters.status
      ) {
        return false;
      }

      return true;
    });
  }, [records, appliedFilters]);

  const columns = useMemo(() => createLotReportColumns(), []);
  const { table } = useDataTable({
    data: filteredRecords,
    columns,
    pageCount: Math.max(1, Math.ceil(filteredRecords.length / 20)),
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 20,
      },
    },
  });

  const applyFilters = () => {
    setAppliedFilters({
      fromDate,
      toDate,
      factory,
      brand,
      status,
    });

    table.setPageIndex(0);
  };

  const resetFilters = () => {
    const today = getTodayDate();
    setFromDate(today);
    setToDate(today);
    setFactory(isFactoryUser ? assignedFactory ?? "All" : "All");
    setBrand("All");
    setStatus("All");

    setAppliedFilters({
      fromDate: today,
      toDate: today,
      factory: isFactoryUser ? assignedFactory ?? "All" : "All",
      brand: "All",
      status: "All",
    });

    table.setPageIndex(0);
  };

  const toolbarActions: GlobalToolbarAction[] = [
    {
      id: "print",
      label: "Print",
      icon: Printer,
      variant: "outline",
      onClick: () => window.print(),
    },
    {
      id: "create",
      label: "Lot Registration",
      icon: Plus,
      variant: "default",
      onClick: () => {
        navigate({ to: "/dashboard/lot/new" });
      },
    },
  ];

  return (
    <DocTypeListTemplate
      title="Lot Report"
      description={`${filteredRecords.length} lots`}
      records={filteredRecords}
      table={table}
      showCreateButton={false}
      actions={toolbarActions}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        {
          fieldname: "bags",
          label: "Total Bags",
          align: "right",
        },
        {
          fieldname: "total_kgs",
          label: "Total Kgs",
          decimals: 2,
          align: "right",
        },
      ]}
      beforeTable={
        <LotReportFilter
          fromDate={fromDate}
          toDate={toDate}
          factory={factory}
          brand={brand}
          status={status}
          factories={factories}
          brands={brands}
          showFactory={!isFactoryUser}
          onFromDateChange={setFromDate}
          onToDateChange={setToDate}
          onFactoryChange={setFactory}
          onBrandChange={setBrand}
          onStatusChange={setStatus}
          onGenerate={applyFilters}
          onReset={resetFilters}
        />
      }
    />
  );
}
