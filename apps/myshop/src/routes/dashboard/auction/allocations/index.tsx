import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/allocations/")({
  loader: () => loadAuctionList("BuyerAllocation"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Buyer Allocations"
      records={records}
      columns={[{"key":"name","label":"Allocation"},{"key":"auction_result","label":"Result"},{"key":"buyer","label":"Buyer"},{"key":"allocated_bags","label":"Bags"},{"key":"allocated_quantity","label":"KG"},{"key":"rate","label":"Rate"}]}
      createPath="/dashboard/auction/allocations/new"
      
    />
  );
}
