import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/receipt/")({
  loader: () => loadAuctionList("AuctionReceipt"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Auction Receipts"
      records={records}
      columns={[{"key":"name","label":"Receipt"},{"key":"auction_transfer","label":"Transfer"},{"key":"receipt_date","label":"Date"},{"key":"warehouse","label":"Warehouse"},{"key":"received_bags","label":"Bags"},{"key":"received_quantity","label":"KG"}]}
      createPath="/dashboard/auction/receipt/new"
      
    />
  );
}
