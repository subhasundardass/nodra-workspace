import { createFileRoute } from "@tanstack/react-router";
import { AuctionCreatePage, loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/catalogue/new")({
  loader: () => loadAuctionDocType("AuctionCatalogue"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Auction Catalogue"
      listPath="/dashboard/auction/catalogue"
      
    />
  );
}
