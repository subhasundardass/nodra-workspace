import { createFileRoute } from "@tanstack/react-router";
import { AuctionCreatePage, loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/transfer/new")({
  loader: () => loadAuctionDocType("AuctionTransfer"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Auction Transfer"
      listPath="/dashboard/auction/transfer"
      
    />
  );
}
