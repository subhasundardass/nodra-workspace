import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";

import { StockReportFilter } from "@/features/reports/stock/stock-report-filter";
import {
  createStockReportColumns,
  type StockReportRecord,
} from "@/features/reports/stock/stock-report-columns";

type StockListResponse = {
  documents: StockReportRecord[];
  total_count?: number;
};

export const Route = createFileRoute("/dashboard/reports/stock/")({
  loader: async () => {
    const result = await callMethod<StockListResponse>("stock.report.index", {
      limit: 1000,
      offset: 0,
      sort_order: "desc",
    });

    return {
      records: result.documents ?? [],
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { records } = Route.useLoaderData();
  const router = useRouter();

  const [locationType, setLocationType] = useState<"Factory" | "Warehouse">(
    "Factory",
  );
  const [location, setLocation] = useState("All");

  const [appliedFilters, setAppliedFilters] = useState({
    locationType: "Factory" as "Factory" | "Warehouse",
    location: "All",
  });

  const locations = useMemo(() => {
    const values =
      locationType === "Factory"
        ? records.map((row) => row.factory)
        : records.map((row) => row.warehouse);

    return [
      ...new Set(values.filter((value): value is string => Boolean(value))),
    ].sort();
  }, [records, locationType]);

  const filteredRecords = useMemo(() => {
    return records.filter((row) => {
      if (appliedFilters.location === "All") return true;

      return appliedFilters.locationType === "Factory"
        ? row.factory === appliedFilters.location
        : row.warehouse === appliedFilters.location;
    });
  }, [records, appliedFilters]);

  const columns = useMemo(() => createStockReportColumns(), []);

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
      locationType,
      location,
    });

    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setLocationType("Factory");
    setLocation("All");

    setAppliedFilters({
      locationType: "Factory",
      location: "All",
    });

    table.setPageIndex(0);
  };

  return (
    <DocTypeListTemplate
      title="Stock Report"
      description={`${filteredRecords.length} stock records`}
      records={filteredRecords}
      table={table}
      showCreateButton={false}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      beforeTable={
        <StockReportFilter
          locationType={locationType}
          location={location}
          locations={locations}
          onLocationTypeChange={(value) => {
            setLocationType(value);
            setLocation("All");
          }}
          onLocationChange={setLocation}
          onApply={applyFilters}
          onReset={resetFilters}
        />
      }
    />
  );
}
