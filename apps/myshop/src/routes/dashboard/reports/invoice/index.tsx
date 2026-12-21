import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { callMethod } from "@/lib/call-method";
import { useDataTable } from "@/hooks/use-data-table";
import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";

import { Printer } from "lucide-react";
import { createSalesInvoiceReportColumns } from "@/features/reports/invoice/sales-invoice-report-columns";
import { SalesInvoiceReportFilter } from "@/features/reports/invoice/sales-invoice-report-filter";

import type { SalesInvoiceReportRecord } from "@/features/reports/invoice/sales-invoice-report-columns";

type SalesInvoiceReportResponse = {
  documents: SalesInvoiceReportRecord[];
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
      records: (result.documents ?? [])
        .filter((invoice) => invoice.docstatus === 51)
        .map((invoice) => ({
          ...invoice,
          no_of_lots: Number(invoice.no_of_lots ?? 0),
          total_bags: Number(invoice.total_bags ?? 0),
          total_kgs: Number(invoice.total_kgs ?? 0),
          taxable_amount: Number(invoice.taxable_amount ?? 0),
          total_tax: Number(invoice.total_tax ?? 0),
          grand_total: Number(invoice.grand_total ?? 0),
        })),
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { records } = Route.useLoaderData();

  const router = useRouter();

  const today = new Date().toLocaleDateString("en-CA");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [buyer, setBuyer] = useState("All");
  const [broker, setBroker] = useState("All");

  const [appliedFilters, setAppliedFilters] = useState({
    fromDate: "",
    toDate: "",
    buyer: "All",
    broker: "All",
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
    });

    table.setPageIndex(0);
  };

  const resetFilters = () => {
    setFromDate("");
    setToDate("");
    setBuyer("All");
    setBroker("All");

    setAppliedFilters({
      fromDate: "",
      toDate: "",
      buyer: "All",
      broker: "All",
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
      description={`${filteredRecords.length} confirmed invoices`}
      records={filteredRecords}
      table={table}
      showCreateButton={false}
      actions={toolbarActions}
      onRefresh={() => router.invalidate()}
      pageSize={20}
      totals={[
        {
          fieldname: "total_bags",
          label: "Total Bags",
          decimals: 0,
          align: "right",
        },
        {
          fieldname: "total_kgs",
          label: "Total Kgs",
          decimals: 2,
          align: "right",
        },
        {
          fieldname: "taxable_amount",
          label: "Taxable Amount",
          decimals: 2,
          align: "right",
        },
        {
          fieldname: "total_tax",
          label: "Total Tax",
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
          buyers={buyers}
          brokers={brokers}
          onFromDateChange={setFromDate}
          onToDateChange={setToDate}
          onBuyerChange={setBuyer}
          onBrokerChange={setBroker}
          onApply={applyFilters}
          onReset={resetFilters}
        />
      }
    />
  );
}
