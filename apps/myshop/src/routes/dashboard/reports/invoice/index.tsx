import { useMemo, useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";

import { Printer, Plus } from "lucide-react";
import { createSalesInvoiceReportColumns } from "@/features/reports/invoice/sales-invoice-report-columns";
import { SalesInvoiceReportFilter } from "@/features/reports/invoice/sales-invoice-report-filter";

type SalesInvoiceRecord = {
  name: string;
  invoice_date: string;
  buyer: string;
  buyer_title: string;
  broker: string;
  broker_title: string;
  total_kgs: number;
  grand_total: number;
  workflow_state: "Draft" | "Confirmed" | "Cancelled";
};

type SalesInvoiceReportResponse = {
  documents: SalesInvoiceRecord[];
  total_count?: number;
};

export const Route = createFileRoute("/dashboard/reports/invoice/")({
  loader: async () => {
    const result = await callMethod<SalesInvoiceReportResponse>(
      "salesinvoice.report.index",
      {
        limit: 1000,
        offset: 0,
        sort_order: "desc",
      },
    );

    return {
      records: (result.documents ?? []).map((invoice) => ({
        ...invoice,
        total_kgs: Number(invoice.total_kgs ?? 0),
        grand_total: Number(invoice.grand_total ?? 0),
      })),
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { records } = Route.useLoaderData();

  const navigate = useNavigate();
  const router = useRouter();

  const today = new Date().toLocaleDateString("en-CA");

  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [buyer, setBuyer] = useState("All");
  const [broker, setBroker] = useState("All");
  const [status, setStatus] = useState("All");

  const [appliedFilters, setAppliedFilters] = useState({
    fromDate: today,
    toDate: today,
    buyer: "All",
    broker: "All",
    status: "All",
  });

  const buyers = useMemo<[string, string][]>(
    () =>
      Array.from(
        new Map(
          records
            .filter((invoice) => invoice.buyer)
            .map(
              (invoice) =>
                [invoice.buyer, invoice.buyer_title || invoice.buyer] as [
                  string,
                  string,
                ],
            ),
        ),
      ),
    [records],
  );

  const brokers = useMemo<[string, string][]>(
    () =>
      Array.from(
        new Map(
          records
            .filter((invoice) => invoice.broker)
            .map(
              (invoice) =>
                [invoice.broker, invoice.broker_title || invoice.broker] as [
                  string,
                  string,
                ],
            ),
        ),
      ),
    [records],
  );

  const filteredRecords = useMemo(() => {
    return records.filter((invoice) => {
      if (
        appliedFilters.fromDate &&
        invoice.invoice_date < appliedFilters.fromDate
      ) {
        return false;
      }

      if (
        appliedFilters.toDate &&
        invoice.invoice_date > appliedFilters.toDate
      ) {
        return false;
      }

      if (
        appliedFilters.buyer !== "All" &&
        invoice.buyer !== appliedFilters.buyer
      ) {
        return false;
      }

      if (
        appliedFilters.broker !== "All" &&
        invoice.broker !== appliedFilters.broker
      ) {
        return false;
      }

      if (
        appliedFilters.status !== "All" &&
        invoice.workflow_state !== appliedFilters.status
      ) {
        return false;
      }

      return true;
    });
  }, [records, appliedFilters]);

  const columns = useMemo(() => createSalesInvoiceReportColumns(), []);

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
      buyer,
      broker,
      status,
    });

    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setFromDate(today);
    setToDate(today);
    setBuyer("All");
    setBroker("All");
    setStatus("All");

    setAppliedFilters({
      fromDate: today,
      toDate: today,
      buyer: "All",
      broker: "All",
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
  ];

  return (
    <DocTypeListTemplate
      title="Sales Invoice Report"
      description={`${filteredRecords.length} invoices`}
      records={filteredRecords}
      table={table}
      showCreateButton={false}
      actions={toolbarActions}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        {
          fieldname: "total_kgs",
          label: "Total Kgs",
          decimals: 2,
          align: "right",
        },
        {
          fieldname: "grand_total",
          label: "Grand Total",
          decimals: 2,
          align: "right",
        },
      ]}
      beforeTable={
        <SalesInvoiceReportFilter
          fromDate={fromDate}
          toDate={toDate}
          buyer={buyer}
          broker={broker}
          status={status}
          buyers={buyers}
          brokers={brokers}
          onFromDateChange={setFromDate}
          onToDateChange={setToDate}
          onBuyerChange={setBuyer}
          onBrokerChange={setBroker}
          onStatusChange={setStatus}
          onApply={applyFilters}
          onReset={resetFilters}
        />
      }
    />
  );
}
