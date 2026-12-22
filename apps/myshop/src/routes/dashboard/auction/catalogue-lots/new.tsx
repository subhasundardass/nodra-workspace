import { createFileRoute } from "@tanstack/react-router";
import { AuctionCreatePage, loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/catalogue-lots/new")({
  loader: () => loadAuctionDocType("AuctionCatalogueItem"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Catalogue Lot"
      listPath="/dashboard/auction/catalogue-lots"
      method="auction.catalogue_item.create"
    />
  );
}
