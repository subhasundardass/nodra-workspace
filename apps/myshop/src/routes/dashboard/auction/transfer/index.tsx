import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/transfer/")({
  loader: () => loadAuctionList("AuctionTransfer"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Auction Transfers"
      records={records}
      columns={[{"key":"name","label":"Transfer"},{"key":"source_factory","label":"Source Factory"},{"key":"broker","label":"Broker"},{"key":"auction_centre","label":"Auction Centre"},{"key":"warehouse","label":"Warehouse"},{"key":"bags","label":"Bags"},{"key":"quantity","label":"KG"},{"key":"workflow_state","label":"Status"}]}
      createPath="/dashboard/auction/transfer/new"
      dispatchTransfers
    />
  );
}
