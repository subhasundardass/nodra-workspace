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

import { Loader2, Package, Search } from "lucide-react";
import { callMethod } from "@/lib/call-method";
import { Badge } from "@/components/ui/badge";

// -----------------------------------------------------
// Lookup Section Types
// -----------------------------------------------------

type LookupSectionProps = {
  title: string;
  columns: string[];
  rows: string[][];
  emptyMessage?: string;
  headingClass?: string;
};

// -----------------------------------------------------
// Column Width
// -----------------------------------------------------

const getColumnWidth = (column: string) => {
  const name = column.toLowerCase();

  if (name.includes("status")) {
    return "w-[130px] min-w-[130px]";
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

function LookupSection({
  title,
  columns,
  rows,
  emptyMessage = "No records found",
  headingClass = "bg-slate-50 text-slate-900 dark:bg-slate-900/70 dark:text-slate-100",
}: LookupSectionProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-none">
      {/* Section Heading */}
      <div
        className={`flex min-h-9 items-center justify-between gap-3 border-b px-3 py-1 ${headingClass}`}
      >
        <h3 className="text-[13px] font-semibold tracking-tight">{title}</h3>
        <Badge variant={rows.length > 0 ? "secondary" : "outline"}>
          {rows.length} {rows.length === 1 ? "record" : "records"}
        </Badge>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-max table-auto text-left text-sm whitespace-nowrap">
          <thead className="bg-muted/40">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className={`border-b px-2.5 py-1.5 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground ${getColumnWidth(column)}`}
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
                  className="group transition-colors odd:bg-card even:bg-muted/20 hover:bg-primary/4"
                >
                  {columns.map((column, cellIndex) => {
                    const value = row[cellIndex] ?? "";
                    const isStatus = column.toLowerCase().includes("status");
                    const status = String(value).toLowerCase();
                    const statusTone =
                      status.includes("confirm") || status.includes("complete")
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : status.includes("cancel")
                          ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                          : "border-border bg-muted/60 text-muted-foreground";

                    return (
                      <td
                        key={cellIndex}
                        className={`border-b px-2.5 py-1.5 text-[12px] text-foreground/85 last:border-b-0 ${getColumnWidth(column)}`}
                      >
                        {isStatus && value ? (
                          <Badge variant="outline" className={statusTone}>
                            {value}
                          </Badge>
                        ) : (
                          value
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-5 text-center text-xs text-muted-foreground"
                >
                  {emptyMessage}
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

type LotSearchBy = "any" | "lot_no" | "factory" | "original_brand" | "grade";
type LookupMatch = {
  name: string;
  lot_no: string;
  factory: string;
  original_brand: string;
  grade: string;
  workflow_state: string;
};
type LookupRecord = Record<string, unknown>;
type LotLifecycle = {
  lot: LookupRecord;
  testing: LookupRecord[];
  offerItems: LookupRecord[];
  offers: LookupRecord[];
  sales: LookupRecord[];
  dispatches: LookupRecord[];
  invoiceItems: LookupRecord[];
  invoices: LookupRecord[];
  stockMovements: LookupRecord[];
  restricted: string[];
};
type LookupResponse = {
  matches: LookupMatch[];
  lifecycle: LotLifecycle | null;
};

function text(record: LookupRecord | undefined, key: string): string {
  const value = record?.[key];
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function dateText(value: unknown): string {
  if (!value) return "—";
  const raw = String(value);
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) return `${dateOnly[3]}-${dateOnly[2]}-${dateOnly[1]}`;

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleDateString("en-IN");
}

function numberText(value: unknown, maximumFractionDigits = 3): string {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits }).format(number)
    : String(value);
}

function moneyText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(number)
    : String(value);
}

export function GlobalLotLookup() {
  const [open, setOpen] = React.useState(false);
  const [searchBy, setSearchBy] = React.useState<LotSearchBy>("lot_no");
  const [searchValue, setSearchValue] = React.useState("");
  const [matches, setMatches] = React.useState<LookupMatch[]>([]);
  const [lifecycle, setLifecycle] = React.useState<LotLifecycle | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F3" && !event.repeat) {
        event.preventDefault();
        setOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function loadLot(lotName: string) {
    setLoading(true);
    setError(null);
    try {
      const result = await callMethod<LookupResponse>("lots.lifecycle.lookup", {
        lotName,
      });
      setMatches(result.matches);
      setLifecycle(result.lifecycle);
      if (!result.lifecycle)
        setError("Lot was not found or is not accessible.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load lot history.",
      );
      setLifecycle(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch() {
    const query = searchValue.trim();
    setLifecycle(null);
    setMatches([]);
    setError(null);
    if (!query) {
      setError("Enter a value to search.");
      return;
    }

    setLoading(true);
    try {
      const result = await callMethod<LookupResponse>("lots.lifecycle.lookup", {
        query,
        searchBy,
      });
      setMatches(result.matches);
      setLifecycle(result.lifecycle);
      if (result.matches.length === 0 && !result.lifecycle) {
        setError("No lots matched that search.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to search lots.",
      );
    } finally {
      setLoading(false);
    }
  }

  const restricted = new Set(lifecycle?.restricted ?? []);
  const lot = lifecycle?.lot;
  const totalKg = Number(lot?.bags ?? 0) * Number(lot?.net_kg_per_bag ?? 0);
  const offerMap = new Map(
    (lifecycle?.offers ?? []).map((offer) => [String(offer.name), offer]),
  );
  const invoiceMap = new Map(
    (lifecycle?.invoices ?? []).map((invoice) => [
      String(invoice.name),
      invoice,
    ]),
  );

  const sections: LookupSectionProps[] = lifecycle
    ? [
        {
          title: "1. Lot Registration",
          headingClass:
            "bg-sky-50 text-sky-950 dark:bg-sky-950/35 dark:text-sky-100",
          columns: [
            "Lot No",
            "Registration Date",
            "Factory",
            "Original Brand",
            "Grade",
            "Bags",
            "Total Kg",
            "Status",
            "Entered By",
          ],
          rows: [
            [
              text(lot, "lot_no"),
              dateText(lot?.entry_date),
              text(lot, "factory"),
              text(lot, "original_brand"),
              text(lot, "grade"),
              numberText(lot?.bags, 0),
              numberText(totalKg),
              text(lot, "workflow_state"),
              text(lot, "owner"),
            ],
          ],
        },
        {
          title: "2. Tea Testing",
          headingClass:
            "bg-violet-50 text-violet-950 dark:bg-violet-950/35 dark:text-violet-100",
          columns: [
            "Test ID",
            "Test Date",
            "Tested Brand",
            "Tested Grade",
            "Quality Score",
            "Remarks",
            "Status",
            "Entered By",
          ],
          rows: lifecycle.testing.map((record) => [
            text(record, "name"),
            dateText(record.sample_date),
            text(record, "tested_brand"),
            text(record, "tested_grade"),
            numberText(record.quality_score),
            text(record, "test_remarks"),
            text(record, "workflow_state"),
            text(record, "owner"),
          ]),
          emptyMessage: restricted.has("TeaTesting")
            ? "You do not have read access to Tea Testing."
            : undefined,
        },
        {
          title: "3. Offer Sheets",
          headingClass:
            "bg-amber-50 text-amber-950 dark:bg-amber-950/35 dark:text-amber-100",
          columns: [
            "Offer No",
            "Date",
            "Type",
            "Lot Bags",
            "Asking Rate",
            "Total Kg",
            "Status",
            "Remarks",
          ],
          rows: lifecycle.offerItems.map((item) => {
            const offer = offerMap.get(String(item.parent));
            return [
              text(offer, "name"),
              dateText(offer?.offer_date),
              text(offer, "broker_type"),
              numberText(item.bags, 0),
              moneyText(item.asking_rate),
              numberText(item.total_kg),
              text(offer, "workflow_state"),
              text(item, "remarks"),
            ];
          }),
          emptyMessage: restricted.has("OfferSheet")
            ? "You do not have read access to Offer Sheets."
            : undefined,
        },
        {
          title: "4. Sale Book",
          headingClass:
            "bg-emerald-50 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-100",
          columns: [
            "Sale No",
            "Sale Date",
            "Broker",
            "Sale Type",
            "Brand",
            "Sold Bags",
            "Sold Kg",
            "Rate",
            "Status",
            "Entered By",
          ],
          rows: lifecycle.sales.map((record) => [
            text(record, "name"),
            dateText(record.sale_date),
            text(record, "broker"),
            text(record, "sale_type"),
            text(record, "sale_brand"),
            numberText(record.sold_bags, 0),
            numberText(record.sold_quantity),
            moneyText(record.rate),
            text(record, "workflow_state"),
            text(record, "owner"),
          ]),
          emptyMessage: restricted.has("SaleBook")
            ? "You do not have read access to Sale Book."
            : undefined,
        },
        {
          title: "5. Dispatches",
          headingClass:
            "bg-cyan-50 text-cyan-950 dark:bg-cyan-950/35 dark:text-cyan-100",
          columns: [
            "Dispatch No",
            "Dispatch Date",
            "Received Date",
            "Buyer Name",
            "Broker",
            "Transporter",
            "Bags",
            "Kg",
            "Status",
            "Entered By",
          ],
          rows: lifecycle.dispatches.map((record) => [
            text(record, "name"),
            dateText(record.dispatch_date),
            dateText(record.received_date),
            text(record, "buyer_name"),
            text(record, "broker"),
            text(record, "transporter"),
            numberText(record.total_bags, 0),
            numberText(record.total_kgs),
            text(record, "workflow_state"),
            text(record, "owner"),
          ]),
          emptyMessage:
            restricted.has("Dispatch") || restricted.has("SaleBook")
              ? "Dispatch history is not available for your role."
              : undefined,
        },
        {
          title: "6. Sales Invoices",
          headingClass:
            "bg-indigo-50 text-indigo-950 dark:bg-indigo-950/35 dark:text-indigo-100",
          columns: [
            "Invoice No",
            "Invoice Date",
            "Buyer",
            "Broker",
            "Dispatch",
            "Bags",
            "Kg",
            "Rate",
            "Amount",
            "Status",
          ],
          rows: lifecycle.invoiceItems.map((item) => {
            const invoice = invoiceMap.get(String(item.parent));
            return [
              text(invoice, "name"),
              dateText(invoice?.invoice_date),
              text(invoice, "buyer"),
              text(invoice, "broker"),
              text(item, "dispatch"),
              numberText(item.bags, 0),
              numberText(item.kgs),
              moneyText(item.rate),
              moneyText(item.amount),
              text(invoice, "workflow_state"),
            ];
          }),
          emptyMessage: restricted.has("SalesInvoice")
            ? "You do not have read access to Sales Invoices."
            : undefined,
        },
        {
          title: "7. Stock Movements",
          headingClass:
            "bg-orange-50 text-orange-950 dark:bg-orange-950/35 dark:text-orange-100",
          columns: [
            "Entry",
            "Date",
            "Movement",
            "Location",
            "Factory",
            "Warehouse",
            "Bags",
            "Kg",
            "Voucher",
            "Reversal",
          ],
          rows: lifecycle.stockMovements.map((record) => [
            text(record, "name"),
            dateText(record.posting_date),
            text(record, "movement_type"),
            text(record, "location_type"),
            text(record, "factory"),
            text(record, "warehouse"),
            numberText(record.bags, 0),
            numberText(record.quantity),
            `${text(record, "voucher_type")} ${text(record, "voucher_no")}`,
            String(record.is_reversal) === "true" ? "Yes" : "No",
          ]),
          emptyMessage: restricted.has("StockLedger")
            ? "You do not have read access to Stock Ledger."
            : undefined,
        },
      ]
    : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex! h-[88vh]! w-[92vw]! max-w-[1480px]! flex-col! justify-start! gap-0 overflow-hidden rounded-2xl! border-border/70 bg-background p-0 shadow-2xl">
        <DialogHeader className="shrink-0 border-b bg-gradient-to-r from-primary/[0.08] via-background to-background px-5 py-4">
          <div className="flex w-full flex-col gap-4 xl:flex-row xl:items-center">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Package className="size-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold tracking-tight">
                  Lot lifecycle lookup
                </DialogTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Follow a lot from registration through invoice and stock
                  movement.
                </p>
              </div>
            </div>

            <div className="ml-auto flex min-w-0 flex-col gap-2 rounded-xl border bg-background/80 p-2 shadow-sm sm:flex-row sm:items-center xl:w-auto">
              <Select
                value={searchBy}
                onValueChange={(value) => setSearchBy(value as LotSearchBy)}
              >
                <SelectTrigger className="h-10 w-full rounded-lg border-0 bg-muted/50 shadow-none sm:w-40">
                  <SelectValue placeholder="Search by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lot_no">Lot No</SelectItem>
                  <SelectItem value="any">Any field</SelectItem>
                  <SelectItem value="factory">Factory</SelectItem>
                  <SelectItem value="original_brand">Original Brand</SelectItem>
                  <SelectItem value="grade">Grade</SelectItem>
                </SelectContent>
              </Select>

              <Input
                autoFocus
                className="h-10 w-full rounded-lg border-0 bg-muted/50 shadow-none focus-visible:ring-1 sm:w-64"
                placeholder={
                  searchBy === "lot_no"
                    ? "Enter lot number..."
                    : "Search lots..."
                }
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSearch();
                }}
              />
              <Button
                size="sm"
                className="h-10 shrink-0 rounded-lg px-4 shadow-sm"
                disabled={loading}
                onClick={() => void handleSearch()}
              >
                {loading ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Search className="mr-2 size-4" />
                )}
                {loading ? "Searching" : "Find lot"}
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/25 p-4 sm:p-5">
          <div className="mx-auto max-w-[1440px] space-y-4">
            {error && (
              <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive shadow-sm">
                {error}
              </div>
            )}

            {matches.length > 1 && (
              <section className="rounded-2xl border bg-card p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight">
                      Choose a matching lot
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Showing up to 10 results. Refine your search if needed.
                    </p>
                  </div>
                  <Badge variant="secondary">{matches.length} matches</Badge>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {matches.map((match) => (
                    <Button
                      key={match.name}
                      variant="outline"
                      className="group h-auto justify-start rounded-xl border-border/70 bg-background px-3 py-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-md"
                      disabled={loading}
                      onClick={() => void loadLot(match.name)}
                    >
                      <span className="mr-3 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Package className="size-4" />
                      </span>
                      <span className="block min-w-0">
                        <span className="block truncate font-semibold text-foreground">
                          {match.lot_no || match.name}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {match.factory || "Factory —"} ·{" "}
                          {match.original_brand || "Brand —"} ·{" "}
                          {match.grade || "Grade —"}
                        </span>
                      </span>
                    </Button>
                  ))}
                </div>
              </section>
            )}

            {lifecycle && (
              <>
                <section className="overflow-hidden rounded-xl border border-primary/15 bg-gradient-to-br from-primary/[0.06] via-card to-card shadow-sm">
                  <div className="flex flex-col gap-2.5 p-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                        <Package className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-sm font-bold tracking-tight text-foreground sm:text-base">
                            {text(lot, "lot_no")}
                          </h2>
                          <Badge
                            variant="outline"
                            className="h-5 bg-background/70 px-1.5 font-mono text-[9px] text-muted-foreground"
                          >
                            {text(lot, "name")}
                          </Badge>
                          <Badge variant="secondary" className="h-5 rounded-full px-2 text-[10px]">
                            {text(lot, "workflow_state")}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {text(lot, "factory")}{" "}
                          <span className="px-1 text-border">/</span>{" "}
                          {text(lot, "original_brand")}{" "}
                          <span className="px-1 text-border">/</span>{" "}
                          {text(lot, "grade")}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 divide-x rounded-lg border bg-background/75 sm:min-w-[270px]">
                      <div className="px-2 py-1.5 text-center">
                        <div className="text-sm font-semibold tabular-nums">
                          {numberText(lot?.bags, 0)}
                        </div>
                        <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
                          Bags
                        </div>
                      </div>
                      <div className="px-2 py-1.5 text-center">
                        <div className="text-sm font-semibold tabular-nums">
                          {numberText(totalKg)}
                        </div>
                        <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
                          Total kg
                        </div>
                      </div>
                      <div className="px-2 py-1.5 text-center">
                        <div className="text-sm font-semibold tabular-nums">
                          {lifecycle.invoiceItems.length}
                        </div>
                        <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
                          Invoice lines
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {sections.map((section) => (
                  <LookupSection key={section.title} {...section} />
                ))}
              </>
            )}

            {!lifecycle && matches.length === 1 && (
              <Button
                variant="outline"
                className="rounded-xl shadow-sm"
                disabled={loading}
                onClick={() => void loadLot(matches[0]!.name)}
              >
                Open {matches[0]!.lot_no || matches[0]!.name}
              </Button>
            )}

            {!lifecycle && matches.length === 0 && !error && !loading && (
              <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed bg-card/70 px-6 py-12 text-center shadow-sm">
                <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Search className="size-6" />
                </div>
                <h3 className="text-base font-semibold tracking-tight">
                  Find a lot’s full history
                </h3>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Search by lot number to trace registration, testing, sales,
                  dispatch, and invoicing.
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
