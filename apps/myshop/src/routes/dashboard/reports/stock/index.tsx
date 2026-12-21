import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListPending } from "@/components/doctype/templates/doctype-list-template";
import { ReportLayout } from "@/components/reports/report-layout";

import { StockReportFilter } from "@/features/reports/stock/stock-report-filter";
import {
  createStockReportColumns,
  type StockReportRecord,
} from "@/features/reports/stock/stock-report-columns";
import { Printer } from "lucide-react";
import { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { generateStockReportPdf } from "@/features/reports/stock/stock-report-pdf";

type LocationType = "Factory" | "Warehouse";

type StockListResponse = {
  documents: StockReportRecord[];
  total_count: number;
  limit: number;
  offset: number;
};

type AppliedFilters = {
  locationType: LocationType;
  location: string;
  fromDate: string;
  toDate: string;
};

// Convert DD/MM/YYYY or YYYY-MM-DD into YYYY-MM-DD.
function toDateKey(value: string | null | undefined): string {
  if (!value) return "";

  const raw = value.trim();

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const displayMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (displayMatch) {
    return `${displayMatch[3]}-${displayMatch[2]}-${displayMatch[1]}`;
  }

  return "";
}

export const Route = createFileRoute("/dashboard/reports/stock/")({
  pendingMs: 0,
  pendingMinMs: 300,
  pendingComponent: DocTypeListPending,
  loader: async () => {
    const result = (await callMethod("stock.report.index", {
      limit: 10000,
      offset: 0,
      sort_order: "asc",
    })) as StockListResponse;

    return {
      records: result.documents ?? [],
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { records } = Route.useLoaderData();
  const router = useRouter();

  // Filter controls.
  const [locationType, setLocationType] = useState<LocationType>("Factory");

  const [location, setLocation] = useState("All");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Applied filters are separate from the controls.
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>({
    locationType: "Factory",
    location: "All",
    fromDate: "",
    toDate: "",
  });

  // Available locations with stock.
  const locations = useMemo((): string[] => {
    const values = records
      .filter((row) => {
        return locationType === "Factory"
          ? Number(row.factory_bags) > 0 && Number(row.factory_quantity) > 0
          : Number(row.warehouse_bags) > 0 &&
              Number(row.warehouse_quantity) > 0;
      })
      .map((row) => (locationType === "Factory" ? row.factory : row.warehouse));

    return [
      ...new Set(
        values
          .filter(
            (value): value is string =>
              typeof value === "string" && value.trim().length > 0,
          )
          .map((value) => value.trim()),
      ),
    ].sort();
  }, [records, locationType]);

  // Filter and calculate stock for the selected location type.
  const filteredRecords = useMemo(() => {
    return records
      .filter((row) => {
        const bags =
          appliedFilters.locationType === "Factory"
            ? Number(row.factory_bags ?? 0)
            : Number(row.warehouse_bags ?? 0);

        const kgs =
          appliedFilters.locationType === "Factory"
            ? Number(row.factory_quantity ?? 0)
            : Number(row.warehouse_quantity ?? 0);

        // Only show lots with stock at the selected location type.
        if (bags <= 0 || kgs <= 0) return false;

        const rowLocation =
          appliedFilters.locationType === "Factory"
            ? row.factory
            : row.warehouse;

        if (
          appliedFilters.location !== "All" &&
          rowLocation !== appliedFilters.location
        ) {
          return false;
        }

        // Date filtering.
        const recordDate = toDateKey(row.arrival_date);

        if (appliedFilters.fromDate || appliedFilters.toDate) {
          if (!recordDate) return false;

          if (appliedFilters.fromDate && recordDate < appliedFilters.fromDate) {
            return false;
          }

          if (appliedFilters.toDate && recordDate > appliedFilters.toDate) {
            return false;
          }
        }

        return true;
      })
      .map((row) => ({
        ...row,
        bags:
          appliedFilters.locationType === "Factory"
            ? Number(row.factory_bags ?? 0)
            : Number(row.warehouse_bags ?? 0),
        total_kgs:
          appliedFilters.locationType === "Factory"
            ? Number(row.factory_quantity ?? 0)
            : Number(row.warehouse_quantity ?? 0),
      }));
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
    if (fromDate && toDate && fromDate > toDate) {
      return;
    }

    setAppliedFilters({
      locationType,
      location,
      fromDate,
      toDate,
    });

    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setLocationType("Factory");
    setLocation("All");
    setFromDate("");
    setToDate("");

    setAppliedFilters({
      locationType: "Factory",
      location: "All",
      fromDate: "",
      toDate: "",
    });

    table.setPageIndex(0);
  };

  const toolbarActions: GlobalToolbarAction[] = [
    {
      id: "print",
      label: "Export PDF",
      icon: Printer,
      variant: "outline",
      onClick: () => {
        generateStockReportPdf({
          locationType: appliedFilters.locationType,
          location: appliedFilters.location,
          fromDate: appliedFilters.fromDate,
          toDate: appliedFilters.toDate,
          rows: filteredRecords,
        });
      },
    },
  ];

  return (
    <ReportLayout
      title="Stock Report"
      description={`${filteredRecords.length} stock records`}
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
        <StockReportFilter
          locationType={locationType}
          location={location}
          locations={locations}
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
      }
    />
  );
}
