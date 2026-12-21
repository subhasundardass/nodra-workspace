import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useSearch } from "@tanstack/react-router";
import { Printer } from "lucide-react";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListPending } from "@/components/doctype/templates/doctype-list-template";
import { ReportLayout } from "@/components/reports/report-layout";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";

import { StockReportFilter } from "@/features/reports/stock/stock-report-filter";
import {
  createStockReportColumns,
  type StockReportRecord,
} from "@/features/reports/stock/stock-report-columns";
import { generateStockReportPdf } from "@/features/reports/stock/stock-report-pdf";

type LocationType = "Factory" | "Warehouse";

type StockReportResponse = {
  documents: StockReportRecord[];
  total_count: number;
  limit: number;
  offset: number;
  locations: Record<LocationType, string[]>;
  totals: {
    bags: number;
    total_kgs: number;
  };
};

type AppliedFilters = {
  locationType: LocationType;
  location: string;
  fromDate: string;
  toDate: string;
};

const REPORT_PAGE_SIZE = 20;

const DEFAULT_FILTERS: AppliedFilters = {
  locationType: "Factory",
  location: "All",
  fromDate: "",
  toDate: "",
};

export const Route = createFileRoute("/dashboard/reports/stock/")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  component: RouteComponent,
});

function RouteComponent() {
  const [records, setRecords] = useState<StockReportRecord[]>([]);
  const [locations, setLocations] = useState<Record<LocationType, string[]>>({
    Factory: [],
    Warehouse: [],
  });
  const [locationType, setLocationType] = useState<LocationType>("Factory");
  const [location, setLocation] = useState("All");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFilters, setAppliedFilters] =
    useState<AppliedFilters>(DEFAULT_FILTERS);
  const [requestVersion, setRequestVersion] = useState(0);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [totals, setTotals] = useState({ bags: 0, total_kgs: 0 });

  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const pageSize = Math.max(
    1,
    Number(search.pageSize ?? search.perPage ?? REPORT_PAGE_SIZE) || REPORT_PAGE_SIZE,
  );

  const columns = useMemo(() => createStockReportColumns(), []);
  const { table } = useDataTable({
    data: records,
    columns,
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
    manualPagination: true,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: REPORT_PAGE_SIZE,
      },
    },
  });

  const pageIndex = table.getState().pagination.pageIndex;

  useEffect(() => {
    if (!hasGenerated) return;

    let cancelled = false;

    const loadPage = async () => {
      setLoading(true);
      setError(null);

      try {
        const result = await callMethod<StockReportResponse>("stock.report.index", {
          location_type: appliedFilters.locationType,
          location: appliedFilters.location,
          from_date: appliedFilters.fromDate,
          to_date: appliedFilters.toDate,
          limit: pageSize,
          offset: pageIndex * pageSize,
          sort_order: "asc",
        });

        if (cancelled) return;

        setRecords(result.documents ?? []);
        setLocations(result.locations ?? { Factory: [], Warehouse: [] });
        setTotalCount(result.total_count ?? 0);
        setTotals(result.totals ?? { bags: 0, total_kgs: 0 });
      } catch (cause) {
        if (cancelled) return;
        setRecords([]);
        setTotalCount(0);
        setTotals({ bags: 0, total_kgs: 0 });
        setError(
          cause instanceof Error ? cause.message : "Unable to generate stock report.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPage();

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, hasGenerated, pageIndex, pageSize, requestVersion]);

  const applyFilters = () => {
    if (fromDate && toDate && fromDate > toDate) return;

    setAppliedFilters({
      locationType,
      location,
      fromDate,
      toDate,
    });
    setHasGenerated(true);
    setRequestVersion((version) => version + 1);
    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setLocationType(DEFAULT_FILTERS.locationType);
    setLocation(DEFAULT_FILTERS.location);
    setFromDate(DEFAULT_FILTERS.fromDate);
    setToDate(DEFAULT_FILTERS.toDate);
    setRecords([]);
    setTotalCount(0);
    setTotals({ bags: 0, total_kgs: 0 });
    setHasGenerated(false);
    setError(null);
    setAppliedFilters(DEFAULT_FILTERS);
    setRequestVersion((version) => version + 1);
    table.setPageIndex(0);
  };

  const exportReport = async () => {
    if (!hasGenerated || loading || totalCount === 0) return;

    try {
      const result = await callMethod<StockReportResponse>("stock.report.index", {
        location_type: appliedFilters.locationType,
        location: appliedFilters.location,
        from_date: appliedFilters.fromDate,
        to_date: appliedFilters.toDate,
        limit: 10000,
        offset: 0,
        sort_order: "asc",
      });

      generateStockReportPdf({
        locationType: appliedFilters.locationType,
        location: appliedFilters.location,
        fromDate: appliedFilters.fromDate,
        toDate: appliedFilters.toDate,
        rows: result.documents ?? [],
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to export stock report.",
      );
    }
  };

  const toolbarActions: GlobalToolbarAction[] = [
    {
      id: "print",
      label: "Export PDF",
      icon: Printer,
      variant: "outline",
      disabled: !hasGenerated || loading || totalCount === 0,
      onClick: () => {
        void exportReport();
      },
    },
  ];

  return (
    <ReportLayout
      title="Stock Report"
      description={
        hasGenerated
          ? `${totalCount} stock records`
          : "Select filters and generate the report"
      }
      records={records}
      table={table}
      totalCount={totalCount}
      loading={loading}
      error={error}
      showCreateButton={false}
      actions={toolbarActions}
      onRefresh={() => {
        if (hasGenerated) setRequestVersion((version) => version + 1);
      }}
      pageSize={REPORT_PAGE_SIZE}
      beforeTable={
        <>
          <StockReportFilter
            locationType={locationType}
            location={location}
            locations={locations[locationType]}
            fromDate={fromDate}
            toDate={toDate}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            onLocationTypeChange={(value) => {
              setLocationType(value);
              setLocation("All");
            }}
            onLocationChange={setLocation}
            onApply={applyFilters}
            onReset={resetFilters}
          />
          {hasGenerated && !loading && !error && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">Total Bags</p>
                <p className="text-lg font-semibold tabular-nums">
                  {totals.bags.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-md border bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">Total Kgs</p>
                <p className="text-lg font-semibold tabular-nums">
                  {totals.total_kgs.toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>
          )}
        </>
      }
    />
  );
}
