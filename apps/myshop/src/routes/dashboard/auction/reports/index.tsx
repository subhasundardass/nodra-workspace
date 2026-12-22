import { createFileRoute } from "@tanstack/react-router";
import { callMethod } from "@/lib/call-method";

type ReportData = {
  transfers: number;
  dispatched: number;
  receipts: number;
  sold_lots: number;
  unsold_lots: number;
  sold_bags: number;
  sold_quantity: number;
  allocated_bags: number;
  allocated_quantity: number;
};

export const Route = createFileRoute("/dashboard/auction/reports/")({
  loader: () => callMethod<ReportData>("auction.report.get"),
  component: AuctionReportsPage,
});

function AuctionReportsPage() {
  const report = Route.useLoaderData();
  const metrics = [
    ["Transfers", report.transfers],
    ["Dispatched", report.dispatched],
    ["Receipts", report.receipts],
    ["Lots Sold", report.sold_lots],
    ["Lots Unsold", report.unsold_lots],
    ["Sold Bags", report.sold_bags],
    ["Sold Quantity (KG)", report.sold_quantity.toFixed(3)],
    ["Allocated Bags", report.allocated_bags],
    ["Allocated Quantity (KG)", report.allocated_quantity.toFixed(3)],
  ];

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div>
        <h1 className="text-lg font-semibold">Auction Reports</h1>
        <p className="text-sm text-muted-foreground">Operational summary across auction transfers, receipts, results and buyer allocations.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div key={String(label)} className="rounded-md border bg-card p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
