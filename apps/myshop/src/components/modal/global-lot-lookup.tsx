import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Search } from "lucide-react";

// -----------------------------------------------------
// Lookup Section Types
// -----------------------------------------------------

type LookupSectionProps = {
  title: string;
  columns: string[];
  rows: string[][];
};

// -----------------------------------------------------
// Column Width
// -----------------------------------------------------

const getColumnWidth = (column: string) => {
  const name = column.toLowerCase();

  if (name.includes("current status")) {
    return "w-[140px] min-w-[140px]";
  }

  if (name.includes("entered by")) {
    return "w-[160px] min-w-[160px]";
  }

  if (name.includes("date")) {
    return "w-[120px] min-w-[120px]";
  }

  if (name.includes("id") || name.includes("no")) {
    return "w-[150px] min-w-[150px]";
  }

  return "";
};

// -----------------------------------------------------
// Reusable Lookup Section
// -----------------------------------------------------

function LookupSection({ title, columns, rows }: LookupSectionProps) {
  return (
    <section className="overflow-hidden rounded-sm border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
      {/* Section Heading */}
      <div className="flex h-10 items-center justify-between border-b border-slate-300 bg-slate-200 px-3 dark:border-slate-700 dark:bg-slate-800">
        <h3 className="text-sm font-bold text-black dark:text-white">
          {title}
        </h3>

        <span className="text-xs font-medium uppercase tracking-wide text-slate-600 dark:text-slate-400">
          Records: {rows.length}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-max table-auto text-left text-sm whitespace-nowrap">
          <thead className="bg-slate-50 dark:bg-slate-800/60">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className={`border-b border-slate-300 px-3 py-2 text-sm font-semibold text-black dark:border-slate-700 dark:text-slate-300 ${getColumnWidth(column)}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.length > 0 ? (
              rows.map((row, index) => (
                <tr
                  key={index}
                  className="odd:bg-white even:bg-slate-50 hover:bg-sky-50 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800"
                >
                  {columns.map((column, cellIndex) => {
                    const value = row[cellIndex] ?? "";

                    return (
                      <td
                        key={cellIndex}
                        className={`border-b border-slate-200 px-3 py-2 text-sm font-medium text-black last:border-b-0 dark:border-slate-800 dark:text-slate-300 ${getColumnWidth(column)}`}
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-5 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  No records found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// -----------------------------------------------------
// Global Lot Lookup
// -----------------------------------------------------

export function GlobalLotLookup() {
  const [open, setOpen] = React.useState(false);
  const [searchBy, setSearchBy] = React.useState("lot_no");
  const [searchValue, setSearchValue] = React.useState("");

  // Global F3 Shortcut
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F3" && !event.repeat) {
        event.preventDefault();
        setOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSearch = () => {
    // Lot lookup implementation will be added here.
    console.log("Search By:", searchBy);
    console.log("Search Value:", searchValue);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex! flex-col! justify-start! w-[75vw]! h-[75vh]! max-w-none! gap-0 overflow-hidden p-0">
        {/* Header */}
        <DialogHeader className="shrink-0 border-b bg-muted/50 py-2 px-4">
          <div className="flex w-full items-center gap-3">
            <DialogTitle className="shrink-0 text-base font-semibold">
              Lot Lookup
            </DialogTitle>

            <div className="ml-auto flex min-w-0 items-center gap-2">
              <Select value={searchBy} onValueChange={setSearchBy}>
                <SelectTrigger className="h-8 w-37.5">
                  <SelectValue placeholder="Search By" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="lot_no">Lot Number</SelectItem>

                  <SelectItem value="brand">Brand</SelectItem>
                </SelectContent>
              </Select>

              <Input
                className="h-8 w-55"
                placeholder="Enter search value..."
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    handleSearch();
                  }
                }}
              />

              <Button size="sm" className="h-8 shrink-0" onClick={handleSearch}>
                <Search className="mr-1.5 size-3.5" />
                Search
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-sky-50 p-3 dark:bg-slate-900">
          <div className="space-y-2">
            {/* 1. Lot Registration */}
            <LookupSection
              title="Lot Registration"
              columns={[
                "Lot No",
                "Registration Date",
                "Factory",
                "Brand",
                "Grade",
                "Bags",
                "Total Kgs",
                "Current Status",
                "Entered By",
              ]}
              rows={[
                [
                  "LF2612001",
                  "05-12-2026",
                  "Balaji Tea Factory",
                  "Assam CTC",
                  "BP",
                  "120",
                  "6,000.000",
                  "Confirmed",
                  "Administrator",
                ],
              ]}
            />

            {/* 2. Lot Testing */}
            <LookupSection
              title="Lot Testing"
              columns={[
                "Test ID",
                "Test Date",
                "Tested Brand",
                "Tested Grade",
                "Test Type",
                "Remarks",
                "Current Status",
                "Entered By",
              ]}
              rows={[
                [
                  "TTF2612001",
                  "05-12-2026",
                  "Assam Gold",
                  "BP",
                  "APP",
                  "Approved",
                  "Completed",
                  "Administrator",
                ],
              ]}
            />

            {/* 3. Offer Sheet */}
            <LookupSection
              title="Offer Sheet"
              columns={[
                "Offer No",
                "Date",
                "Broker",
                "Offer Type",
                "Brand",
                "Grade",
                "Rate",
                "Current Status",
                "Entered By",
              ]}
              rows={[
                [
                  "OF26120001",
                  "05-12-2026",
                  "ABC Broker",
                  "PRIVATE",
                  "Assam Gold",
                  "BP",
                  "₹245.00",
                  "Confirmed",
                  "Administrator",
                ],
                [
                  "OF26120002",
                  "05-12-2026",
                  "XYZ Broker",
                  "AUCTION",
                  "Assam Gold",
                  "BOP",
                  "₹230.00",
                  "Draft",
                  "Administrator",
                ],
              ]}
            />

            {/* 4. Sale */}
            <LookupSection
              title="Sale"
              columns={[
                "Sale No",
                "Sale Date",
                "Broker",
                "Sale Type",
                "Sold Bags",
                "Quantity",
                "Rate",
                "Amount",
                "Current Status",
                "Entered By",
              ]}
              rows={[
                [
                  "SB26120001",
                  "05-12-2026",
                  "ABC Broker",
                  "Advance",
                  "50",
                  "2,500.000",
                  "₹245",
                  "₹6,12,500",
                  "Confirmed",
                  "Administrator",
                ],
              ]}
            />

            {/* 5. Dispatch */}
            <LookupSection
              title="Dispatch"
              columns={[
                "Dispatch No",
                "Date",
                "Buyer",
                "Broker",
                "Bags",
                "Quantity",
                "Current Status",
                "Entered By",
              ]}
              rows={[
                [
                  "DSP-001",
                  "05-12-2026",
                  "ABC Traders",
                  "ABC Broker",
                  "30",
                  "1,500.000",
                  "Dispatched",
                  "Administrator",
                ],
              ]}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
