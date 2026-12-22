import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/catalogue/")({
  loader: () => loadAuctionList("AuctionCatalogue"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Auction Catalogues"
      records={records}
      columns={[{"key":"name","label":"Catalogue"},{"key":"catalogue_no","label":"Catalogue No."},{"key":"broker","label":"Broker"},{"key":"auction_centre","label":"Auction Centre"},{"key":"sale_date","label":"Auction Date"}]}
      createPath="/dashboard/auction/catalogue/new"
      
    />
  );
}
