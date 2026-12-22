import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/results/")({
  loader: () => loadAuctionList("AuctionResult"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Auction Results"
      records={records}
      columns={[{"key":"name","label":"Result"},{"key":"catalogue","label":"Catalogue"},{"key":"lot","label":"Lot"},{"key":"result_status","label":"Result"},{"key":"buyer","label":"Buyer"},{"key":"sold_bags","label":"Sold Bags"},{"key":"rate","label":"Rate"}]}
      createPath="/dashboard/auction/results/new"
      
    />
  );
}
