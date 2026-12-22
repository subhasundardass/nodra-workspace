import { createFileRoute } from "@tanstack/react-router";
import { AuctionListPage, loadAuctionList } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/catalogue-lots/")({
  loader: () => loadAuctionList("AuctionCatalogueItem"),
  component: AuctionPage,
});

function AuctionPage() {
  const records = Route.useLoaderData();
  return (
    <AuctionListPage
      title="Catalogue Lots"
      records={records}
      columns={[{"key":"name","label":"Entry"},{"key":"catalogue","label":"Catalogue"},{"key":"catalogue_lot_no","label":"Catalogue Lot"},{"key":"lot","label":"Lot"},{"key":"bags","label":"Bags"},{"key":"quantity","label":"KG"}]}
      createPath="/dashboard/auction/catalogue-lots/new"
      
    />
  );
}
